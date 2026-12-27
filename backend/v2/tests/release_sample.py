"""只给独立 DRILL 首次验收写入两笔合成样单。不能连宿主机演示端口或读取任何正式配置。"""

import argparse
import asyncio
from pathlib import Path

import httpx

from tests.client import Api
from tools.rollout.activation import history, ready
from tools.rollout.machine import Machine, local_engine, location


async def sample(machine: Machine) -> None:
    """从真实回环 HTTP 下两单，付第一单。覆盖按批拆分、待付占用及支付后等待发货的库存。"""
    async with httpx.AsyncClient(
        base_url=f"http://127.0.0.1:{machine.port}/api/v2", trust_env=False, timeout=10
    ) as client:
        buyer = await Api(client, machine.config).buyer()
        sku = await buyer.sku()
        first = await buyer.order(sku, 2)
        paid = await buyer.pay(first["id"])
        pending = await buyer.order(sku)
        if paid["paymentStatus"] != "SUCCESS" or pending["status"] != "PENDING_PAYMENT":
            raise RuntimeError("样单状态不符")


def main() -> None:
    """要求目标镜像已核实且订单表为空。重跑拒绝追加订单，避免篡改已有的验收样本。"""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", type=Path, default=Path("E:/LiteShop/deployments"))
    parser.add_argument("--instance", required=True)
    args = parser.parse_args()
    local_engine()
    machine = Machine.load(location(args.base, args.instance, False), False)
    tag = history(machine.folder)[-1]
    ready(machine, tag)
    if not machine.run(tag, "api", "audit").endswith("orders=0 locked=0"):
        raise RuntimeError("本实例已有样单，请勿重复生成")
    asyncio.run(sample(machine))
    checked = machine.run(tag, "api", "audit")
    if not checked.endswith("orders=2 locked=3"):
        raise RuntimeError("样单总数和占用不符")
    print(checked)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        raise SystemExit("样单未完成，请核对空白演练实例是否已导入样例，勿重复提交") from None
