"""隔离门店采购实收、分仓及采购退货。核对云端以外的真实数据库和统一回执。"""

import asyncio
from datetime import timedelta
from uuid import uuid4

from qihe.services.catalog import cutoff
from tests.client import Api, Json
from tests.employees import employee

SUPPLY = "/admin/supply"
PURCHASES = "/admin/purchases"
MOVES = "/admin/stock-moves"


async def draft_purchase(owner: Api, sku: str, quantity: int = 8) -> Json:
    """按指定 SKU 采购，保留每件 800 分的进价供利润测试核对。"""
    file = await owner.request(
        "PUT", SUPPLY, {"kind": "SUPPLIER", "name": "本机供应商", "phone": "模拟号码"}
    )
    return await owner.post(
        PURCHASES,
        {
            "supplierId": file["suppliers"][0]["id"],
            "skuId": sku,
            "quantity": quantity,
            "unitCents": 800,
        },
    )


async def receive(owner: Api, draft: Json) -> Json:
    """批次恰好超出临期线一天，同时发两次同请求，采购和流水应只生效一次。"""
    path = PURCHASES + "/" + draft["id"]
    body = {
        "action": "RECEIVE",
        "lotNo": "LOCAL52",
        "expiresOn": (cutoff() + timedelta(days=1)).isoformat(),
        "revision": 1,
    }
    key = str(uuid4())
    a, b = await asyncio.gather(*(owner.request("PUT", path, body, rid=key) for _ in range(2)))
    assert a == b and a["revision"] == 2 and a["status"] == "RECEIVED"
    return a


async def test_supply_permissions_and_reversals(api: Api) -> None:
    """仓配岗可签收但无进价和联系资料。跨店与越权退回须拒绝且不改变原单。"""
    owner = await api.admin()
    warehouse = await employee(api, owner, "WAREHOUSE")
    other = await api.admin("songyu")
    sku = await api.sku()
    draft = await draft_purchase(owner, sku)
    path = PURCHASES + "/" + draft["id"]
    assert (await warehouse.get(SUPPLY))["suppliers"] == []
    await warehouse.request("PUT", SUPPLY, {"kind": "WAREHOUSE", "name": "越权"}, status=403)
    await other.request(
        "PUT", path, {"action": "CANCEL", "revision": 1, "reason": "其他门店"}, status=404
    )
    await owner.request(
        "PUT",
        path,
        {"action": "RECEIVE", "revision": 1, "lotNo": "LOCAL", "expiresOn": cutoff().isoformat()},
        status=409,
    )
    received = await receive(warehouse, draft)
    assert (
        received["unitCents"] == 0 and not received["supplierId"] and not received["supplierName"]
    )
    body = {"action": "RETURN", "revision": 2, "quantity": 3, "reason": "供应商处理"}
    await warehouse.request("PUT", path, body, status=403)
    returned = await owner.request("PUT", path, body)
    assert returned["returned"] == 3 and returned["unitCents"] == 800
    await owner.request("PUT", path, body, status=409)
    await owner.request("PUT", path, {**body, "revision": 3, "quantity": 6}, status=409)
    final = await owner.request("PUT", path, {**body, "revision": 3, "quantity": 5})
    assert final["status"] == "RETURNED" and final["returned"] == 8
    assert (await owner.get(PURCHASES))["list"] == [final]
    log = await warehouse.get(MOVES, batchId=final["batchId"])
    assert log["total"] == 3 and log["balances"][0]["physical"] == 0
    assert not any(item["reason"] for item in log["list"])


async def test_stock_conservation(api: Api) -> None:
    """一次转仓一减一增，订单占用件不可转移。盘点版本、关仓和召回同时约束备货仓。"""
    owner, buyer = await api.admin(), await api.buyer()
    sku = await buyer.sku()
    purchase = await receive(owner, await draft_purchase(owner, sku))
    key = purchase["batchId"]
    created = await owner.request("PUT", SUPPLY, {"kind": "WAREHOUSE", "name": "北仓"})
    target = created["warehouses"][1]["id"]
    move = {
        "action": "TRANSFER",
        "quantity": 3,
        "expected": 8,
        "batchId": key,
        "warehouseId": "MAIN",
        "targetId": target,
        "reason": "本机移库",
    }
    rid = str(uuid4())
    results = await asyncio.gather(*(owner.post(MOVES, move, rid=rid) for _ in range(2)))
    assert results[0] == results[1]
    await owner.post(MOVES, move, status=409)
    await owner.request(
        "PUT",
        SUPPLY,
        {"kind": "WAREHOUSE", "name": "北仓", "id": target, "revision": 1, "active": False},
        status=409,
    )
    await buyer.order(sku, 2)
    log = await owner.get(MOVES, batchId=key)
    assert [item["physical"] for item in log["balances"]] == [5, 3]
    assert log["balances"][0]["locked"] == 2
    await owner.post(MOVES, {**move, "expected": 5, "quantity": 4}, status=409)
    count = {
        "action": "COUNT",
        "batchId": key,
        "warehouseId": "MAIN",
        "expected": 5,
        "quantity": 1,
        "reason": "本机实盘",
    }
    await owner.post(MOVES, count, status=409)
    result = await owner.post(MOVES, {**count, "quantity": 4})
    assert (result["before"], result["after"]) == (5, 4)
    await owner.post("/admin/batches/" + key + "/recalls", {"reason": "本机召回"})
    await owner.post(
        MOVES, {**move, "expected": 3, "warehouseId": target, "targetId": "MAIN"}, status=409
    )
    other = await api.admin("songyu")
    await other.get(MOVES, batchId=key, status=404)


async def test_cancel_purchase(api: Api) -> None:
    """取消的采购单不得实收；档案停用和重复请求不能带来额外库存。"""
    owner = await api.admin()
    draft = await draft_purchase(owner, await api.sku())
    path = PURCHASES + "/" + draft["id"]
    cancelled = await owner.request(
        "PUT", path, {"action": "CANCEL", "revision": 1, "reason": "停止供货"}
    )
    assert cancelled["status"] == "CANCELLED" and not cancelled["batchId"]
    await owner.request(
        "PUT",
        path,
        {
            "action": "RECEIVE",
            "revision": 2,
            "lotNo": "LOCAL",
            "expiresOn": (cutoff() + timedelta(days=2)).isoformat(),
        },
        status=409,
    )
    body = {
        "kind": "SUPPLIER",
        "id": draft["supplierId"],
        "revision": 1,
        "name": "原供应商",
        "active": False,
    }
    await owner.request("PUT", SUPPLY, body)
    await owner.request("PUT", SUPPLY, body, status=409)
    params = {"supplierId": body["id"], "skuId": draft["skuId"], "quantity": 5, "unitCents": 800}
    await owner.post(PURCHASES, params, status=409)
    await owner.post(PURCHASES, {**params, "unitCents": 2147483647}, status=422)
