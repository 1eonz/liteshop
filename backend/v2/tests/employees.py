"""测试在当前店铺按真实 API 创建临时岗位，口令只存于本轮进程。"""

from uuid import uuid4

from tests.client import Api


async def login_member(api: Api, username: str, password: str) -> Api:
    """以当前店号登录，返回独立员工实例。"""
    result = await api.post("/admin/sessions", {"username": username, "password": password})
    return api.with_headers(Authorization="Bearer " + result["accessToken"])


async def employee(api: Api, owner: Api, position: str) -> Api:
    """使用不复用的账号与随机口令，让测试通过分权接口而非篡改数据库取得岗位。"""
    username = "member-" + uuid4().hex
    password = uuid4().hex
    await owner.post(
        "/admin/staff", {"username": username, "password": password, "position": position}
    )
    return await login_member(api, username, password)
