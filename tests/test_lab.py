"""End-to-end program checks, including the compiler's fixed point."""
import runpy
import shutil
import subprocess
from pathlib import Path

import pytest

from cpu.assembler import assemble
from cpu.cli import load
from cpu.emulator import emulate

ROOT = Path(__file__).resolve().parents[1]
LAB = ROOT / "programs/lab"


def run(program, data):
    inputs = map(ord, data) if isinstance(data, str) else data
    state = emulate(program.word(inputs))
    assert state.status == "halted"
    return "".join(chr(int(x, 2)) for x in state.output.split(";") if x)


def execute(name, data):
    return run(load(str(LAB / (name + ".c"))), data)


def test_lab_data():
    generate = runpy.run_path(str(ROOT / "scripts/build_site.py"))["lab_text"]
    assert (ROOT / "site/lab-data.js").read_text(encoding="utf8") == generate()


@pytest.mark.skipif(not shutil.which("node"), reason="JavaScript tests need Node")
def test_browser_examples():
    subprocess.run(["node", "scripts/check_lab.cjs"], cwd=ROOT, check=True)
    subprocess.run(["node", "scripts/check_lab.cjs", "--tapes", "expensive", "bfjit"], cwd=ROOT, check=True)


@pytest.mark.parametrize(("name", "data", "expected"), [
    ("neural", [1, 0, 1, 1], "10 -> 1\n11 -> 0"),
    ("rlmaze", [90, 42], "Solved in 11 steps"),
    ("chess", "f2f3 e7e5 g2g4 d8h4", "Checkmate. Black wins!"),
    ("chess", "e2e5", "Illegal move"),
    ("poly", [1, 65535, 1, 1, 1, 1, 5], "x^2 - 1   at 5 = 24"),
    ("sat", "1 2 1 0 -1 0", "UNSAT"),
    ("sat", "1 1 1 0", "x1=1"),
    ("prove", "a b > a & b >", "PROVED"),
    ("prove", "a b >", "COUNTEREXAMPLE"),
    ("expensive", [255, 1], "255 + 1 = 256"),
    ("discover", [10, 1, 7], "Native result 71"),
    ("bfjit", ",[.,]!echo", "echo"),
    ("tapefs", "Wa old\nWa new\nRa\nDa\nRa\n", "new\nRemoved\nMissing"),
    ("tmdebug", [2, 1, 1, 2, 1, 0, 2, 1, 0, 1, 1, 1, 0, 2, 4], "HALT\nStep 5"),
])
def test_program(name, data, expected):
    assert expected in execute(name, data)


def test_spindle():
    # The first two processes keep their own snapshots after a file is rewritten.
    script = "write a 3.\nspawn a\nwrite a 7.\nspawn a\nrm a\nrun 4\nps\nrun 2\nps\n"
    result = execute("kernel", script)
    assert "[0] 3\n[1] 7" in result
    assert "32 user words free" in result
    assert "64 user words free" in result


def test_interpreter():
    guest = load(str(ROOT / "programs/sort.asm")).word([9, 3, 7, 1])
    assert execute("interpreter", guest).split("Guest")[0].split() == ["1", "3", "7", "9"]


def test_self_host():
    source = (LAB / "loom.loom").read_text()
    seed = (LAB / "loom.asm").read_text()
    bootstrap = runpy.run_path(str(ROOT / "scripts/bootstrap_loom.py"))["compile_loom"]
    assert bootstrap(source) == seed
    next_generation = run(assemble(seed), source)
    assert next_generation == seed
    compiler = assemble(next_generation)
    assert run(compiler, source) == next_generation
    assembly = run(compiler, '@M #5; :x { "GO " x #1;- :x x } "LIFT OFF|" $')
    assert run(assemble(assembly), "") == "GO " * 5 + "LIFT OFF\n"
