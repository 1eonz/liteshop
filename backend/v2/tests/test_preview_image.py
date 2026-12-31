"""体验版小程序码离线测试。PNG、JPEG 和错误页面均为合成数据，不外发请求。"""

import asyncio
import json
from base64 import b64decode
from datetime import timedelta
from io import BytesIO
from uuid import uuid4

import httpx
import pytest
from PIL import Image
from sqlalchemy import update

from qihe.core.config import Settings
from qihe.core.errors import ApiError
from qihe.models.identity import Store
from qihe.models.previews import StorePreview
from qihe.platform.mini_program import TRIAL_MAX_BYTES, TRIAL_SIDE, MiniProgram
from qihe.repositories.base import now
from qihe.services.previews import _jpeg
from tests.client import Api
from tests.employees import employee
from tests.offline import OfflineChannel, offline_app
from tests.test_previews import ISSUE, REQUEST
from tests.test_store_pages import CREATE, PATH


def picture(side: int = TRIAL_SIDE, kind: str = "JPEG") -> bytes:
    """合成固定尺寸的方形样本，附上描述字段以核验服务端不保留原文件元数据。"""
    with BytesIO() as output:
        tags = Image.Exif()
        tags[270] = "OFFLINE-ONLY"
        Image.new("RGB", (side, side), "white").save(output, kind, exif=tags)
        return output.getvalue()


async def test_trial_protocol() -> None:
    """只允许微信固定主机、原 scene 和体验版入口；上游异常不回显访问令牌或响应。"""
    token, scene = uuid4().hex, uuid4().hex
    replies = [
        httpx.Response(200, content=picture(), headers={"Content-Type": "image/jpeg"}),
        httpx.Response(200, json={"errcode": 40001, "errmsg": token}),
        httpx.Response(
            200, content=b"x" * (TRIAL_MAX_BYTES + 1), headers={"Content-Type": "image/jpeg"}
        ),
        httpx.Response(302, headers={"Location": "https://example.org/"}),
    ]

    def handler(request: httpx.Request) -> httpx.Response:
        """模拟稳定凭据和图片响应。未登记路径直接终止用例，任何情况下都不会真正联网。"""
        assert request.url.host == "api.weixin.qq.com" and request.method == "POST"
        payload = json.loads(request.content)
        if request.url.path == "/cgi-bin/stable_token":
            assert payload["force_refresh"] is False and payload["appid"] == "local"
            return httpx.Response(200, json={"access_token": token})
        assert request.url.path == "/wxa/getwxacodeunlimit"
        assert request.url.params["access_token"] == token
        assert payload == {
            "scene": scene,
            "page": "service/preview/index",
            "env_version": "trial",
            "check_path": False,
            "width": 430,
        }
        if replies:
            return replies.pop(0)
        raise httpx.ReadTimeout(token)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        channel = MiniProgram(client, "local", uuid4().hex, uuid4().hex)
        assert await channel.trial_code(scene) == picture()
        for key in (scene, scene, scene, scene, "invalid"):
            with pytest.raises(ApiError) as error:
                await channel.trial_code(key)
            assert error.value.status == 502 and token not in str(error.value)
        assert not replies


def test_invalid_pixels() -> None:
    """检查非 JPEG、错误尺寸、伪造尾标及截断文件，不能将渠道异常转为可展示图片。"""
    for raw in (picture(kind="PNG") + b"\xff\xd9", picture(1), b"bad\xff\xd9", picture()[:-2]):
        with pytest.raises(ApiError) as error:
            _jpeg(raw)
        assert error.value.status == 502


async def test_local_never_issues_wechat_code(api: Api) -> None:
    """本机保留手工场景码，取图不能自动切换到真实平台。其他岗位或门店同样不能读取。"""
    owner, other = await api.admin(), await api.admin("songyu")
    clerk = await employee(api, owner, "CATALOG")
    await owner.request("PUT", PATH, CREATE)
    grant = await owner.post(ISSUE, REQUEST)
    path = ISSUE + "/" + grant["id"] + "/wechat-code"
    await api.get(path, status=401)
    await owner.get(path, status=403)
    await clerk.get(path, status=403)
    await other.get(path, status=404)


class TrialChannel(OfflineChannel):
    """只在本测试返回合成字节。使用事件制造真实的事务外等待窗口。"""

    async def trial_code(self, scene: str) -> bytes:
        """保留场景码对应的调用时序，确认等待过程中数据库锁已经释放。"""
        assert len(scene) == 32
        self.entered.set()
        await asyncio.wait_for(self.release.wait(), 8)
        return picture()


async def test_authorized_image_and_revocation(settings: Settings) -> None:
    """仅签发者可从当前门店取图。撤销能在取图未返回时完成，已撤销图不能泄露给旧窗口。"""
    channel = TrialChannel()
    async with offline_app(settings, channel) as (api, runtime):
        owner = await api.admin()
        await owner.request("PUT", PATH, CREATE)
        grant = await owner.post(ISSUE, REQUEST)
        path = ISSUE + "/" + grant["id"] + "/wechat-code"
        await owner.get(path, status=403)
        async with runtime.sessions.begin() as db:
            await db.execute(
                update(Store)
                .where(Store.code == "qihe")
                .values(
                    wechat_app_id=runtime.config.values["WX_APP_ID"],
                    wechat_merchant_id=runtime.config.values["WX_MERCHANT_ID"],
                )
            )
        other = await api.admin()
        await other.get(path, status=404)
        assert not channel.entered.is_set()
        result = await owner.get(path)
        assert result["expiresAt"] == grant["expiresAt"]
        with Image.open(BytesIO(b64decode(result["imageData"], validate=True))) as code:
            assert code.format == "JPEG" and code.size == (TRIAL_SIDE, TRIAL_SIDE)
            assert not code.getexif()
        audit = str(await owner.get("/admin/audit-logs"))
        assert "getPreviewWechatCode" in audit
        assert grant["code"] not in audit and result["imageData"] not in audit
        channel.entered.clear()
        channel.release.clear()
        pending = asyncio.create_task(owner.get(path, status=404))
        try:
            await asyncio.wait_for(channel.entered.wait(), 5)
            await owner.request("DELETE", ISSUE + "/" + grant["id"])
        finally:
            channel.release.set()
            await pending
        next_grant = await owner.post(ISSUE, REQUEST)
        async with runtime.sessions.begin() as db:
            await db.execute(
                update(StorePreview)
                .where(StorePreview.id == next_grant["id"])
                .values(expires_at=now() - timedelta(seconds=1))
            )
        channel.entered.clear()
        await owner.get(ISSUE + "/" + next_grant["id"] + "/wechat-code", status=404)
        assert not channel.entered.is_set()
