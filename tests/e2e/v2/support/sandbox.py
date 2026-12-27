"""由验收脚本经私有管道启动本机 API。每个场景单独建 schema，指令不暴露给 HTTP。"""

import asyncio
import json
import os
import socket
import sys
from contextlib import AsyncExitStack, redirect_stdout
from datetime import UTC, datetime, timedelta
from typing import TextIO

import uvicorn
from fastapi import FastAPI
from qihe.core.security import hash_password
from qihe.main import create_app
from qihe.models.identity import Account, Store
from qihe.platform.channel import Delivery
from qihe.services.jobs import sweep
from sqlalchemy import update
from tests.offline import OfflineChannel, offline_app
from tools.testing import new_sandbox


async def command(app: FastAPI, channel: OfflineChannel | None, action: str) -> object:
    """只控制本轮测试的许可期限和离线通道，统计值不含任何订单、身份或签名数据。"""
    runtime = app.state.runtime
    if not runtime.config.test_schema.startswith("test_"):
        raise RuntimeError("非独立测试环境")
    if action == "expire":
        # 只改变期限，不推动 revision，检查客户端能否感知自然到期。
        async with runtime.sessions.begin() as session:
            await session.execute(
                update(Store)
                .where(Store.code == "qihe")
                .values(licensed_until=datetime.now(UTC) - timedelta(seconds=1))
            )
        return True
    if not channel:
        raise RuntimeError("当前场景不使用微信")
    if action == "received" and channel.shipments == 1:
        channel.delivered = Delivery(3, True, True)
        return True
    if action == "counters":
        return [channel.exchanges, len(channel.prepayments), channel.shipments]
    if action == "drop-refund":
        channel.refund_unknown = True
        return True
    if action == "reconcile":
        await sweep(runtime)
        return True
    if action == "refund-counts":
        return [len(channel.refund_submissions), channel.refund_checks]
    raise ValueError("验收指令无效")


async def serve(app: FastAPI, channel: OfflineChannel | None, pipe: TextIO) -> None:
    """交给系统分配回环端口，只在 API 已就绪后通知父进程；管道关闭时释放连接。"""
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        config = uvicorn.Config(
            app, access_log=False, log_level="error", ws="none", proxy_headers=False
        )
        server = uvicorn.Server(config)
        task = asyncio.create_task(server.serve(sockets=[sock]))
        try:
            while not server.started:
                if task.done():
                    raise RuntimeError("本机实例未就绪")
                await asyncio.sleep(0.03)

            # 浏览器只持有本次创建的随机口令，不读取或传递演示库口令。
            if not app.state.runtime.config.test_schema.startswith("test_"):
                raise RuntimeError("测试实例未隔离")
            passwords = json.loads(await asyncio.to_thread(sys.stdin.readline))
            async with app.state.runtime.sessions.begin() as session:
                for shop in ("qihe", "songyu"):
                    password_hash = await hash_password(passwords[shop])
                    await session.execute(
                        update(Account)
                        .where(Account.shop == shop, Account.role == "ADMIN")
                        .values(password_hash=password_hash)
                    )
            print(sock.getsockname()[1], file=pipe, flush=True)
            while line := await asyncio.to_thread(sys.stdin.readline):
                result = await command(app, channel, line.strip())
                print(json.dumps(result), file=pipe, flush=True)
        finally:
            server.should_exit = True
            await task


async def main(pipe: TextIO) -> None:
    """复用服务端测试工具禁止生产模式。微信包只接离线通道，不配置实际商户。"""
    settings = await new_sandbox()
    channel = None
    async with AsyncExitStack() as stack:
        if sys.argv[1] == "wechat":
            channel = OfflineChannel()
            _, runtime = await stack.enter_async_context(
                offline_app(
                    settings,
                    channel,
                    app_id="wx0000000000000000",
                    merchant="1000000001",
                )
            )
            settings = runtime.config
        elif sys.argv[1] != "local":
            raise ValueError("未知运行目标")
        app = create_app(settings, channel=channel, background=False)
        await serve(app, channel, pipe)


if __name__ == "__main__":
    # 命令通道仅输出端口、布尔值与计数。应用与迁移日志不进入终端或测试报告。
    control_pipe = sys.stdout
    with open(os.devnull, "w") as sink, redirect_stdout(sink):
        asyncio.run(main(control_pipe))
