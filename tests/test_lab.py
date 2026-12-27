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


def typed(text):
    """The keys of docs/screen.md for a text."""
    return [{" ": 16, "\n": 32}.get(c, ord(c)) for c in text]


def pictures(name, keys):
    """What each show leaves of the squares that blocks of colours and dots make, and the page of text."""
    state = emulate(load(str(LAB / (name + ".c"))).word(keys))
    assert state.status == "halted"
    numbers = iter([int(n, 2) for n in state.output.split(";") if n])
    squares, text, ink, wide, high, shots = {}, "", 0, 0, 0, []
    for command in numbers:
        count = next(numbers) if command > 13 else [0, 2, 1, 4, 0, 2, 4, 4, 3, 3, 3, 0, 4, 2][command]
        values = [next(numbers) for _ in range(count)]
        if command == 0:
            shots.append(([[squares.get((x, y)) for x in range(wide)] for y in range(high)], text))
        elif command == 1:
            wide, high = values
        elif command == 2:
            ink = values[0]
        elif command == 5:
            squares[tuple(values)] = ink
        elif command == 14:
            squares |= {(i % wide, i // wide): v for i, v in enumerate(values[5:])}
        elif command == 15:
            text = (text + "".join(map(chr, values))).split("\f")[-1]
    return shots


def test_lab_data():
    generate = runpy.run_path(str(ROOT / "scripts/build_site.py"))["lab_text"]
    assert (ROOT / "site/lab-data.js").read_text(encoding="utf8") == generate()


@pytest.mark.skipif(not shutil.which("node"), reason="JavaScript tests need Node")
def test_browser_examples():
    subprocess.run(["node", "scripts/check_lab.cjs"], cwd=ROOT, check=True)
    subprocess.run(["node", "scripts/check_lab.cjs", "--tapes", "expensive", "bfjit"], cwd=ROOT, check=True)


@pytest.mark.parametrize(("name", "data", "expected"), [
    ("neural", [1, 0, 1, 1], "10 -> 1\n11 -> 0"),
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
    ("tapefs", "Wa old\nwa new\nRa\nda\nRa\n", "Ra\nnew\nda\nRemoved\nRa\nMissing"),
    ("tapefs", "Wa kept\nhelp me\nR\nW x\nRa\n", "help me\nUse W R D L\nR\nUse W R D L\nW x\nUse W R D L\nRa\nkept\n"),
    ("tmdebug", [2, 1, 1, 2, 1, 0, 2, 1, 0, 1, 1, 1, 0, 2, 4], "HALT\nStep 5"),
])
def test_program(name, data, expected):
    assert expected in execute(name, typed(data) if name == "tapefs" else data)


def test_boards_go_on_alone():
    """With numbers they are the same each time. A host that only answers 0 gets a run as well."""
    solved = pictures("rlmaze", [90, 42])
    assert solved[-1][1] == "Training successes 58\nSolved in 11 steps"
    assert pictures("rlmaze", [0, 0]) == solved
    days = pictures("ecosystem", [42, 24])
    assert [len(days), days[-1][1]] == [25, "Day 24\nGrass 87  Hares 5  Foxes 12"]
    assert len(pictures("ecosystem", [0, 0])) == 51


def test_sand_dam():
    # Stone sinks to the floor and stacks, and holds water on one side.
    last, _ = pictures("sand", typed("3......0aa2" + "." * 60))[-1]
    wall, water = last[11][0], 0x4C5F
    assert all(row[16] == wall for row in last[4:11])
    assert water in last[10][1:16]
    assert all(water not in row[17:31] for row in last[1:11])
    # Ledges are fixed.
    assert last[5][4:13] == [wall] * 9


def test_life():
    rng = random.Random(4)
    keys = [*typed("20006"), *typed("3" + "6" * 10 + "1"), *[divmod(rng.randrange(768), 32) for _ in range(40)], *typed("00004000")]
    presses = [n for key in keys for n in ([130, key[1], key[0], 1, 130, key[1], key[0], 0] if isinstance(key, tuple) else [key])]
    shots = pictures("life", presses)
    # a press of the mouse is shown, and then letting go
    turns = shots[:1] + [shots[i + 1 + sum(isinstance(k, tuple) for k in keys[:i])] for i in range(len(keys))]
    assert len(shots) == 1 + len(keys) + 40

    def cells(turn):
        return {(x, y) for y, row in enumerate(turn[0]) for x, v in enumerate(row) if v in (1, 0xFDC3, 0xFFD4)}

    def after(alive):
        count = Counter(((x + dx) % 32, (y + dy) % 24) for x, y in alive for dx in (-1, 0, 1) for dy in (-1, 0, 1) if dx or dy)
        return {cell for cell, n in count.items() if n == 3 or (n == 2 and cell in alive)}

    for key, before, turn in zip(keys, turns, turns[1:], strict=False):
        alive = cells(before)
        if isinstance(key, tuple):
            assert cells(turn) == alive ^ {key[::-1]}
        elif key in (48, 54):
            for _ in range(10 if key == 54 else 1):
                alive = after(alive)
            assert cells(turn) == alive
        assert turn[1].split()[-1] == str(len(cells(turn)))
    assert cells(turns[-1]) == cells(turns[-4])  # a pulsar repeats every three generations


def test_life_controls():
    """The arrows and Space draw, a drag is one line, and Enter asks for a pace."""
    start = len(pictures("life", typed("1"))) - 1
    shots = pictures("life", [49, 1, 16, 130, 2, 2, 1, 130, 8, 5, 1, 130, 8, 5, 0, 32, 0, 32])
    assert shots[start][1].endswith("Alive    0")
    assert shots[start + 2][1].endswith("Alive    1")
    assert shots[start + 5][1].endswith("Alive    8")
    assert [shot[1].split()[1] for shot in shots[start + 5:]] == ["0", "1", "2", "2"]


def test_spindle():
    # The first two processes keep their own snapshots after a file is rewritten.
    script = "write a 3.\nspawn a\nwrite a 7.\nspawn a\nrm a\nrun 4\nps\nrun 2\nps\n"
    result = execute("kernel", typed(script))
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
