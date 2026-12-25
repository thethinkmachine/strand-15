"""What the blocks share."""
from ..isa import DIGITS, OPCODES, OPERAND_SYMBOLS  # noqa: F401
from ..machine import (  # noqa: F401
    ACC, BLANK, CODE, COUNT, DATA, FLAGS, HALT, INPUT, LEFTEND, OPERAND, OUTPUT, PLACE, RAM, ROM, SCRATCH, STACK, X, Y,
)

BITS = "01"
OLD_BIT = (BLANK, "0", "1")  # what an earlier operand can have left behind
OLD_COUNT = (BLANK, "0", "1", "#")  # the same on the counter tape
BIT_OR_END = (LEFTEND, "0", "1")
ORDERS = "fg="  # the last comparison: ACC was above, below or equal
PROGRAM_SYMBOLS = sorted(set(OPCODES + OPERAND_SYMBOLS + "#"))
NEXT = {ROM: "R"}  # an instruction ends on its last #, one step before the next one


def bit(symbol):
    return int(symbol) if symbol in ("0", "1") else 0
