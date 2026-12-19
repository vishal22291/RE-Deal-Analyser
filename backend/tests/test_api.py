"""cd backend && python -m pytest tests"""
import io, json
from pathlib import Path

import openpyxl
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)
DEAL = json.loads((Path(__file__).parent / "deal.json").read_text())


def test_analyse():
    r = client.post("/api/deals/analyse", json=DEAL)
    assert r.status_code == 200 and abs(r.json()["metrics"]["div_avg"] - 0.0782) < 0.0001


def test_excel_is_live_and_prefilled():
    r = client.post("/api/export/excel", json=DEAL)
    assert r.status_code == 200
    formulas, values = (openpyxl.load_workbook(io.BytesIO(r.content), data_only=x) for x in (False, True))
    assert str(formulas["Summary"]["B7"].value).startswith("=") and abs(values["Summary"]["B7"].value - 0.0782) < 0.0001
    assert sum(str(c.value).startswith("=") for ws in formulas for row in ws.iter_rows() for c in row) > 10000


def test_bad_input_is_explained():
    bad = json.loads(json.dumps(DEAL)); bad["tenants"][0]["lease_expiry"] = "someday"
    r = client.post("/api/export/excel", json=bad)
    assert r.status_code == 422 and "lease_expiry" in r.json()["detail"]
