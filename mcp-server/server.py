import os
from typing import Annotated

import httpx
from fastmcp import FastMCP
from fastmcp.exceptions import ToolError
from pydantic import BaseModel, Field

API_BASE_URL = os.getenv("API_BASE_URL", "http://127.0.0.1:8000")
SQLITE_MAX_INTEGER = 2**63 - 1
Limit = Annotated[int, Field(ge=1, le=100, description="Maximum number of records to return")]
Offset = Annotated[int, Field(ge=0, le=SQLITE_MAX_INTEGER, description="Number of records to skip")]
RecordId = Annotated[int, Field(gt=0, le=SQLITE_MAX_INTEGER)]
Quantity = Annotated[int, Field(ge=1, le=1_000_000, description="Number of units to order")]


class UserCount(BaseModel):
    count: int


mcp = FastMCP(
    "MCP Demo Store",
    instructions=(
        "Read users, products, and orders from the demo store and count all users. "
        "Use existing user and product IDs to create an order. Prices are in cents."
    ),
)


async def store_request(method: str, resource: str, **kwargs):
    try:
        async with httpx.AsyncClient(base_url=API_BASE_URL, timeout=10.0) as client:
            response = await client.request(method, f"/api/{resource}", **kwargs)
    except httpx.RequestError as error:
        message = "The store API could not be reached."
        if method == "POST":
            message += " Check existing orders before retrying."
        raise ToolError(message) from error

    if response.is_success:
        return response.json()

    if method == "POST" and response.status_code == 404:
        raise ToolError("The user or product no longer exists. Look up both IDs and try again.")
    if response.status_code == 409:
        raise ToolError("A referenced record changed. Refresh users and products before retrying.")

    message = f"The store API returned HTTP {response.status_code}."
    if method == "POST" and response.status_code >= 500:
        message += " Check existing orders before retrying."
    raise ToolError(message)


@mcp.tool(annotations={"readOnlyHint": True})
async def list_users(limit: Limit = 50, offset: Offset = 0) -> list[dict]:
    """List users with their IDs, names, and email addresses, in ID order."""
    return await store_request("GET", "users", params={"limit": limit, "offset": offset})


@mcp.tool(annotations={"readOnlyHint": True})
async def count_users() -> UserCount:
    """Return the total number of users, including users outside the current list page."""
    return UserCount.model_validate(await store_request("GET", "users/count"))


@mcp.tool(annotations={"readOnlyHint": True})
async def list_products(limit: Limit = 50, offset: Offset = 0) -> list[dict]:
    """List products with their IDs, names, and current prices in cents, in ID order."""
    return await store_request("GET", "products", params={"limit": limit, "offset": offset})


@mcp.tool(annotations={"readOnlyHint": True})
async def list_orders(limit: Limit = 50, offset: Offset = 0) -> list[dict]:
    """List orders with user and product IDs, quantities, and totals in cents, in ID order."""
    return await store_request("GET", "orders", params={"limit": limit, "offset": offset})


@mcp.tool(annotations={"readOnlyHint": False, "destructiveHint": False, "idempotentHint": False})
async def create_order(user_id: RecordId, product_id: RecordId, quantity: Quantity = 1) -> dict:
    """Create an order for an existing user and product. Each call creates a new order."""
    return await store_request(
        "POST", "orders", json={"user_id": user_id, "product_id": product_id, "quantity": quantity}
    )


if __name__ == "__main__":
    mcp.run(transport="http", host="0.0.0.0", port=8001, path="/mcp")
