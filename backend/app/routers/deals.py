from fastapi import APIRouter, HTTPException

from app.schemas.deal import DealInput, DealResult
from app.services.calculator import calculate_deal

router = APIRouter()


@router.post("/analyse", response_model=DealResult)
def analyse_deal(inp: DealInput):
    try:
        return calculate_deal(inp)
    except (ValueError, TypeError) as e:
        raise HTTPException(status_code=422, detail=str(e))
