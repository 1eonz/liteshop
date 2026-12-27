"""本机和容器共用的 Alembic 前向迁移入口。"""

from alembic import command
from alembic.config import Config

from qihe.core.config import ROOT, Settings


def migrate(config: Settings) -> None:
    """由迁移配置接收受限的目标库，始终升级到当前版，绝不执行清表。"""
    migration = Config(str(ROOT / "alembic.ini"))
    migration.attributes["settings"] = config
    command.upgrade(migration, "head")
