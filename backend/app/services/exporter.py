"""Live-formula Excel model for a deal."""
import tempfile
from pathlib import Path

from app.uw.inputs import Deal
from app.uw.workbook import build_unverified


def to_excel(deal: Deal) -> bytes:
    with tempfile.TemporaryDirectory() as t:
        path = Path(t) / "model.xlsx"
        build_unverified(deal, path)
        return path.read_bytes()
