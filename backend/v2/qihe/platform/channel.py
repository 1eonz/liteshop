"""定义支付与小程序接口所需的最小可信结果，供真实适配器和离线替身共用。"""

from dataclasses import dataclass
from datetime import datetime
from typing import Literal, Protocol

from qihe.schemas.orders import Shipment, WechatPaymentArgs


@dataclass(frozen=True, repr=False)
class Trade:
    """经渠道核验的支付结果。只有成功时可据此记账，未决不得当成已关闭。"""

    reference: str
    status: Literal["SUCCESS", "PENDING", "CLOSED", "NOTPAY", "ABSENT"]
    transaction: str = ""
    amount: int = 0
    openid: str = ""


@dataclass(frozen=True, repr=False)
class RefundResult:
    """原路退的查询结果，缺失仅表示尚未在渠道查到此退款。"""

    status: Literal["SUCCESS", "PENDING", "ABSENT"]
    reference: str = ""


@dataclass(frozen=True, repr=False)
class Delivery:
    """平台订单状态与本地全组物流是否吻合分开判断，防止把部分上传当成全部送达。"""

    state: int
    matched: bool
    reported: bool


class Channel(Protocol):
    """所有接口失败须抛出明确错误，业务服务不允许因渠道失败切到模拟结果。"""

    async def trial_code(self, scene: str) -> bytes:
        """返回体验版预览的小程序码字节，业务层再核验像素及原授权。"""
        ...

    async def exchange(self, code: str) -> str:
        """用一次性登录凭据换取当前应用的 openid。"""
        ...

    async def prepay(self, reference: str, amount: int, openid: str, expires: datetime) -> str:
        """以原商户单号提交预支付，返回 prepay_id。"""
        ...

    def sign(self, prepay_id: str) -> WechatPaymentArgs:
        """只在发起支付时为当前会话生成小程序调起参数。"""
        ...

    async def query(self, reference: str) -> Trade:
        """向原收单商户查询当前支付状态。"""
        ...

    async def close(self, reference: str) -> None:
        """请求关闭，调用方仍需核实关单结果。"""
        ...

    def callback(self, headers: dict[str, str], body: bytes) -> Trade:
        """对原始微信回调验签、解密并提取交易身份。"""
        ...

    async def refund(
        self,
        reference: str,
        transaction: str,
        amount: int,
        query: bool,
        *,
        total: int | None = None,
    ) -> RefundResult:
        """按退款号提交或核实本次 amount 分。total 为原交易总分，省略时沿用整退。"""
        ...

    async def shipping(
        self,
        transaction: str,
        openid: str,
        shipments: list[Shipment],
        uploaded_at: datetime,
        phone_tail: str,
    ) -> None:
        """上报已出库的物流信息，不执行任何数据库操作。"""
        ...

    async def delivery(
        self, transaction: str, openid: str, reference: str, shipments: list[Shipment]
    ) -> Delivery:
        """核对微信订单管理中的原商户单号和每一组物流。"""
        ...
