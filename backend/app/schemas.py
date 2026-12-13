from typing import Annotated

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints

SQLITE_MAX_INTEGER = 2**63 - 1
RecordId = Annotated[int, Field(gt=0, le=SQLITE_MAX_INTEGER)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class UserInput(BaseModel):
    name: Name
    email: EmailStr


class UserResponse(UserInput):
    model_config = ConfigDict(from_attributes=True)

    id: int


class ProductInput(BaseModel):
    name: Name
    price_cents: Annotated[int, Field(ge=0, le=1_000_000_000)]


class ProductResponse(ProductInput):
    model_config = ConfigDict(from_attributes=True)

    id: int


class OrderInput(BaseModel):
    user_id: RecordId
    product_id: RecordId
    quantity: Annotated[int, Field(gt=0, le=1_000_000)] = 1


class OrderResponse(OrderInput):
    model_config = ConfigDict(from_attributes=True)

    id: int
    unit_price_cents: int
    total_cents: int
