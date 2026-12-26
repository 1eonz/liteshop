"""为新微信订单保存原交易 AppID 和直连商户号，旧单待人工核实，不从当前配置回填。"""

import sqlalchemy as sa
from alembic import op

revision: str = "qihe_0004"
down_revision: str | None = "qihe_0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """只为 orders 增加两个可空标识，兼容本地演示单及升级前的历史订单。"""
    op.add_column("orders", sa.Column("wechat_app_id", sa.String(), nullable=True))
    op.add_column("orders", sa.Column("wechat_merchant_id", sa.String(), nullable=True))


def downgrade() -> None:
    """保留原交易身份，修复时通过新增迁移向前恢复，避免丢失渠道核对依据。"""
    raise RuntimeError("不支持移除原交易标识，请人工审核向前恢复方案")
