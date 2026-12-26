"""与 OpenAPI 的大小写、整数分、状态、分页和错误信封保持一致。"""

from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from pydantic.alias_generators import to_camel

type Department = Literal["DAILY", "PRIVATE", "OTC"]
type OrderStatus = Literal["PENDING_PAYMENT", "PAID", "SHIPPED", "COMPLETED", "CANCELLED"]
type PaymentStatus = Literal["UNPAID", "PENDING", "SUCCESS", "CLOSED", "REFUNDING", "REFUNDED"]
type TicketStatus = Literal["OPEN", "RESOLVED", "REJECTED"]
type TicketKind = Literal["SERVICE", "QUALITY", "REFUND"]
type PaymentMode = Literal["LOCAL", "WECHAT", "DISABLED"]
type Role = Literal["BUYER", "ADMIN"]

# 数字类型禁止把 true 或数字字符串当作分、数量、版本号。
type Cents = Annotated[int, Field(strict=True, ge=0, le=2147483647)]
type Quantity = Annotated[int, Field(strict=True, ge=1, le=99)]
type Revision = Annotated[int, Field(strict=True, ge=1)]
type Reference = Annotated[str, StringConstraints(min_length=1, max_length=64)]
type Nonempty = Annotated[str, StringConstraints(min_length=1)]


class Input(BaseModel):
    """仅接受契约中的 camelCase 字段，避免客户端误传金额、店铺或权限。"""

    model_config = ConfigDict(alias_generator=to_camel, extra="forbid", serialize_by_alias=True)


class Output(Input):
    """服务组装时允许 Python 字段名，HTTP 层输出 camelCase。"""

    model_config = ConfigDict(validate_by_name=True)


class ResultResponse(Output):
    """注销与删除操作的终态。"""

    ok: bool = True


class ApiErrorResponse(Output):
    """错误只带已筛选的业务信息，不回显非法请求内容。"""

    code: int
    message: str
    # 默认转换会生成 i18NKey，契约中的缩写须原样保留。
    i18n_key: str = Field(serialization_alias="i18nKey")
    request_id: UUID
    field: str = ""


class Success[T: BaseModel](Output):
    """v2 成功信封。UUID 与幂等写入或本次读取一一对应。"""

    data: T
    request_id: UUID
    message: str = "成功"
    code: Literal[0] = 0


class PageResponse[T: BaseModel](Output):
    """先按本店可见范围裁剪，再计算总数和截取当前页。"""

    list: list[T]
    total: int
    page: int
    size: int


class PaginationQuery(Output):
    """跨域共享的页码和条数。"""

    page: int = Field(default=1, ge=1)
    size: int = Field(default=20, ge=1, le=100)

    @property
    def offset(self) -> int:
        """保持请求页码原值，仅将超大偏移截到 PostgreSQL bigint 上界，避免越界页触发驱动溢出。"""
        return min((self.page - 1) * self.size, 2**63 - 1)

    def response[T: BaseModel](self, values: list[T], total: int) -> PageResponse[T]:
        """仓储在同一数据库快照内完成权限过滤、计数和分页，服务层不再截取完整集合。"""
        return PageResponse(list=values, total=total, page=self.page, size=self.size)
