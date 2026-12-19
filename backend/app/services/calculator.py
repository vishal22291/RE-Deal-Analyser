"""Runs the underwriting engine in app.uw for a deal sent by the web app."""
from app.schemas.deal import DealInput, DealResult
from app.uw.engine import run
from app.uw.inputs import Deal, load


def to_deal(inp: DealInput) -> Deal:
    return load({}, inp.model_dump())


def calculate_deal(inp: DealInput) -> DealResult:
    d = to_deal(inp)
    runs = [run(d, k).s for k in range(4)]
    return DealResult(metrics=runs[0], scenarios=runs, flags=d.flags)
