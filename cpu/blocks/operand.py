"""Bring an operand to the operand tape: a constant, X, Y, or a word of RAM."""
from .common import *

NAME = "Operand Unit"

ALU_STATE = {"A": "add 0", "S": "subtract 0", "N": "and", "O": "or", "X": "xor", "C": "compare =",
             "I": "load", "?": "load input"}


def add(rule):
    rule("operand", {}, "operand first", move={ROM: "R", OPERAND: "R"})
    for b in BITS:
        for state in ("operand first", "constant"):
            rule(state, {ROM: b, OPERAND: OLD_BIT}, "constant", write={OPERAND: b}, move={ROM: "R", OPERAND: "R"})
    rule("constant", {OPERAND: OLD_BIT}, "align", write={OPERAND: BLANK})
    rule("operand first", {ROM: "@", OPERAND: OLD_BIT}, "address digits first", move={ROM: "R", OPERAND: "L", COUNT: "R"})
    rule("operand first", {ROM: "y", OPERAND: OLD_BIT}, "offset digits", move={ROM: "R", OPERAND: "L", COUNT: "R"})
    rule("operand first", {ROM: "x", OPERAND: OLD_BIT}, "X to operand", move={ROM: "R", X: "R"})
    rule("operand first", {ROM: "*", OPERAND: OLD_BIT}, "X to address", move={ROM: "R", OPERAND: "L", X: "R", COUNT: "R"})
    for name, tape in (("X", X), ("Y", Y)):
        for b in BITS:
            rule(f"{name} to operand", {tape: b, OPERAND: OLD_BIT}, f"{name} to operand",
                 write={OPERAND: b}, move={tape: "R", OPERAND: "R"})
        rule(f"{name} to operand", {tape: BLANK, OPERAND: OLD_BIT}, f"{name} home", write={OPERAND: BLANK}, move={tape: "L"})
        rule(f"{name} home", {tape: BITS, OPERAND: BLANK}, f"{name} home", move={tape: "L"})
        rule(f"{name} home", {OPERAND: BLANK}, "align")

    # ACC runs to its low end while the RAM head goes back over the word it read
    for a in (LEFTEND, "0", "1", BLANK):
        for r in ",01":
            if a == BLANK and r == ",":
                rule("align", {ACC: a, OPERAND: BLANK}, "select", move={STACK: "L"})
            else:
                rule("align", {ACC: a, RAM: r, OPERAND: BLANK}, "align",
                     move={**({ACC: "R"} if a != BLANK else {}), **({RAM: "L"} if r != "," else {})})

    # the opcode saved on the stack says what to do with the operand
    def select(opcode, to, **moves):
        rule("select", {ACC: BLANK, OPERAND: BLANK, STACK: opcode}, to, write={STACK: BLANK}, **moves)

    for opcode, to in ALU_STATE.items():
        select(opcode, to, move={ACC: "L", OPERAND: "L"})
    select("a", "carry in add", move={FLAGS: "R"})
    select("s", "carry in subtract", move={FLAGS: "R"})
    select("m", "times clear", move={ACC: "L", OPERAND: "L", SCRATCH: "R"})
    select("y", "move Y", move={ACC: "L", Y: "R"})
