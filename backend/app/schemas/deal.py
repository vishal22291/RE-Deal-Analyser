from typing import Any

from pydantic import BaseModel, Field


class DealInput(BaseModel):
    """A deal as sent by the web app. Values are validated by app.uw.inputs.load."""

    inputs: dict[str, Any]
    tenants: list[dict[str, Any]] = Field(min_length=1, max_length=200)
    opex: list[dict[str, Any]] = Field(min_length=1, max_length=100)
    scenarios: dict[str, list[float]] = Field(default_factory=dict)


class DealResult(BaseModel):
    metrics: dict[str, float | None]
    scenarios: list[dict[str, float | None]]
    flags: list[tuple[str, str, str]]
