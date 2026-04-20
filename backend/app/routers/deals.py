from fastapi import APIRouter, HTTPException
from app.schemas.deal import DealInput, DealResult
from app.services.calculator import calculate_deal

router = APIRouter()


@router.post("/analyse", response_model=DealResult)
def analyse_deal(inp: DealInput):
    try:
        metrics, cashflow_table = calculate_deal(inp)
    except Exception as e:
        raise HTTPException(status_code=422, detail=str(e))
    return DealResult(input=inp, metrics=metrics, cashflow_table=cashflow_table)
