from collections.abc import Sequence
from contextlib import asynccontextmanager
from typing import Annotated, TypeVar

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Path, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from store.v1.questions_connect import StoreQuestionsASGIApplication

from .database import Base, engine, get_session
from .models import Order, Product, User
from .questions import QuestionService
from .schemas import (
    SQLITE_MAX_INTEGER,
    OrderInput,
    OrderResponse,
    ProductInput,
    ProductResponse,
    UserInput,
    UserResponse,
)

Database = Annotated[Session, Depends(get_session)]
RecordId = Annotated[int, Path(gt=0, le=SQLITE_MAX_INTEGER)]
Offset = Annotated[int, Query(ge=0, le=SQLITE_MAX_INTEGER)]
Limit = Annotated[int, Query(ge=1, le=100)]
Model = TypeVar("Model", User, Product, Order)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(engine)
    try:
        yield
    finally:
        engine.dispose()


app = FastAPI(title="MCP Demo API", lifespan=lifespan)
api = APIRouter(prefix="/api")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


def get_record(db: Session, model: type[Model], record_id: int) -> Model:
    record = db.get(model, record_id)
    if record is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"{model.__name__} not found")
    return record


def list_records(db: Session, model: type[Model], offset: int, limit: int) -> Sequence[Model]:
    query = select(model).order_by(model.id).offset(offset).limit(limit)
    return db.scalars(query).all()


def commit(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        code = getattr(error.orig, "sqlite_errorname", None)
        if code == "SQLITE_CONSTRAINT_UNIQUE":
            raise HTTPException(status.HTTP_409_CONFLICT, "Email already exists") from error
        if code == "SQLITE_CONSTRAINT_FOREIGNKEY":
            raise HTTPException(status.HTTP_409_CONFLICT, "Order references constrain this change") from error
        raise


@api.get("/users", response_model=list[UserResponse], tags=["users"])
def list_users(db: Database, offset: Offset = 0, limit: Limit = 50):
    return list_records(db, User, offset, limit)


@api.post("/users", response_model=UserResponse, status_code=status.HTTP_201_CREATED, tags=["users"])
def create_user(payload: UserInput, db: Database):
    user = User(name=payload.name, email=payload.email)
    db.add(user)
    commit(db)
    return user


@api.get("/users/count", tags=["users"])
def count_users(db: Database) -> dict[str, int]:
    return {"count": db.execute(select(func.count(User.id))).scalar_one()}


@api.get("/users/{user_id}", response_model=UserResponse, tags=["users"])
def get_user(user_id: RecordId, db: Database):
    return get_record(db, User, user_id)


@api.put("/users/{user_id}", response_model=UserResponse, tags=["users"])
def update_user(user_id: RecordId, payload: UserInput, db: Database):
    user = get_record(db, User, user_id)
    user.name = payload.name
    user.email = payload.email
    commit(db)
    return user


@api.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT, tags=["users"])
def delete_user(user_id: RecordId, db: Database):
    db.delete(get_record(db, User, user_id))
    commit(db)


@api.get("/products", response_model=list[ProductResponse], tags=["products"])
def list_products(db: Database, offset: Offset = 0, limit: Limit = 50):
    return list_records(db, Product, offset, limit)


@api.post("/products", response_model=ProductResponse, status_code=status.HTTP_201_CREATED, tags=["products"])
def create_product(payload: ProductInput, db: Database):
    product = Product(name=payload.name, price_cents=payload.price_cents)
    db.add(product)
    commit(db)
    return product


@api.get("/products/{product_id}", response_model=ProductResponse, tags=["products"])
def get_product(product_id: RecordId, db: Database):
    return get_record(db, Product, product_id)


@api.put("/products/{product_id}", response_model=ProductResponse, tags=["products"])
def update_product(product_id: RecordId, payload: ProductInput, db: Database):
    product = get_record(db, Product, product_id)
    product.name = payload.name
    product.price_cents = payload.price_cents
    commit(db)
    return product


@api.delete("/products/{product_id}", status_code=status.HTTP_204_NO_CONTENT, tags=["products"])
def delete_product(product_id: RecordId, db: Database):
    db.delete(get_record(db, Product, product_id))
    commit(db)


@api.get("/orders", response_model=list[OrderResponse], tags=["orders"])
def list_orders(db: Database, offset: Offset = 0, limit: Limit = 50):
    return list_records(db, Order, offset, limit)


@api.post("/orders", response_model=OrderResponse, status_code=status.HTTP_201_CREATED, tags=["orders"])
def create_order(payload: OrderInput, db: Database):
    get_record(db, User, payload.user_id)
    product = get_record(db, Product, payload.product_id)
    order = Order(
        user_id=payload.user_id,
        product_id=product.id,
        quantity=payload.quantity,
        unit_price_cents=product.price_cents,
    )
    db.add(order)
    commit(db)
    return order


@api.get("/orders/{order_id}", response_model=OrderResponse, tags=["orders"])
def get_order(order_id: RecordId, db: Database):
    return get_record(db, Order, order_id)


@api.put("/orders/{order_id}", response_model=OrderResponse, tags=["orders"])
def update_order(order_id: RecordId, payload: OrderInput, db: Database):
    order = get_record(db, Order, order_id)
    get_record(db, User, payload.user_id)
    if order.product_id != payload.product_id:
        product = get_record(db, Product, payload.product_id)
        order.product_id = product.id
        order.unit_price_cents = product.price_cents
    order.user_id = payload.user_id
    order.quantity = payload.quantity
    commit(db)
    return order


@api.delete("/orders/{order_id}", status_code=status.HTTP_204_NO_CONTENT, tags=["orders"])
def delete_order(order_id: RecordId, db: Database):
    db.delete(get_record(db, Order, order_id))
    commit(db)


app.include_router(api)
app.mount("/rpc", StoreQuestionsASGIApplication(QuestionService(), read_max_bytes=16_384, timeout=70))
