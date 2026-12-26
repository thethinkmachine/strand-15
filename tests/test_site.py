"""The website runs the same machine as the source."""
import runpy
from pathlib import Path

ROOT = Path(__file__).parent.parent


def test_site_data_is_up_to_date():
    text = runpy.run_path(str(ROOT / "scripts" / "build_site.py"))["text"]
    assert (ROOT / "site" / "data.js").read_text(encoding="utf-8") == text(), "run python scripts/build_site.py"
