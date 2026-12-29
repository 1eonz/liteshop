"""订单实际成本调整保留全量修订，不改支付流水和原单快照。"""

from sqlalchemy import CheckConstraint, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from qihe.models.base import Record


class OrderCost(Record):
    """本店财务登记的整单运费与逐规格进价。未登记的规格仍按原批次采购价取数。"""

    __tablename__ = "order_costs"
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"))
    revision: Mapped[int]
    shipping_cents: Mapped[int | None]
    units: Mapped[dict[str, int]] = mapped_column(JSONB)
    actor_id: Mapped[str] = mapped_column(ForeignKey("accounts.id"))
    reason_secret: Mapped[str]
    __table_args__ = (
        UniqueConstraint("order_id", "revision"),
        CheckConstraint("revision>1 AND (shipping_cents IS NULL OR shipping_cents>=0)"),
    )
