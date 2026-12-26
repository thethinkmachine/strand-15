"""End-to-end program checks, including the compiler's fixed point."""
import random
import runpy
import shutil
import subprocess
from collections import Counter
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
    ("poly", [1, 65535, 1, 1, 1, 1, 5], "x^2 - 1   at 5 = 24"),
    ("sat", "1 2 1 0 -1 0", "UNSAT"),
    ("sat", "1 1 1 0", "x1=1"),
    ("sat", "1 2 1 -1 0 -1 0", "SAT\nx1=0"),
    ("sat", "2 3 1 -1 0 2 0 -2 0", "UNSAT"),
    ("prove", "a b > a & b >", "PROVED"),
    ("prove", "a a ! |", "PROVED"),
    ("prove", "a b | a >", "COUNTEREXAMPLE  a=0 b=1"),
    ("prove", "a b >", "COUNTEREXAMPLE"),
    ("expensive", [255, 1], "255 + 1 = 256"),
    ("discover", [10, 1, 7], "Native result 71"),
    ("bfjit", ",[.,]!echo", "echo"),
    ("tapefs", "Wa old\nWa new\nRa\nDa\nRa\n", "new\nRemoved\nMissing"),
    ("tapefs", "Wa kept\nhelp me\nR\nW x\nRa\n", "Use W R D L\n" * 3 + "kept\n"),
    ("tmdebug", [2, 1, 1, 2, 1, 0, 2, 1, 0, 1, 1, 1, 0, 2, 4], "HALT\nStep 5"),
])
def test_program(name, data, expected):
    assert expected in execute(name, data)


def test_sand_dam():
    # Stone sinks to the floor and stacks, and holds water on one side.
    last = execute("sand", "3......0aa2" + "." * 60).split("\f")[-1].splitlines()
    assert all(row[16] == "#" for row in last[4:11])
    assert "~" in last[10][1:16]
    assert "~" not in "".join(row[17:31] for row in last[1:11])
    # Ledges are fixed.
    assert last[5][4:13] == "#" * 9


def test_life():
    rng = random.Random(4)
    keys = [2, 0, 0, 0, 6, 3] + [6]*10 + [1] + [16 + rng.randrange(768) for _ in range(40)] + [0]*4 + [4, 0, 0, 0]
    state = emulate(load(str(LAB / "life.c")).word(keys))
    assert state.status == "halted"
    out = [int(n, 2) for n in state.output.split(";") if n]
    assert len(out) == 770 * (len(keys) + 1)
    turns = [out[i:i+770] for i in range(0, len(out), 770)]

    def cells(frame):
        return {(i % 32, i // 32) for i in range(768) if frame[i] in (0xfdc3, 0xffd4)}

    def after(alive):
        count = Counter(((x + dx) % 32, (y + dy) % 24) for x, y in alive for dx in (-1, 0, 1) for dy in (-1, 0, 1) if dx or dy)
        return {cell for cell, n in count.items() if n == 3 or (n == 2 and cell in alive)}

    for key, before, frame in zip(keys, turns, turns[1:], strict=False):
        alive = cells(before)
        if key >= 16:
            assert cells(frame) == alive ^ {((key - 16) % 32, (key - 16) // 32)}
        elif key in (0, 6):
            for _ in range(10 if key else 1):
                alive = after(alive)
            assert cells(frame) == alive
        assert frame[769] == len(cells(frame))
    assert cells(turns[-1]) == cells(turns[-4])  # a pulsar repeats every three generations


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
