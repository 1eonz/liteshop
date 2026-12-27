"""单机容器入口。配置来自只读挂载，服务与维护动作分开，启动和健康检查不会改表或创建店主。"""

import asyncio
import os
import sys
from pathlib import Path

from qihe.core.config import Settings


def settings() -> Settings:
    """容器禁止使用宿主机 .env，核实镜像要求的模式和本次挂载配置。"""
    profile = os.getenv("QIHE_PROFILE")
    if profile not in ("DRILL", "RELEASE"):
        raise ValueError("未指定部署环境")
    return Settings.from_file(
        Path("/run/secrets/settings"), "DRILL" if profile == "DRILL" else "RELEASE"
    )


def probe(config: Settings, port: int) -> None:
    """只对本机固定接口作无凭据、无跳转的就绪查询，发布模式向回环上游转交规范 Host。"""
    import httpx

    response = httpx.get(
        f"http://127.0.0.1:{port}/ready",
        headers={"Host": config.host or "127.0.0.1"},
        timeout=3,
        follow_redirects=False,
        trust_env=False,
    )
    if response.status_code != 200 or response.json() != {"status": "ready"}:
        raise RuntimeError("服务尚未就绪")


def main() -> None:
    """启动只读取已配置数据库。升级、开店和隔离验证必须经维护人单独调用。"""
    config = settings()
    match sys.argv[1:]:
        case ["probe"]:
            probe(config, 8110)
        case ["serve"]:
            import uvicorn

            from qihe.main import create_app

            uvicorn.run(
                create_app(config),
                host="0.0.0.0",
                port=8110,
                access_log=False,
                proxy_headers=False,
                ws="none",
            )
        case ["open-shop", *arguments]:
            from tools.open_shop import main as open_shop

            open_shop(config, arguments)
        case ["migrate"]:
            from tools.migration import migrate

            migrate(config)
        case ["seed"] if config.profile == "DRILL":
            from tools.seed import seed

            asyncio.run(seed(config))
        case ["audit"]:
            from tools.rollout.recovery import verify

            asyncio.run(verify(config, "", False))
        case ["verify" | "compare" as action, copy] if copy:
            from tools.rollout.recovery import verify

            asyncio.run(verify(config, copy, action == "compare"))
        case _:
            raise ValueError("未知维护动作")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        # 启动、迁移和恢复异常可能携带 SQL、渠道标识或私有配置，不向日志或外部诊断服务转发原文。
        raise SystemExit("容器操作失败，核对配置、迁移、原渠道与数据库") from None
