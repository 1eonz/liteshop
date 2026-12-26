"""购物车、地址管理、试算和订单创建的 HTTP 入口。"""

from fastapi import APIRouter

from qihe.api.dependencies import Buyer, Identifier
from qihe.schemas.checkout import (
    AddressListResponse,
    AddressResponse,
    AddressUpdate,
    CartItemUpdate,
    CartResponse,
    OrderCreate,
    QuoteCreate,
    QuoteResponse,
)
from qihe.schemas.common import ResultResponse, Success
from qihe.schemas.orders import OrderResponse
from qihe.services import addresses, cart, orders, pricing

router = APIRouter()


@router.get("/cart", operation_id="getCart")
async def get_cart(work: Buyer) -> Success[CartResponse]:
    """重新核对本人所有购物车行。"""
    return work.success(await cart.read(work))


@router.put("/cart/items/{skuId}", operation_id="setCartItem")
async def change_cart(
    work: Buyer, skuId: Identifier, body: CartItemUpdate
) -> Success[CartResponse]:
    """按意图累加或替换规格数量。"""
    return work.success(await cart.set_item(work, skuId, body))


@router.delete("/cart/items/{skuId}", operation_id="deleteCartItem")
async def delete_cart(work: Buyer, skuId: Identifier) -> Success[CartResponse]:
    """受限行也可从本人购物车移除。"""
    return work.success(await cart.remove(work, skuId))


@router.get("/addresses", operation_id="listAddresses")
async def list_addresses(work: Buyer) -> Success[AddressListResponse]:
    """查询主动保存的地址簿。"""
    return work.success(await addresses.list_addresses(work))


@router.post("/addresses", operation_id="createAddress")
async def create_address(work: Buyer, body: AddressUpdate) -> Success[AddressResponse]:
    """新增收货地址。"""
    return work.success(await addresses.save(work, body))


@router.put("/addresses/{addressId}", operation_id="updateAddress")
async def update_address(
    work: Buyer, addressId: Identifier, body: AddressUpdate
) -> Success[AddressResponse]:
    """修改本人收货地址。"""
    return work.success(await addresses.save(work, body, addressId))


@router.delete("/addresses/{addressId}", operation_id="deleteAddress")
async def delete_address(work: Buyer, addressId: Identifier) -> Success[ResultResponse]:
    """删除地址簿条目，不追溯改写历史订单。"""
    return work.success(await addresses.remove(work, addressId))


@router.post("/quotes", operation_id="createQuote")
async def create_quote(work: Buyer, body: QuoteCreate) -> Success[QuoteResponse]:
    """按服务端价格和配送条件试算。"""
    return work.success(await pricing.quote(work, body))


@router.post("/orders", operation_id="createOrder")
async def create_order(work: Buyer, body: OrderCreate) -> Success[OrderResponse]:
    """核对原报价并锁定库存。"""
    return work.success(await orders.create(work, body))
