from fastapi import APIRouter
from fastapi.responses import Response
from app.schemas.deal import DealInput
from app.services.calculator import calculate_deal
from app.services.exporter import to_excel, to_pdf

router = APIRouter()


@router.post("/excel")
def export_excel(inp: DealInput):
    from app.schemas.deal import DealResult
    metrics, rows = calculate_deal(inp)
    result = DealResult(input=inp, metrics=metrics, cashflow_table=rows)
    data = to_excel(result)
    filename = f"{inp.name.replace(' ', '_')}_analysis.xlsx"
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/pdf")
def export_pdf(inp: DealInput):
    from app.schemas.deal import DealResult
    metrics, rows = calculate_deal(inp)
    result = DealResult(input=inp, metrics=metrics, cashflow_table=rows)
    data = to_pdf(result)
    filename = f"{inp.name.replace(' ', '_')}_analysis.pdf"
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
