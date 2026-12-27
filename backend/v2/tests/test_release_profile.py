"""拟正式微信配置、受控浏览器来源和原有门店保护的离线验证。全程只使用合成凭据与测试命名空间。"""

import json
import secrets
from dataclasses import replace
from pathlib import Path
from uuid import uuid4

import httpx
import pytest
from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.rsa import RSAPrivateKey
from sqlalchemy import text, update

from qihe.core.config import Settings
from qihe.core.deployment import check_profile, release_shops
from qihe.core.incidents import destination
from qihe.main import create_app
from qihe.models.identity import Store
from qihe.services.context import Runtime
from qihe.services.provision import open_shop
from qihe.services.runtime import ready
from tests.test_wechat_protocol import keys
from tools.release import main, parser
from tools.rollout.machine import Machine, initialize, location


def configuration() -> dict[str, str]:
    """用测试内生成的两个独立密钥构造公开参数匹配的临时字典，不读取本机已有账号。"""
    app = "wx" + secrets.token_hex(8)
    merchant = str(secrets.randbelow(10**9) + 10**9)
    origin = "https://api.example.org"
    return {
        **keys().settings.values,
        "QIHE_PROFILE": "RELEASE",
        "QIHE_MODE": "WECHAT",
        "QIHE_PORT": "18199",
        "QIHE_DB_PASSWORD": secrets.token_urlsafe(36),
        "QIHE_REDIS_PASSWORD": secrets.token_urlsafe(36),
        "QIHE_SIGNING_KEY": secrets.token_urlsafe(36),
        "QIHE_FIELD_KEY": Fernet.generate_key().decode(),
        "QIHE_API_ORIGIN": origin,
        "QIHE_WEB_ORIGINS": "https://admin.example.org,https://shop.example.org",
        "WX_APP_ID": app,
        "WX_APP_SECRET": secrets.token_hex(16),
        "WX_MERCHANT_ID": merchant,
        "WX_PUBLIC_KEY_ID": "PUB_KEY_ID_" + merchant,
        "WX_NOTIFY_URL": origin + "/api/v2/payments/wechat/callback",
        "STOREFRONT_API_ORIGIN": origin,
        "STOREFRONT_APP_ID": app,
        "STOREFRONT_MERCHANT_ID": merchant,
        "STOREFRONT_SHOP_CODE": "east",
        "STOREFRONT_SHOPS": '[{"code":"east","name":"东店"},{"code":"west","name":"西店"}]',
    }


