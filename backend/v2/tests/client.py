"""按 v2 OpenAPI 校验真实 HTTP 编解码，辅助构造独立买家和正常交易。"""

import re
from dataclasses import dataclass, field, replace
from functools import lru_cache
from typing import Any, cast
from uuid import uuid4

import httpx
import yaml
from jsonschema import Draft202012Validator, FormatChecker

from qihe.core.config import ROOT, Settings

type Json = dict[str, Any]

# 仅使用虚构的快递资料，测试失败日志不打印请求正文、令牌或后台口令。
ADDRESS = {
    "name": "测试买家",
    "phone": "13000000000",
    "province": "浙江省",
    "city": "杭州市",
    "district": "西湖区",
    "detail": "演示路一号",
}
SPEC: Json = yaml.safe_load(
    (ROOT.parents[1] / "docs/api-contracts/v2/openapi.yaml").read_text(encoding="utf-8")
)


@lru_cache
def validator(method: str, path: str, success: bool) -> Draft202012Validator:
    """根据真实请求方法和路径查找契约，所有嵌套引用共用原始组件定义。"""
    for pattern, operations in SPEC["paths"].items():
        if method in operations and re.fullmatch(re.sub(r"{[^}]+}", r"[^/]+", pattern), path):
            if success:
                schema = operations[method]["responses"]["200"]["content"]["application/json"][
                    "schema"
                ]
            else:
                schema = {"$ref": "#/components/schemas/ApiError"}
            return Draft202012Validator(
                {**schema, "components": SPEC["components"]}, format_checker=FormatChecker()
            )
    raise AssertionError("请求未在 v2 契约注册")


@dataclass(frozen=True)
class Api:
    """请求对象通过不可变替换隔离身份、店铺和临时声明。"""

    client: httpx.AsyncClient
    config: Settings
    headers: dict[str, str] = field(default_factory=dict, repr=False)

    def with_headers(self, **changes: str) -> "Api":
        """仅继承当前测试必要的请求头。"""
        return replace(self, headers={**self.headers, **changes})

    async def request(
        self,
        method: str,
        path: str,
        body: Json | None = None,
        *,
        status: int = 200,
        rid: str | None = None,
        **query: object,
    ) -> Json:
        """检查 HTTP 状态、请求标识、缓存及契约全部字段；不在失败断言中打印完整响应。"""
        headers = {**self.headers, "X-Request-Id": rid or str(uuid4())}
        response = await self.client.request(
            method, path, json=body, headers=headers, params={k: str(v) for k, v in query.items()}
        )
        assert response.headers["Cache-Control"] == "private, no-store"
        payload = response.json()
        if response.status_code != status:
            raise AssertionError(
                f"{method} {path}: {response.status_code} {payload.get('message')}, expected {status}"
            )
        assert response.headers["X-Request-Id"] == payload["requestId"]
        if status == 200:
            assert headers["X-Request-Id"] == payload["requestId"]
        check = validator(method.lower(), path, status == 200)
        for problem in check.iter_errors(payload):
            raise AssertionError(
                f"{method} {path} 契约不符，字段 {list(problem.path)}，规则 {problem.validator}"
            )
        return cast(Json, payload["data"] if status == 200 else payload)

    async def get(self, path: str, *, status: int = 200, **query: Any) -> Json:
        """读取接口保留原查询字段名。"""
        return await self.request("GET", path, status=status, **query)

    async def post(
        self, path: str, body: Json | None = None, *, status: int = 200, rid: str | None = None
    ) -> Json:
        """同一意图重放时由测试显式传原 UUID。"""
        return await self.request("POST", path, body, status=status, rid=rid)

    async def buyer(self, code: str = "", *, rid: str | None = None, mode: str = "LOCAL") -> "Api":
        """使用随机演示身份登录，不把设备标识或令牌写入磁盘。"""
        session = await self.post("/sessions", {"mode": mode, "code": code or uuid4().hex}, rid=rid)
        assert session["role"] == "BUYER"
        return self.with_headers(Authorization="Bearer " + session["accessToken"])

    async def admin(self, shop: str = "qihe") -> "Api":
        """读取本轮同店口令，不把口令拼入命令或测试输出。"""
        api = self.with_headers(**{"X-Shop-Code": shop})
        session = await api.post(
            "/admin/sessions",
            {
                "username": "operator",
                "password": self.config.values[f"{shop.upper()}_ADMIN_PASSWORD"],
            },
        )
        assert session["role"] == "ADMIN"
        return api.with_headers(Authorization="Bearer " + session["accessToken"])

    async def adult(self) -> "Api":
        """显式声明成年，后续只在本对象内持有凭证。"""
        confirmation = await self.post("/age-confirmations", {"confirmed": True})
        return self.with_headers(**{"X-Age-Pass": confirmation["agePass"]})

    async def sku(self, department: str = "DAILY", index: int = 0) -> str:
        """公开接口选择实际商品和规格，避免把初始编号写死在测试。"""
        products = await self.get("/products", department=department)
        detail = await self.get("/products/" + products["list"][index]["id"])
        return str(detail["skus"][0]["id"])

    async def draft(self, items: list[Json], *, from_cart: bool = False) -> Json:
        """以试算结果准备订单，测试再按需篡改金额或确认条件验证拒绝路径。"""
        quote = await self.post("/quotes", {"items": items, "province": ADDRESS["province"]})
        return {
            "items": items,
            "address": ADDRESS,
            "totalCents": quote["totalCents"],
            "quoteToken": quote["quoteToken"],
            "privateConsent": quote["requiresPrivateConsent"],
            "otcConsent": quote["requiresOtcConsent"],
            "fromCart": from_cart,
        }

    async def order(self, sku: str, quantity: int = 1) -> Json:
        """创建一笔待支付订单，后续操作显式选择渠道。"""
        return await self.post("/orders", await self.draft([{"skuId": sku, "quantity": quantity}]))

    async def pay(self, order_id: str, outcome: str = "SUCCESS") -> Json:
        """显式模拟指定结果，不能把调用支付接口当成支付成功。"""
        payment = await self.post(f"/orders/{order_id}/payments")
        assert payment["wechat"] is None and payment["mode"] == "LOCAL"
        return await self.post(
            "/local/payments/" + payment["paymentId"] + "/results", {"outcome": outcome}
        )
