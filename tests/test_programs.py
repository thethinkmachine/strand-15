"""The example programs, on the emulator and on the machine."""
from pathlib import Path

import pytest

from cpu.cli import load
from cpu.emulator import emulate, readable

PROGRAMS = Path(__file__).parent.parent / "programs"
BUSY_BEAVER_4 = [4, 1, 1, 2, 1, 0, 2, 1, 0, 1, 0, 0, 3, 1, 1, 0, 1, 0, 4, 1, 1, 4, 0, 1, 1]
OS = (PROGRAMS / "os-example.txt").read_text()
# What was typed, with each answer after its program
OS_PRINTS = "Type a program, then an empty line.\n" + OS.replace("#7\nRET\n\n", "#7\nRET\n\n= 42\n").replace(
    "LDA 0\nRET\n\n", "LDA 0\nRET\n\n= 5040\n") + "= 5050\n"

EXPECTED = [
    ("sort.asm", [9, 3, 7, 1, 250, 42], False, "1 3 7 9 42 250 "),
    ("sort.asm", [], False, ""),
    ("primes.asm", [], False, "2 3 5 7 11 13 17 19 23 29 31 37 41 43 47 "),
    ("hanoi.asm", [2], False, "1 2 \n1 3 \n2 3 \n"),
    ("universal.c", BUSY_BEAVER_4, True, "steps 107 ones 13\n"),
    ("tour.c", [], True, "2 5 7 7 23 25 32 32 34 62 78 \nfact 40320 fib 144 pow 19683 loc 590 logic 123 post 56565xx"),
    ("os.c", [{" ": 16, "\n": 32}.get(c, ord(c)) for c in OS], True, OS_PRINTS),
]


@pytest.mark.parametrize(("name", "inputs", "text", "want"), EXPECTED)
def test_program(turing, name, inputs, text, want):
    word = load(str(PROGRAMS / name)).word(inputs)
    expected = emulate(word)
    assert readable(expected.output, text) == want
    run = turing.run(word)
    assert (run.status, run.output) == ("halted", expected.output)


def test_rule_110(turing):
    word = load(str(PROGRAMS / "rule110.asm")).word()
    rows = readable(turing.run(word).output).split()
    cells = "." * 31 + "%"
    for row in rows:
        assert row == cells
        padded = "." + cells + "."
        cells = "".join(".%%%.%%."[4 * (padded[i - 1] == "%") + 2 * (padded[i] == "%") + (padded[i + 1] == "%")] for i in range(1, 33))
    assert len(rows) == 16


def test_maze(turing):
    word = load(str(PROGRAMS / "maze3d.asm")).word([3, 3, 1])
    run = turing.run(word)
    assert run.output == emulate(word).output
    frames = readable(run.output).strip().split("\n\n")
    assert len(frames) == 4
    assert all([len(row) for row in frame.split("\n")] == [32] * 16 for frame in frames)