def test_preflight_rejects_configuration_drift(tmp_path: Path) -> None:
    """模拟部署文件与角色错配、缺字段和重复覆盖。校验阶段无任何渠道调用或数据库连接。"""
    values = configuration()
    folder = location(tmp_path, "validate", True)
    folder.mkdir()
    path = folder / ".env"
    content = "# 模拟正式字段，不初始化微信网络连接。\n" + "".join(
        f"{key}={json.dumps(value, ensure_ascii=False)}\n" for key, value in values.items()
    )
    path.write_text(content, encoding="utf-8")
    main(
        parser().parse_args(
            ["--base", str(tmp_path), "--instance", "validate", "--release", "preflight"]
        )
    )
    config = Settings.from_file(path, "RELEASE")
    assert (config.database.host, config.database.database) == ("postgres", "qihe_release")
    assert config.prefix == "qihe:v2:release:" and config.host == "api.example.org"
    assert release_shops(config.values) == {"east", "west"}
    with pytest.raises(RuntimeError):
        Settings.from_file(path, "HOST")
    with pytest.raises(ValueError):
        _ = replace(config, test_schema=f"test_{uuid4().hex}").database
    path.write_text(content + "QIHE_PORT=18155\n", encoding="utf-8")
    with pytest.raises(RuntimeError, match="重复"):
        Settings.from_file(path, "RELEASE")

    # 同一用途不能借用其他服务的口令，商户签名密钥与平台验签密钥也必须分属两方。
    for key, replacement in (
        ("QIHE_FIELD_KEY", "!" * 44),
        ("QIHE_REDIS_PASSWORD", values["QIHE_DB_PASSWORD"]),
    ):
        path.write_text(content.replace(values[key], replacement), encoding="utf-8")
        with pytest.raises(RuntimeError):
            Settings.from_file(path, "RELEASE")
    signer = serialization.load_pem_private_key(values["WX_PRIVATE_KEY"].encode(), password=None)
    assert isinstance(signer, RSAPrivateKey)
    same_public = (
        signer.public_key()
        .public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
        .decode()
    )

    # 各字段独立失败，不让不合法的多项配置同时干扰校验结果。
    for name, invalid in (
        ("QIHE_MODE", "LOCAL"),
        ("QIHE_ADMIN_PASSWORD", uuid4().hex),
        ("QIHE_API_ORIGIN", "http://api.example.org"),
        ("QIHE_WEB_ORIGINS", "*"),
        ("QIHE_WEB_ORIGINS", "https://127.0.0.1"),
        ("QIHE_WEB_ORIGINS", "https://a.example.org/"),
        ("QIHE_WEB_ORIGINS", "https://a.example.org,https://a.example.org"),
        ("QIHE_WEB_ORIGINS", "https://admin.example.org:8080"),
        ("QIHE_WEB_ORIGINS", "https://login@admin.example.org"),
        ("WX_APP_ID", "touristappid"),
        ("WX_PUBLIC_KEY_ID", "PUB_KEY_ID_"),
        ("WX_CERT_SERIAL", "unknown"),
        ("WX_APP_SECRET", ""),
        ("WX_MERCHANT_ID", "owner"),
        ("WX_API_V3_KEY", values["WX_APP_SECRET"]),
        ("WX_PRIVATE_KEY", "invalid"),
        ("WX_PUBLIC_KEY", values["WX_PRIVATE_KEY"]),
        ("WX_PUBLIC_KEY", same_public),
        ("WX_NOTIFY_URL", values["WX_NOTIFY_URL"] + "?next=1"),
        ("WX_NOTIFY_URL", values["WX_NOTIFY_URL"].replace("api.", "other.")),
        ("STOREFRONT_API_ORIGIN", "https://other.example.org"),
        ("STOREFRONT_APP_ID", "wx" + secrets.token_hex(8)),
        ("STOREFRONT_MERCHANT_ID", "1"),
        ("STOREFRONT_SHOP_CODE", "missing"),
        ("STOREFRONT_SHOP_CODE", ""),
        ("STOREFRONT_SHOPS", "{}"),
        ("STOREFRONT_SHOPS", "[null]"),
        ("STOREFRONT_SHOPS", '[{"code":"east","name":" "}]'),
        ("STOREFRONT_SHOPS", '[{"code":"east","name":"东"},{"code":"east","name":"西"}]'),
        ("QIHE_APPROVED_ARTWORK", '{"other":{"DAILY":["sample-towel"]}}'),
    ):
        with pytest.raises(RuntimeError):
            check_profile("RELEASE", {**values, name: invalid})
    del values["STOREFRONT_SHOPS"]
    check_profile("RELEASE", values)
    assert release_shops(values) == {"east"}


def test_exclusive_local_profiles(tmp_path: Path) -> None:
    """独立实例重复初始化不能覆盖密钥。开发与演练均不得切换到正式通道或真实错误接收器。"""
    folder = location(tmp_path, "safe", False)
    initialize(folder, 18141)
    local = Machine.load(folder, False)
    with pytest.raises(FileExistsError):
        initialize(folder, 18142)
    assert (
        local.config.database.database == "qihe_drill" and local.config.prefix == "qihe:v2:drill:"
    )
    assert Machine.load(folder, False).port == 18141
    with pytest.raises(ValueError):
        initialize(location(tmp_path, "real", True), 18141)
    with pytest.raises(ValueError):
        location(tmp_path, "../outside", False)
    for key in ("WX_APP_ID", "STOREFRONT_SHOP_CODE", "QIHE_API_ORIGIN"):
        with pytest.raises(RuntimeError):
            check_profile("DRILL", {**local.config.values, key: "unavailable"})
    dsn = f"https://{uuid4().hex}@monitor.example.org/123"
    assert destination("RELEASE", dsn)
    for invalid in (dsn, "https://other", f"http://{uuid4().hex}@127.0.0.1:99999/123"):
        with pytest.raises(RuntimeError):
            destination("HOST", invalid)


