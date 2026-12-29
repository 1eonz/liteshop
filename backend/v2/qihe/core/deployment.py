"""单机部署的离线配置预检。只校验来源、凭据格式和公开构建参数，不接触外网或签发交易。"""

import json
import re
from typing import Literal

from cryptography.exceptions import UnsupportedAlgorithm
from cryptography.hazmat.primitives.asymmetric.rsa import RSAPrivateKey, RSAPublicKey
from cryptography.hazmat.primitives.serialization import load_pem_private_key, load_pem_public_key

from qihe.core.publication import approved

type Profile = Literal["HOST", "DRILL", "RELEASE"]

# 主机使用和小程序发布包一致的小写 ASCII 域名，拒绝 IP、端口、账号、通配、路径和本机后缀。
_HOST = re.compile(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}")
CALLBACK = "/api/v2/payments/wechat/callback"
# 显式列举已验证的前向路径。镜像切换只允许同一目标，绝不在回退时执行迁移。
SCHEMA_HEAD = "qihe_0014"
UPGRADE_FROM = frozenset(
    (
        "qihe_0004",
        "qihe_0005",
        "qihe_0006",
        "qihe_0007",
        "qihe_0008",
        "qihe_0009",
        "qihe_0010",
        "qihe_0011",
        "qihe_0012",
        "qihe_0013",
        SCHEMA_HEAD,
    )
)


def https_host(origin: str) -> str:
    """只接受规范的 HTTPS 来源，主机直接作为网关转交的 Host，不从客户端转发头推断。"""
    host = origin.removeprefix("https://")
    if (
        host == origin
        or len(host) > 253
        or not _HOST.fullmatch(host)
        or host.endswith((".local", ".localhost", ".test", ".invalid"))
    ):
        raise RuntimeError("请配置单一的 HTTPS 域名来源，不含端口、路径或通配")
    return host


def release_origins(values: dict[str, str]) -> tuple[str, ...]:
    """只允许显式列出的运营台及 H5 来源，至多四项。无 Origin 的原生请求仍需业务鉴权。"""
    origins = tuple(values.get("QIHE_WEB_ORIGINS", "").split(","))
    if not 1 <= len(origins) <= 4 or len(set(origins)) != len(origins):
        raise RuntimeError("请核对获准的浏览器来源")
    for origin in origins:
        https_host(origin)
    return origins


def check_wechat(values: dict[str, str]) -> None:
    """核验直连商户与微信公钥资料。离线检查仅证明格式可用，实际归属和授权待渠道联调。"""
    patterns = {
        "WX_APP_ID": r"wx[0-9a-f]{16}",
        "WX_MERCHANT_ID": r"[0-9]{1,32}",
        "WX_CERT_SERIAL": r"[a-fA-F0-9]{1,64}",
        "WX_PUBLIC_KEY_ID": r"PUB_KEY_ID_[0-9]{1,64}",
        "WX_APP_SECRET": r"[A-Za-z0-9]{32}",
        "WX_API_V3_KEY": r"[A-Za-z0-9]{32}",
    }
    for key, rule in patterns.items():
        if not re.fullmatch(rule, values.get(key, "")):
            raise RuntimeError(f"请核对 {key} 格式")
    if values["WX_API_V3_KEY"] == values["WX_APP_SECRET"]:
        raise RuntimeError("支付与登录密钥必须分开")
    try:
        private = load_pem_private_key(values["WX_PRIVATE_KEY"].encode(), password=None)
        public = load_pem_public_key(values["WX_PUBLIC_KEY"].encode())
        if (
            not isinstance(private, RSAPrivateKey)
            or not isinstance(public, RSAPublicKey)
            or min(private.key_size, public.key_size) < 2048
            or private.public_key() == public
        ):
            raise ValueError
    except (KeyError, TypeError, ValueError, UnsupportedAlgorithm):
        raise RuntimeError("请分别核对商户私钥与微信支付公钥") from None


def release_shops(values: dict[str, str]) -> frozenset[str]:
    """与小程序同样核对默认店、多店去重和展示名称。没有多店清单时仅授予默认店。"""
    default = values.get("STOREFRONT_SHOP_CODE", "")
    if not re.fullmatch("[a-z0-9-]{1,40}", default):
        raise RuntimeError("请指定小程序默认店号")
    if "STOREFRONT_SHOPS" not in values:
        return frozenset([default])
    try:
        shops = json.loads(values["STOREFRONT_SHOPS"])
        if not isinstance(shops, list):
            raise ValueError
        codes: set[str] = set()
        for entry in shops:
            if not isinstance(entry, dict):
                raise ValueError
            code, name = entry.get("code"), entry.get("name")
            if (
                not isinstance(code, str)
                or not re.fullmatch("[a-z0-9-]{1,40}", code)
                or code in codes
                or not isinstance(name, str)
                or not name.strip()
                or re.search(r"[<>\r\n]", name)
            ):
                raise ValueError
            codes.add(code)
        if default not in codes:
            raise ValueError
    except ValueError:
        raise RuntimeError("请核对小程序门店清单和默认店") from None
    return frozenset(codes)


def check_profile(profile: Profile, values: dict[str, str]) -> None:
    """宿主与演练库只能采用本机身份。公开入口单独核对支付通知和小程序构建参数。"""
    if values.get("QIHE_PROFILE", "HOST") != profile:
        raise RuntimeError("配置与所选环境不一致")
    if profile != "RELEASE":
        if (
            values["QIHE_MODE"] == "WECHAT"
            or any(k.startswith(("WX_", "STOREFRONT_")) for k in values)
            or "QIHE_API_ORIGIN" in values
            or "QIHE_WEB_ORIGINS" in values
        ):
            raise RuntimeError("开发与演练环境不能接入真实渠道或远端来源")
        return
    if values["QIHE_MODE"] != "WECHAT" or any(k.endswith("_ADMIN_PASSWORD") for k in values):
        raise RuntimeError("发布配置须使用微信模式且不得包含演示口令")
    origin = values.get("QIHE_API_ORIGIN", "")
    https_host(origin)
    release_origins(values)
    if values.get("WX_NOTIFY_URL") != origin + CALLBACK:
        raise RuntimeError("微信支付通知与服务入口不一致")
    check_wechat(values)
    if (
        values.get("STOREFRONT_API_ORIGIN") != origin
        or values.get("STOREFRONT_APP_ID") != values["WX_APP_ID"]
        or values.get("STOREFRONT_MERCHANT_ID") != values["WX_MERCHANT_ID"]
    ):
        raise RuntimeError("请核对小程序公开构建参数与后端应用、商户及服务入口")
    # 空库可先迁移与开店，未核实实物图仍不得公开商品。
    shops = release_shops(values)
    if not approved(values.get("QIHE_APPROVED_ARTWORK", "")).keys() <= shops:
        raise RuntimeError("请核对核准素材和小程序门店范围")
