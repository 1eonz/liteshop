"""单机启动、归档、恢复与兼容镜像切换。每个阶段失败即停，只在最终通过就绪检查后追加记录。"""

import re
from pathlib import Path

from qihe.core.deployment import SCHEMA_HEAD, UPGRADE_FROM, release_shops
from tools.hosted import probe
from tools.rollout.images import registered
from tools.rollout.machine import Machine, docker
from tools.rollout.recovery import COPY_NAME

ARCHIVE = re.compile(r"[0-9]{8}T[0-9]{6}Z-[0-9a-f-]{36}")
UP = ("up", "-d", "--wait", "--wait-timeout", "120", "--pull", "never", "--no-build")


def history(folder: Path) -> list[str]:
    """按排他创建的递增序号读取历次生效标签，不从运行中或失败容器猜测已放行版本。"""
    return [record.read_text("ascii").strip() for record in sorted(folder.glob("*.active"))]


def previous(tags: list[str]) -> str:
    """只允许回到最近一次不同的已放行标签，不能以回退为名指定未知镜像。"""
    if len(tags) < 2 or tags[-1] == tags[-2]:
        raise ValueError("没有上一兼容版本")
    return tags[-2]


def sql(machine: Machine, tag: str, query: str) -> str:
    """仅经项目内维护套接字执行脚本固定的只读语句，不接受外部 SQL 或任意库名。"""
    return machine.postgres(
        tag,
        "psql",
        "-XAtq",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "postgres",
        "-d",
        str(machine.config.database.database),
        "-c",
        query,
    )


def revision(machine: Machine, tag: str) -> str:
    """先核对连接目标和数据版本。仅完全空白的 public 允许作为首次安装。"""
    state = sql(
        machine,
        tag,
        """
        SELECT current_database() || ':' || CASE
          WHEN to_regclass('public.alembic_version') IS NOT NULL THEN 'known'
          WHEN EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public') THEN 'unknown'
          ELSE 'empty' END
    """,
    )
    database = str(machine.config.database.database)
    if state == database + ":empty":
        return ""
    if state != database + ":known":
        raise RuntimeError("目标库不符或存在没有迁移依据的旧数据")
    version = sql(machine, tag, "SELECT version_num FROM public.alembic_version")
    if version not in UPGRADE_FROM:
        raise RuntimeError("拒绝未知、过旧或多头迁移版本")
    return version


def backup(machine: Machine, tag: str) -> str:
    """只在可识别的本轮库执行一次完整归档，返回自动生成的名称，不读取备份内容。"""
    if not revision(machine, tag):
        raise RuntimeError("尚未安装，拒绝把空白库当作可恢复备份")
    name = machine.run(tag, "backup", "once")
    if not ARCHIVE.fullmatch(name):
        raise RuntimeError("归档未取得完成标记")
    print(f"backup {name}", flush=True)
    return name


def archives(machine: Machine, tag: str) -> None:
    """只展示已写入完成标记的归档标识，完整性由恢复步骤再次检查。"""
    result = machine.postgres(tag, "sh", "/opt/archive.sh", "list")
    for name in result.splitlines():
        if ARCHIVE.fullmatch(name):
            print(name)


def restore(machine: Machine, tag: str, archive: str, compare: bool = False) -> None:
    """恢复到随机空库并核验原单、占用、渠道及解密。只在停写窗口比较全量数据和约束。"""
    if not ARCHIVE.fullmatch(archive):
        raise ValueError("只接受本机备份标识")
    copy = machine.postgres(tag, "sh", "/opt/archive.sh", "restore", archive)
    if not COPY_NAME.fullmatch(copy):
        raise RuntimeError("未确认新库恢复成功")
    result = machine.run(tag, "api", "compare" if compare else "verify", copy)
    print(f"restored {copy} {result} compared={compare}", flush=True)


def running(machine: Machine, tag: str, service: str) -> tuple[str, str]:
    """查询正在运行的容器及健康状态。与本地登记分开核实，避免依赖已停止的旧容器。"""
    container = machine.compose(tag, "ps", "-q", service)
    if not container:
        return "", "stopped"
    if not re.fullmatch("[0-9a-f]{12,64}", container):
        raise RuntimeError("本机服务未唯一运行")
    inspected = docker("inspect", "--format", "{{.Image}} {{.State.Health.Status}}", container)
    actual, _, health = inspected.partition(" ")
    return actual, health


def rollback_target(machine: Machine, tags: list[str]) -> str:
    """失败切换未登记。目标是恢复最近通过的服务，只有它仍健康运行时才往前退一版。"""
    if not tags:
        raise ValueError("没有已通过验收的兼容版本")
    last = tags[-1]
    digest = registered(machine, last)
    if running(machine, last, "api") != (digest, "healthy"):
        return last
    return previous(tags)


def ready(machine: Machine, tag: str) -> None:
    """只读复核数据库版本、运行容器的真实镜像 ID、备份服务及应用就绪信号。"""
    digest = registered(machine, tag)
    if revision(machine, tag) != SCHEMA_HEAD:
        raise RuntimeError("当前库与登记版本不一致")
    for service in ("api", "backup"):
        actual, health = running(machine, tag, service)
        if health != "healthy" or (service == "api" and actual != digest):
            raise RuntimeError("容器健康或实际运行镜像未核实")
    probe(machine.config, machine.port)
    print(f"ready {tag} image={digest[:19]} schema={SCHEMA_HEAD}", flush=True)


def activate(machine: Machine, tag: str, *, rollback: bool) -> None:
    """先验证本地镜像及现库，再归档并独立恢复。回退只换相容镜像，绝不修改数据库版本。"""
    tags = history(machine.folder)
    if rollback and tag != rollback_target(machine, tags):
        raise ValueError("回退目标未登记")
    registered(machine, tag)
    machine.compose(tag, *UP, "--no-recreate", "postgres", "redis")
    version = revision(machine, tag)
    if not version and (tags or rollback):
        raise RuntimeError("已运行的部署缺少原库，拒绝用空库替换")
    if rollback and version != SCHEMA_HEAD:
        raise RuntimeError("回退要求原库与镜像版本完全兼容")
    if version and machine.config.profile == "RELEASE":
        # 先核对已开门店，避免有未决售后或需要继续查单的买家在换包时失去入口。
        stores = sql(machine, tag, "SELECT code FROM public.stores").splitlines()
        if not set(stores) <= release_shops(machine.config.values):
            raise RuntimeError("小程序清单遗漏已开门店，保留旧服务并停止切换")
    changed = not tags or tag != tags[-1]
    if version and (changed or version != SCHEMA_HEAD):
        # 在维护窗口暂停本项目 HTTP 与补偿任务，完整比较归档和当前数据。失败时保留现场。
        machine.compose(tag, "stop", "api")
        restore(machine, tag, backup(machine, tag), compare=True)
    if version != SCHEMA_HEAD:
        machine.run(tag, "api", "migrate")
        if revision(machine, tag) != SCHEMA_HEAD:
            raise RuntimeError("前向迁移完成标记不符")
    # 无论是否更换标签，已存在的订单必须可以用当前密钥读取，且应用和商户身份逐单相符。
    print(machine.run(tag, "api", "audit"), flush=True)
    machine.compose(tag, *UP, "--no-recreate", "backup")
    machine.compose(tag, *UP, "--no-deps", "--force-recreate", "api")
    ready(machine, tag)
    if changed:
        with (machine.folder / f"{len(tags) + 1:08}.active").open("x", encoding="ascii") as stream:
            stream.write(tag + "\n")