async def test_origin_and_host_use_single_allowlist(runtime: Runtime) -> None:
    """分别核对无 Origin 的原生请求、CORS 预检、实际请求和重复头，来源通过不授予管理员身份。"""
    settings = Settings("WECHAT", configuration(), profile="RELEASE")
    app = create_app(settings, background=False)
    # 复用仅连接隔离库的运行时，专测入口前的浏览器规则，不启动任何微信通道。
    app.state.runtime = runtime
    assert "/local/payments/{paymentId}/results" not in app.openapi()["paths"]
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="https://api.example.org"
    ) as client:
        origin = "https://admin.example.org"
        headers = {"Origin": origin, "Access-Control-Request-Method": "POST"}
        ok = await client.options("/api/v2/admin/sessions", headers=headers)
        assert ok.status_code == 200 and ok.headers["access-control-allow-origin"] == origin
        assert (await client.get("/ready")).status_code == 200
        denied = await client.get("/api/v2/admin/orders", headers={"Origin": origin})
        assert denied.status_code == 401
        assert denied.headers["access-control-allow-origin"] == origin
        assert "x-request-id" in denied.headers["access-control-expose-headers"].lower()
        for host in ("127.0.0.1", "api.example.org:8110", "other.example.org"):
            response = await client.get(
                "/ready", headers={"Host": host, "X-Forwarded-Host": settings.host}
            )
            assert response.status_code == 400
        response = await client.get(
            "/ready", headers=[("Host", settings.host), ("Host", settings.host)]
        )
        assert response.status_code == 400
        for value in ("", "null", "http://127.0.0.1:4181", "https://other.example.org"):
            response = await client.options("/ready", headers={**headers, "Origin": value})
            assert (
                response.status_code == 403
                and "access-control-allow-origin" not in response.headers
            )
        response = await client.get("/ready", headers=[("Origin", origin), ("Origin", origin)])
        assert response.status_code == 403


async def test_existing_stores_and_schema_are_required(runtime: Runtime) -> None:
    """只改变本轮隔离库的测试数据，证明漏列既有店铺、主体偏移及迁移错误都阻止就绪。"""
    values = configuration()
    values["STOREFRONT_SHOP_CODE"] = "qihe"
    del values["STOREFRONT_SHOPS"]
    config = Settings("WECHAT", values, profile="RELEASE")
    with pytest.raises(ValueError):
        await open_shop(config, "foreign", "其他", "operator", secrets.token_urlsafe(30))
    # 保留实际测试连接池，仅替换运行时用于验证的公开参数。
    runtime.config = config
    with pytest.raises(OSError, match="不符"):
        await ready(runtime)
    async with runtime.sessions.begin() as db:
        await db.execute(
            update(Store).values(
                demonstration=False,
                wechat_app_id=values["WX_APP_ID"],
                wechat_merchant_id=values["WX_MERCHANT_ID"],
            )
        )
    with pytest.raises(OSError, match="遗漏"):
        await ready(runtime)
    values["STOREFRONT_SHOPS"] = '[{"code":"qihe","name":"甲"},{"code":"songyu","name":"乙"}]'
    await ready(runtime)
    async with runtime.sessions.begin() as db:
        await db.execute(text("UPDATE alembic_version SET version_num='unknown'"))
    with pytest.raises(OSError, match="版本"):
        await ready(runtime)
