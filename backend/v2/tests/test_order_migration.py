"""在额外的独立 schema 模拟从 0003 升级，核实原交易标识不会按当前配置回填。"""

import asyncio
from dataclasses import replace
from uuid import uuid4

from alembic import command
from alembic.config import Config
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncConnection
from sqlalchemy.schema import CreateSchema

from qihe.core.config import ROOT, Settings
from qihe.core.database import database
from qihe.core.security import Security
from qihe.models.orders import Order


async def _insert_legacy_refund(db: AsyncConnection) -> None:
    """按 0003 列表写入旧整退和同单曾被驳回的申请，区分已核实金额与申请金额。"""
    await db.execute(
        text("""
        INSERT INTO products (id, created_at, shop, department, position, title, subtitle, image_key,
           description, warning, approval_no, manufacturer, instructions, return_policy, max_per_order, published, revision)
        VALUES ('item', now(), 'qihe', 'DAILY', 1, '历史商品', '', '', '', '', '', '', '', '', 1, false, 1)
        """)
    )
    await db.execute(
        text("""INSERT INTO skus (id, created_at, product_id, position, label, price_cents)
             VALUES ('sku', now(), 'item', 1, '单件', 1200)""")
    )
    await db.execute(
        text("""INSERT INTO payments (id, created_at, order_id, status, prepay_secret, delayed, submitted)
             VALUES ('payment', now(), 'returned', 'REFUNDED', '', false, true)""")
    )
    await db.execute(
        text("""
        INSERT INTO tickets (id, created_at, shop, order_id, sku_id, kind, status, description_secret, reply_secret)
        VALUES ('rejected', now(), 'qihe', 'returned', 'sku', 'REFUND', 'REJECTED', '', ''),
               ('settled', now(), 'qihe', 'returned', 'sku', 'REFUND', 'RESOLVED', '', '')
        """)
    )
    await db.execute(
        text("""INSERT INTO refunds (id, created_at, payment_id, ticket_id, amount_cents, submitted, verified)
             VALUES ('refund', now(), 'payment', 'settled', 1800, true, true)""")
    )


async def test_identity_columns_are_forward_only_and_nullable(settings: Settings) -> None:
    """升级前插入历史订单，再连续升级两次，保留原金额、状态和占用依据，不推测渠道标识。"""
    assert settings.mode == "LOCAL" and settings.test_schema
    prior = replace(settings, test_schema=f"test_{uuid4().hex}")
    migration = Config(str(ROOT / "alembic.ini"))
    migration.attributes["settings"] = prior
    engine = database(prior)
    try:
        async with engine.begin() as connection:
            await connection.execute(CreateSchema(prior.test_schema))
        await asyncio.to_thread(command.upgrade, migration, "qihe_0003")

        # 按旧表结构准备已消费的报价和仍在支付中的历史记录，不让当前 ORM 自动带入新列。
        async with engine.begin() as db:
            # 老版本固定列夹具不依赖当前 ORM，确保未知账号升级后没有意外提权。
            await db.execute(
                text("""
                INSERT INTO stores (code,name,demonstration,private_allowed,otc_allowed,licensed_until,
                  private_enabled,otc_enabled,pharmacist_on_duty,revision,qualification,customer_phone,pharmacy_notice)
                VALUES ('qihe','历史演示门店',true,false,false,now(),false,false,false,1,'','','')
            """)
            )
            await db.execute(
                text("""
                INSERT INTO accounts (id, created_at, shop, role, subject, openid_secret, password_hash, active)
                VALUES ('original',now(),'qihe','ADMIN','operator','','',true),
                       ('unknown',now(),'qihe','ADMIN','other','','',true)
            """)
            )
            await db.execute(
                text("""
                INSERT INTO accounts (id, created_at, shop, role, subject, openid_secret, password_hash, active)
                VALUES ('buyer', now(), 'qihe', 'BUYER', 'migration-test', '', '', true)
            """)
            )
            await db.execute(
                text("""
                INSERT INTO quotes (id, created_at, account_id, fingerprint, expires_at, used)
                VALUES ('quote', now(), 'buyer', 'migration-test', now(), true),
                       ('old-quote', now(), 'buyer', 'refund-test', now(), true)
            """)
            )
            await db.execute(
                text("""
                INSERT INTO orders (id, created_at, shop, account_id, number, quote_id, client_request_id,
                     status, payment_status, mode, subtotal_cents, freight_cents, total_cents, item_count,
                     expires_at, groups, address_secret, private_consent, otc_consent, shipments, shipping_sync)
                VALUES ('legacy', now(), 'qihe', 'buyer', 'old', 'quote', 'migration-test', 'PENDING_PAYMENT',
                     'PENDING', 'WECHAT', 1200, 600, 1800, 1, now(), '[]', :encrypted, false, false, '[]', 'NOT_REQUIRED'),
                    ('returned', now(), 'qihe', 'buyer', 'older', 'old-quote', 'refund-test', 'COMPLETED',
                     'REFUNDED', 'WECHAT', 1200, 600, 1800, 1, now(), '[]', :encrypted, false, false, '[]', 'NOT_REQUIRED')
            """),
                {"encrypted": Security(prior).seal("本机旧单快照")},
            )
            await _insert_legacy_refund(db)
        for _ in range(2):
            await asyncio.to_thread(command.upgrade, migration, "head")
        await asyncio.to_thread(command.check, migration)
        async with engine.connect() as db:
            # 两笔工单各申请了含运费的全额，只有渠道核实过的一笔能累计。旧整退仍以零件数作标记。
            assert (
                await db.scalar(select(Order.refunded_cents).where(Order.id == "returned")) == 1800
            )
            assert (
                await db.execute(
                    text("""SELECT id, refund_cents, refund_verified, return_quantity
                         FROM tickets WHERE order_id='returned' ORDER BY id""")
                )
            ).all() == [("rejected", 1800, False, 0), ("settled", 1800, True, 0)]
            # 历史店铺没有装修记录，两次向前升级后也必须继续使用固定首页。
            assert await db.scalar(text("SELECT count(*) FROM store_pages")) == 0
            assert (
                await db.execute(
                    text(
                        "SELECT subject,position FROM accounts WHERE role='ADMIN' ORDER BY subject"
                    )
                )
            ).all() == [("operator", "OWNER"), ("other", None)]
            row = (
                await db.execute(
                    select(
                        Order.wechat_app_id,
                        Order.wechat_merchant_id,
                        Order.mode,
                        Order.status,
                        Order.payment_status,
                        Order.total_cents,
                        Order.refunded_cents,
                        Order.quote_id,
                        Order.item_count,
                    ).where(Order.id == "legacy")
                )
            ).one()
            assert tuple(row) == (
                None,
                None,
                "WECHAT",
                "PENDING_PAYMENT",
                "PENDING",
                1800,
                0,  # 无历史核销流水，新增累计退款应为零。
                "quote",
                1,
            )
    finally:
        await engine.dispose()
