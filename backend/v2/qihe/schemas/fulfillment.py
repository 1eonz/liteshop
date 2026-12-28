"""运费、批次流水及交运后退回凭证。数量为件，含包装实重为克，金额为整数分。"""

from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import AwareDatetime, Field, StrictBool, model_validator

from qihe.schemas.checkout import Address
from qihe.schemas.common import Department, Input, Output, Quantity, Reference, Revision

type Movement = Literal[
    "RECEIVE", "RESERVE", "RELEASE", "SHIP", "RECALL", "RETURN", "QUARANTINE", "RESTOCK"
]
type RegionCode = Annotated[str, Field(min_length=1, max_length=10)]


class FreightRule(Input):
    """一个类目下的默认或省级运费规则，首段和续段按同一计费单位核算。"""

    department: Department
    regions: list[RegionCode] = Field(max_length=31)
    mode: Literal["COUNT", "WEIGHT", "BLOCK"]
    first_units: int = Field(strict=True, ge=1, le=1000000)
    first_cents: int = Field(strict=True, ge=0, le=10000000)
    step_units: int = Field(strict=True, ge=1, le=1000000)
    step_cents: int = Field(strict=True, ge=0, le=10000000)


class FreightUpdate(Input):
    """按读取时的版本号完整替换本店配置。"""

    revision: Revision
    rules: list[FreightRule] = Field(min_length=3, max_length=96)


class FreightResponse(Output):
    """包含当前门店已生效版本及全部默认和省级规则。"""

    revision: Revision
    rules: list[FreightRule]


class MovementResponse(Output):
    """单次库存变化与该批次操作后的结余；待检和隔离不改变可售实物。"""

    id: Reference
    created_at: AwareDatetime
    product_id: Reference
    sku_id: Reference
    title: str
    sku_label: str
    batch_id: Reference
    lot_no: Reference
    kind: Movement
    physical_delta: int
    locked_delta: int
    physical: int
    locked: int
    quantity: int
    order_id: str
    request_id: UUID


class OrderChange(Input):
    """每个请求只有一个动作，禁止额外参数或无关字段参与签名。"""

    revision: Revision
    action: Literal["NOTE", "CANCEL", "ADDRESS", "PRICE"]
    reason: str = Field(min_length=1, max_length=300)
    address: Address | None = None
    sku_id: Reference = ""
    price_cents: int = Field(default=0, strict=True, ge=1, le=2147483647)

    @model_validator(mode="after")
    def require_payload(self) -> Self:
        """原单备注直接使用依据文本。地址和单价各自仅接受完整的必要字段。"""
        fields = self.model_fields_set - {"action", "reason", "revision"}
        needed = {"ADDRESS": {"address"}, "PRICE": {"sku_id", "price_cents"}}.get(
            self.action, set()
        )
        if fields != needed or (self.action == "ADDRESS" and self.address is None):
            raise ValueError("变更字段不匹配")
        return self


class DispatchLot(Output):
    """原交运分配的规格、批号及件数，不根据当前商品或余额推测。"""

    sku_id: Reference
    lot_no: Reference
    quantity: Quantity
    # 从未验收时沿用出库件数，保持整单交接输入兼容。
    returnable_quantity: int | None = Field(default=None, ge=0, exclude_if=lambda n: n is None)


class ReturnItem(Input):
    """按原实物核实封签、破损与能否复售。"""

    sku_id: Reference
    lot_no: Reference
    quantity: Quantity
    condition: Literal["SEALED", "DAMAGED", "OPENED"]
    restock: StrictBool


class ReturnInspection(Input):
    """按工单提交实物清单，最多五十项规格各拆成九十九个单件批次。"""

    items: list[ReturnItem] = Field(min_length=1, max_length=4950)
    evidence: str = Field(min_length=1, max_length=120)


class ReturnReceiptResponse(Output):
    """仅展示核验凭据和数量，交接单、操作人及内部判断不返回买家。"""

    id: Reference
    ticket_id: Reference
    created_at: AwareDatetime
    received: int
    restocked: int
    quarantined: int
