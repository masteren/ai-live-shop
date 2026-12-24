"""Pydantic のリクエスト・レスポンスの型"""
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


# ---- 商品 ----
class ProductBase(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = ""
    emoji: str = Field(default="🛍️", max_length=8)   # DB の列 String(8) に合わせる。画面側でもエスケープする
    image_url: str = Field(default="", max_length=255)  # 商品画像の URL(空なら絵文字で代用)
    price: int = Field(ge=0)
    original_price: int = Field(default=0, ge=0)
    stock: int = Field(default=0, ge=0)
    tag: str = Field(default="", max_length=30)          # DB の列 String(30) に合わせる
    is_active: bool = True


class ProductCreate(ProductBase):
    pass


class ProductUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    description: Optional[str] = None
    emoji: Optional[str] = Field(default=None, max_length=8)
    image_url: Optional[str] = Field(default=None, max_length=255)
    price: Optional[int] = Field(default=None, ge=0)
    original_price: Optional[int] = Field(default=None, ge=0)
    stock: Optional[int] = Field(default=None, ge=0)
    tag: Optional[str] = Field(default=None, max_length=30)
    is_active: Optional[bool] = None

    @field_validator("*", mode="before")
    @classmethod
    def _no_null(cls, v):
        """変えない項目は送らない決まり。null を明示して送られたときは DB の NOT NULL に当たるので、ここで断る"""
        if v is None:
            raise ValueError("null は指定できません")
        return v


class ProductOut(ProductBase):
    model_config = ConfigDict(from_attributes=True)
    id: int


# ---- カート ----
class CartAdd(BaseModel):
    product_id: int
    quantity: int = Field(default=1, ge=1, le=99)


class CartItemOut(BaseModel):
    id: int
    product: ProductOut
    quantity: int
    model_config = ConfigDict(from_attributes=True)


# ---- 注文(決済は模擬) ----
class CheckoutIn(BaseModel):
    payment_method: str = "credit_card"   # credit_card / convenience_store / paypay


class OrderItemOut(BaseModel):
    product_name: str
    unit_price: int
    quantity: int
    model_config = ConfigDict(from_attributes=True)


class OrderOut(BaseModel):
    id: int
    nickname: str
    total: int
    payment_method: str
    status: str
    created_at: datetime
    items: list[OrderItemOut]
    model_config = ConfigDict(from_attributes=True)


# ---- 集計(管理画面) ----
class StatsOut(BaseModel):
    total_orders: int
    total_revenue: int
    total_comments: int
    total_users: int
    active_products: int
    current_viewers: int
    peak_viewers: int
    bot_enabled: bool
    top_products: list[dict]
