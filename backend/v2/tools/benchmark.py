"""在独立本机专库复现目录、后台列表与汇总的读取耗时。仅测进程内 ASGI，绝不连接运行中的应用。"""

import asyncio
from statistics import median
from time import perf_counter
from uuid import uuid4

import httpx
from sqlalchemy import text

from qihe.main import create_app
from qihe.services.context import Runtime
from tests.client import Api
from tools.seed import PRODUCTS, make_product
from tools.testing import new_sandbox


async def populate(api: Api, runtime: Runtime) -> None:
    """复制一笔经过真实报价、付款、售后入口的虚构样单，扩充到 2 千规格、5 千订单和工单。"""
    if not runtime.config.test_schema or runtime.config.mode != "LOCAL":
        raise RuntimeError("基准仅允许在独立测试命名空间运行")
    buyer = await api.buyer()
    sku = await buyer.sku()
    order = await buyer.order(sku)
    await buyer.pay(order["id"])
    await buyer.post(
        "/orders/" + order["id"] + "/tickets",
        {"kind": "SERVICE", "description": "演示咨询", "skuId": sku},
    )
    async with runtime.sessions.begin() as db:
        # 商品按门店初始配比循环生成，每件有两个规格、四个批次，保留隐藏和受限类目。
        for position in range(len(PRODUCTS), 1000):
            product = make_product("qihe", position % len(PRODUCTS))
            product.position = position
            db.add(product)
        # 合成行只用于列表读取，不伪造渠道流水或再锁库存；每笔使用独立主键、报价和请求标识。
        for statement in (
            """INSERT INTO quotes (id, created_at, account_id, fingerprint, expires_at, used)
                SELECT 'q' || n, now(), account_id, fingerprint, expires_at, true
                FROM quotes CROSS JOIN generate_series(2, 5000) n""",
            """INSERT INTO orders (id, created_at, shop, account_id, number, quote_id,
                    client_request_id, status, payment_status, mode, subtotal_cents,
                    freight_cents, total_cents, item_count, expires_at, groups, address_secret,
                    private_consent, otc_consent, shipments, shipping_sync)
                SELECT 'o' || n, now() - n * interval '1 second', shop, account_id, 'Q' || n,
                    'q' || n, gen_random_uuid()::text, status, payment_status, mode, subtotal_cents,
                    freight_cents, total_cents, item_count, expires_at, groups, address_secret,
                    private_consent, otc_consent, shipments, shipping_sync
                FROM orders CROSS JOIN generate_series(2, 5000) n""",
            """INSERT INTO tickets (id, created_at, shop, order_id, sku_id, kind, status,
                    description_secret, reply_secret)
                SELECT 't' || n, now() - n * interval '1 second', shop, 'o' || n, sku_id,
                    kind, status, description_secret, reply_secret
                FROM tickets CROSS JOIN generate_series(2, 5000) n""",
            """INSERT INTO audit_logs (id, created_at, shop, actor, action, resource, request_id)
                SELECT gen_random_uuid()::text, created_at, shop, account_id, 'createOrder', id,
                    client_request_id FROM orders WHERE id LIKE 'o%'""",
        ):
            await db.execute(text(statement))


async def measure(api: Api, path: str, page: int = 1) -> None:
    """每项预热两轮，取后七次毫秒中位数；每轮检查状态和页长，计时不含测试侧校验。"""
    durations = []
    for _ in range(9):
        start = perf_counter()
        response = await api.client.get(
            path,
            params={} if path.endswith("summary") else {"page": page, "size": 20},
            headers={**api.headers, "X-Request-Id": str(uuid4())},
        )
        durations.append((perf_counter() - start) * 1000)
        response.raise_for_status()
        data = response.json()["data"]
        if path.endswith("summary"):
            assert data["orderCount"] == data["openTickets"] == 5000
            assert data["activeProducts"] == 1000
        else:
            assert len(data["list"]) == 20 and data["page"] == page
    print(f"{path} page={page} median={median(durations[2:]):.1f}ms", flush=True)


async def main() -> None:
    """仅初始化一次本机测试库；样例创建和首次认证不进入基准计时。"""
    config = await new_sandbox()
    app = create_app(config, background=False)
    async with app.router.lifespan_context(app):
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://127.0.0.1:8110/api/v2"
        ) as client:
            api = Api(client, config)
            await populate(api, app.state.runtime)
            admin = await api.admin()
            await measure(api, "/products")
            await measure(api, "/products", 20)
            await measure(admin, "/admin/products")
            await measure(admin, "/admin/orders")
            await measure(admin, "/admin/orders", 125)
            await measure(admin, "/admin/tickets")
            await measure(admin, "/admin/audit-logs")
            await measure(admin, "/admin/summary")


if __name__ == "__main__":
    asyncio.run(main())
