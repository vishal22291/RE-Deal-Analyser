from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from app.schemas.deal import DealInput
from app.services.calculator import to_deal
from app.services.exporter import to_excel

router = APIRouter()


@router.post("/excel")
def export_excel(inp: DealInput):
    try:
        data = to_excel(to_deal(inp))
    except (ValueError, TypeError) as e:
        raise HTTPException(status_code=422, detail=str(e))
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="underwriting.xlsx"'},
    )
