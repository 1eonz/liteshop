"""本人地址簿操作与订单快照转换，登录标识始终独立于收件电话。"""

from qihe.core.errors import invalid, missing
from qihe.repositories import checkout as repo
from qihe.repositories.base import insert
from qihe.schemas.checkout import Address, AddressListResponse, AddressResponse, AddressUpdate
from qihe.schemas.common import ResultResponse
from qihe.services.context import Work


def encode(work: Work, body: Address) -> str:
    """只保存配送必需字段，拒绝仅含空白的地址。"""
    address = Address.model_validate(body.model_dump(exclude={"is_default"}))
    if (
        any(not value.strip() for value in address.model_dump().values())
        or len(address.detail.strip()) < 2
    ):
        raise invalid("address")
    return work.security.seal(address.model_dump_json())


def _response(work: Work, row: repo.Address) -> AddressResponse:
    """仅在所有者认证后解密本条数据。"""
    address = Address.model_validate_json(work.security.open(row.address_secret))
    return AddressResponse.model_validate(
        {"id": row.id, "isDefault": row.is_default, **address.model_dump()}
    )


async def list_addresses(work: Work) -> AddressListResponse:
    """只列出主动保存的地址，不从订单历史推断地址簿。"""
    rows = await repo.addresses(work.db, work.actor)
    return AddressListResponse(items=[_response(work, row) for row in rows])


async def save(work: Work, body: AddressUpdate, address_id: str = "") -> AddressResponse:
    """创建或更新一条本人地址，重试读取最新记录，不恢复已删除地址。"""
    action = "updateAddress" if address_id else "createAddress"
    previous = await work.intent(action, body, address_id)
    target = previous.resource if previous else address_id
    row = await repo.address(work.db, work.actor, target) if target else None
    if target and not row:
        raise missing()
    if previous and row:
        return _response(work, row)
    secret = encode(work, body)
    if body.is_default:
        await repo.clear_default(work.db, work.actor)
    if row:
        row.address_secret = secret
        row.is_default = body.is_default
    else:
        row = await insert(
            work.db,
            repo.Address(account_id=work.actor, address_secret=secret, is_default=body.is_default),
        )
    await work.record(action, row.id, body, address_id, audit=False)
    return _response(work, row)


async def remove(work: Work, address_id: str) -> ResultResponse:
    """同一删除意图重试可成功，其他账号的地址等同于不存在。"""
    if not await work.intent("deleteAddress", resource=address_id):
        row = await repo.address(work.db, work.actor, address_id)
        if not row:
            raise missing()
        await repo.remove_address(work.db, row)
        await work.record("deleteAddress", address_id, resource=address_id, audit=False)
    return ResultResponse()
