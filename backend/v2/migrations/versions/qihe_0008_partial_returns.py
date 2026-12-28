"""允许一笔支付分次退回。历史实收、核销金额和库存流水沿用原工单。"""

import sqlalchemy as sa
from alembic import op

revision: str = "qihe_0008"
down_revision: str | None = "qihe_0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """先恢复历史整退的关联和金额，再替换唯一约束，禁止推测未核实的到账。"""
    for table, column in (
        ("orders", "refunded_cents"),
        ("tickets", "return_quantity"),
        ("tickets", "refund_cents"),
    ):
        op.add_column(table, sa.Column(column, sa.Integer(), nullable=False, server_default="0"))
    op.add_column(
        "tickets",
        sa.Column("refund_verified", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column(
        "inventory_entries", sa.Column("ticket_id", sa.String(), sa.ForeignKey("tickets.id"))
    )
    op.execute("""UPDATE tickets t SET refund_cents=o.total_cents
        FROM orders o WHERE t.order_id=o.id AND t.kind='REFUND'""")
    op.execute("""UPDATE tickets t SET refund_verified=true FROM refunds r
        WHERE t.id=r.ticket_id AND r.verified""")
    op.execute("""UPDATE orders o SET refunded_cents=verified.amount
        FROM (SELECT p.order_id, sum(r.amount_cents) AS amount FROM payments p
              JOIN (SELECT payment_id,amount_cents FROM refunds WHERE verified UNION ALL
                    SELECT payment_id,amount_cents FROM late_refunds WHERE verified) r
              ON p.id=r.payment_id GROUP BY p.order_id) verified
        WHERE verified.order_id=o.id""")
    op.execute("""UPDATE inventory_entries e SET ticket_id=r.ticket_id FROM return_receipts r
        WHERE e.order_id=r.order_id AND e.kind IN ('RETURN','QUARANTINE','RESTOCK')""")
    op.create_check_constraint(
        "ck_order_refunded", "orders", "refunded_cents BETWEEN 0 AND total_cents"
    )
    op.create_check_constraint(
        "ck_ticket_refund", "tickets", "return_quantity BETWEEN 0 AND 99 AND refund_cents >= 0"
    )
    # 每工单仍只有一次实收与一次原路退款。支付只允许一笔未核实，其余必须已完结。
    op.create_index("ix_refunds_payment_id", "refunds", ["payment_id"])
    op.create_index(
        "uq_pending_refund",
        "refunds",
        ["payment_id"],
        unique=True,
        postgresql_where=sa.text("NOT verified"),
    )
    op.create_index("ix_return_receipts_order_id", "return_receipts", ["order_id"])
    op.create_index(
        "uq_stock_forward",
        "inventory_entries",
        ["batch_id", "order_id", "kind"],
        unique=True,
        postgresql_where=sa.text("ticket_id IS NULL"),
    )
    op.create_unique_constraint(
        "uq_stock_ticket", "inventory_entries", ["batch_id", "ticket_id", "kind"]
    )
    op.drop_constraint(
        "inventory_entries_batch_id_order_id_kind_key", "inventory_entries", type_="unique"
    )
    op.drop_constraint("refunds_payment_id_key", "refunds", type_="unique")
    op.drop_constraint("return_receipts_order_id_key", "return_receipts", type_="unique")


def downgrade() -> None:
    """分次退款无法安全压回单笔，保留核销与实收记录供人工复核。"""
    raise RuntimeError("不支持自动合并多笔实收及退款")
