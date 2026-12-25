"""Every instruction, against the emulator and against plain arithmetic."""
import itertools
import random

import pytest

from cpu.fuzz import difference, random_word

ARITHMETIC = {
    "A": lambda a, b: a + b, "S": lambda a, b: a - b, "m": lambda a, b: a * b,
    "N": lambda a, b: a & b, "O": lambda a, b: a | b, "X": lambda a, b: a ^ b, "I": lambda a, b: b,
}


@pytest.mark.parametrize("opcode", ARITHMETIC)
@pytest.mark.parametrize("width", [1, 4])
def test_arithmetic_on_every_pair(turing, opcode, width):
    for a, b in itertools.product(range(1 << width), repeat=2):
        got = turing.run(f"^f#{a:0{width}b}#{opcode}#{b:b}#!").registers()["acc"]
        assert got == ARITHMETIC[opcode](a, b) % (1 << width), (a, b)


def test_compare_on_every_pair(turing):
    for a, b in itertools.product(range(16), repeat=2):
        got = turing.run(f"^f#{a:04b}#C#{b:b}#!").registers()
        assert (got["acc"], got["order"]) == (a, "f" if a > b else "g" if a < b else "="), (a, b)


@pytest.mark.parametrize("seed", range(8))
def test_random_programs(turing, seed):
    rng = random.Random(seed)
    tried = 0
    while tried < 250:
        word = random_word(rng)
        problem = difference(turing, word)
        if problem != "skipped":
            tried += 1
            assert problem is None, word
