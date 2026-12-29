"""从 backend/v2 管理独立单机实例。默认演练，真实配置只能显式选择；不推送、下载或删除数据。"""

import argparse
import sys
from pathlib import Path

from qihe.core.config import Settings
from tools.rollout.activation import (
    activate,
    archives,
    backup,
    history,
    ready,
    restore,
    rollback_target,
)
from tools.rollout.images import build, check_wheels, registered
from tools.rollout.machine import Machine, initialize, local_engine, location


def parser() -> argparse.ArgumentParser:
    """每个动作只接收必需的公开参数。密钥来自独立配置，店主口令只从交互终端输入。"""
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--base", type=Path, default=Path("E:/LiteShop/deployments"))
    cli.add_argument("--instance", default="practice")
    cli.add_argument("--release", action="store_true", help="显式选择独立的 RELEASE 配置目录")
    actions = cli.add_subparsers(dest="action", required=True)
    actions.add_parser("init").add_argument("--port", type=int, default=18141)
    actions.add_parser("preflight").add_argument("--host", action="store_true")
    image = actions.add_parser("build")
    image.add_argument("tag")
    # 单独检查和构建共享相同的依赖目录，避免默认值随升级分叉。
    for command in (image, actions.add_parser("check-wheels")):
        command.add_argument(
            "--wheels", type=Path, default=Path("E:/LiteShop/cache/plan41-wheelhouse")
        )
    actions.add_parser("start").add_argument("tag")
    for name in ("ready", "rollback", "stop", "backup", "archives", "seed"):
        actions.add_parser(name)
    copy = actions.add_parser("restore")
    copy.add_argument("archive")
    copy.add_argument("--compare", action="store_true", help="停写后逐表核对当前库")
    shop = actions.add_parser("open-shop")
    for field in ("code", "name", "owner"):
        shop.add_argument(f"--{field}", required=True)
    return cli


def main(args: argparse.Namespace) -> None:
    """预检只读文件。其余动作只在本机单一项目执行，最后一次已通过的镜像作为默认核验目标。"""
    action = args.action
    if action == "check-wheels":
        count = check_wheels(args.wheels)
        print(f"已找到 {count} 项直接运行依赖的候选 wheel，传递依赖和目标平台仍需构建核验")
        return
    if action == "preflight" and args.host:
        if args.release:
            raise ValueError("HOST 与 RELEASE 不可混用")
        Settings.load()
        print("preflight HOST")
        return
    folder = location(args.base, args.instance, args.release)
    if action == "init":
        initialize(folder, args.port)
        print("created DRILL")
        return
    machine = Machine.load(folder, args.release)
    if action == "preflight":
        print(f"preflight {machine.config.profile}")
        return
    if action == "build":
        build(machine, args.tag, args.wheels)
        print(f"built {args.tag}")
        return
    local_engine()
    tags = history(folder)
    if action == "start":
        activate(machine, args.tag, rollback=False)
        return
    if action == "stop":
        # 首次启动中途失败也可停用项目。该命令不创建容器，保留配置、数据卷和镜像。
        machine.compose(tags[-1] if tags else "r1", "stop")
        print("stopped")
        return
    if not tags:
        raise ValueError("没有已通过验收的本机镜像")
    tag = tags[-1]
    registered(machine, tag)
    if action == "ready":
        ready(machine, tag)
    elif action == "rollback":
        activate(machine, rollback_target(machine, tags), rollback=True)
    elif action == "backup":
        backup(machine, tag)
    elif action == "archives":
        archives(machine, tag)
    elif action == "restore":
        restore(machine, tag, args.archive, args.compare)
    elif action == "seed":
        if args.release or machine.config.mode != "LOCAL":
            raise ValueError("只允许显式导入本次演练样例")
        ready(machine, tag)
        machine.run(tag, "api", "seed")
        print("seeded DRILL")
    elif action == "open-shop":
        if not sys.stdin.isatty():
            raise ValueError("开店只能在交互终端执行")
        ready(machine, tag)
        machine.compose(
            tag,
            "exec",
            "api",
            "python",
            "-m",
            "tools.hosted",
            "open-shop",
            "--code",
            args.code,
            "--name",
            args.name,
            "--owner",
            args.owner,
            interactive=True,
        )


if __name__ == "__main__":
    arguments = parser().parse_args()
    try:
        main(arguments)
    except (RuntimeError, ValueError) as error:
        # 只允许有限的运维诊断，任何 CLI 或私有文件原文均不进入输出。
        raise SystemExit(f"{arguments.action} 未完成。{error}") from None
    except Exception:
        raise SystemExit(f"{arguments.action} 未完成。核对实例、权限、依赖与配置") from None
