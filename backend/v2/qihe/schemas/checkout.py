"""购物车、配送地址、报价和下单的输入及只读快照。"""

from typing import Annotated, Literal

from pydantic import AwareDatetime, Field, StrictBool

from qihe.schemas.common import Cents, Department, Input, Nonempty, Output, Quantity, Reference

type Region = Annotated[str, Field(min_length=1, max_length=32)]


class Address(Input):
    """下单用的一次性地址，不能隐式写回地址簿。"""

    name: Nonempty = Field(max_length=40)
    phone: str = Field(pattern=r"^1[0-9]{10}$", min_length=11, max_length=11)
    province: Region
    city: Region
    district: Region
    detail: str = Field(min_length=2, max_length=160)


class AddressUpdate(Address):
    """保存地址时显式指定默认状态。"""

    is_default: StrictBool


class AddressResponse(AddressUpdate):
    """地址簿资源编号与用户绑定。"""

    id: Reference


class AddressListResponse(Output):
    """只返回本人保存的地址。"""

    items: list[AddressResponse]


class LineInput(Input):
    """商品规格与件数，不接受客户端单价。"""

    sku_id: Reference
    quantity: Quantity


class CartItemUpdate(Input):
    """首次 ADD 累加，SET 替换；重试不得再次应用。"""

    mode: Literal["ADD", "SET"]
    quantity: Quantity


class CartLine(Output):
    """不可见行保留删除所需编号，其他识别信息使用空值。"""

    sku_id: Reference
    quantity: Quantity
    product_id: str = ""
    title: str = ""
    sku_label: str = ""
    department: Department
    image_key: str = ""
    image_data: str = Field(default="", max_length=32768, exclude_if=lambda value: not value)
    price_cents: Cents = 0
    available_stock: int = 0
    max_per_order: Quantity = 1
    blocked_reason: str = ""


class CartResponse(Output):
    """返回按当前资格重新核对的清单。"""

    items: list[CartLine]


class ItemsCreate(Input):
    """一次结算不超过 50 种规格。"""

    items: list[LineInput] = Field(min_length=1, max_length=50)


class QuoteCreate(ItemsCreate):
    """服务端按省份和商品分组计费。"""

    province: Region
    # 老客户端省略时保持原报价及请求指纹，不自动选择折扣。
    campaign_id: Reference = Field(default="", exclude_if=lambda value: not value)


class OrderLine(Output):
    """下单时的规格与单价快照。"""

    product_id: Reference
    sku_id: Reference
    title: str
    sku_label: str
    image_key: str
    image_data: str = Field(default="", max_length=32768, exclude_if=lambda value: not value)
    department: Department
    price_cents: Cents
    quantity: Quantity
    # 记录整行优惠，保留原始单价，避免非整除时舍弃尾分。
    discount_cents: Cents = Field(default=0, exclude_if=lambda n: not n)
    # 只在读取原单详情时补充，报价、下单与改单的不可变快照不携带当前退回状态。
    returnable_quantity: int | None = Field(default=None, ge=0, exclude_if=lambda n: n is None)
    # 老订单缺失的字段在序列化时省略，禁止以当前资料伪造原确认。
    weight_grams: int | None = Field(
        default=None, ge=1, le=1000000, exclude_if=lambda value: value is None
    )
    return_policy: str | None = Field(
        default=None, max_length=500, exclude_if=lambda value: value is None
    )


class DeliveryGroup(Output):
    """每组独立包装与计费，发货时分别提供物流记录。"""

    department: Department
    packaging: str
    freight_cents: Cents
    items: list[OrderLine] = Field(min_length=1)


class QuoteResponse(Output):
    """报价期间不占货，提交后仍需复核。"""

    groups: list[DeliveryGroup] = Field(min_length=1)
    subtotal_cents: Cents
    discount_cents: Cents = Field(default=0, exclude_if=lambda n: not n)
    freight_cents: Cents
    total_cents: Cents
    quote_token: Nonempty
    expires_at: AwareDatetime
    requires_private_consent: bool
    requires_otc_consent: bool


class OrderCreate(ItemsCreate):
    """订单必须带原报价、实付总额和逐类确认。"""

    address: Address
    quote_token: Nonempty
    total_cents: Cents
    private_consent: StrictBool
    otc_consent: StrictBool
    from_cart: StrictBool
    campaign_id: Reference = Field(default="", exclude_if=lambda value: not value)
