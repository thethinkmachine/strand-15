"""The website runs the same machine as the source."""
import json
import runpy
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).parent.parent


def test_site_data_is_up_to_date():
    build = runpy.run_path(str(ROOT / "scripts" / "build_site.py"))
    for name, text in (("data.js", "text"), ("compiler-data.js", "compiler_text")):
        assert (ROOT / "site" / name).read_text(encoding="utf-8") == build[text](), "run python scripts/build_site.py"


def test_what_the_page_asks_python():
    """compiler-worker.js has a few lines of Python of its own"""
    worker = (ROOT / "site" / "compiler-worker.js").read_text(encoding="utf-8")
    space = {}
    exec(worker.split("const ANSWER = `")[1].split("`;")[0], space)
    answer = lambda kind, text: json.loads(space["answer"](kind, text))
    first = answer("c", "void main() { out(in() + 1); }")
    assert len(first["origins"]) == len(first["assembly"].splitlines())
    assert "out(in() + 1);" in first["source"]
    again = answer("word", first["word"])
    assert again["word"] == first["word"] and again["source"] == first["source"]
    assert answer("assembly", first["assembly"])["word"] == first["word"]
    assert "refused" in answer("assembly", "LDA #1\nOUT")
    assert answer("c", "void main() {\n x; }")["error"] == "line 2: x is not declared"
    assert "error" in answer("assembly", "JUMP") and "error" in answer("word", "^")


@pytest.mark.skipif(not shutil.which("node"), reason="JavaScript tests need Node")
def test_showing_output():
    subprocess.run(["node", "scripts/check_output.cjs"], cwd=ROOT, check=True)


@pytest.mark.skipif(not shutil.which("node"), reason="JavaScript tests need Node")
def test_life_does_what_the_page_says():
    subprocess.run(["node", "scripts/check_life.cjs"], cwd=ROOT, check=True)
