"""栖和独立版迁移 ${message}。本版本只创建缺少的结构，提交前应人工复核。"""
from alembic import op
import sqlalchemy as sa
${imports if imports else ""}

revision: str = ${repr(up_revision)}
down_revision: str | None = ${repr(down_revision)}
branch_labels = ${repr(branch_labels)}
depends_on = ${repr(depends_on)}


def upgrade() -> None:
    """按外键顺序建表与索引，保障同一业务意图、批次和支付流水的唯一性。"""
    ${upgrades if upgrades else "pass"}


def downgrade() -> None:
    """自动降级可能销毁历史流水。请保留原库，在隔离副本按备份恢复。"""
    raise RuntimeError("不支持自动删表，请人工审核回退计划")
