"""Read an opcode and hand over to the part that carries it out.

While an operand is being fetched, its opcode waits on top of the stack.
"""
from ..isa import NONE, VALUE, of_kind
from .common import *

NAME = "Fetch and Decode"


def add(rule):
    def save(opcode):
        return {"write": {STACK: opcode}, "move": {ROM: "R", STACK: "R"}}

    for op in of_kind(VALUE):
        rule("fetch", {ROM: op}, "operand", **save(op))
    rule("fetch", {ROM: "L"}, "address", **save("I"))  # load is LDA with an address
    rule("fetch", {ROM: "T"}, "address", **save("T"))
    for op in of_kind(NONE).replace("Z", ""):
        rule("fetch", {ROM: op}, "no operand", **save(op))
    for op, to in {"P": "target", "K": "call", "M": "skip", "&": "print",
                   "e": "emit", "w": "emit opcode", "l": "load code"}.items():
        rule("fetch", {ROM: op}, to, move={ROM: "R"})
    for op, to in {"J": "skip if", "B": "branch equal", "Q": "branch not equal", "G": "branch at least",
                   "H": "branch below", "Y": "branch carry"}.items():
        rule("fetch", {ROM: op}, to, move={ROM: "R", FLAGS: "R"})
    rule("fetch", {ROM: "Z!"}, HALT)

    # no operand: step over its placeholder, then act on the saved opcode
    rule("no operand", {}, "no operand 2", move={ROM: "R"})
    rule("no operand 2", {ROM: DIGITS}, "no operand 2", move={ROM: "R"})
    rule("no operand 2", {}, "decode", move={STACK: "L"})

    def decode(opcode, to, then=None, **move):
        """`then` leaves another opcode waiting, for an instruction that ends as that one"""
        moves = {TAPE[t]: d for t, d in move.items()}
        if then:
            moves[STACK] = "R"
        rule("decode", {STACK: opcode}, to, write={STACK: then or BLANK}, move=moves)

    TAPE = dict(acc=ACC, operand=OPERAND, count=COUNT, x=X, y=Y, stack=STACK, input=INPUT, data=DATA)
    decode("U", "ACC to X", acc="R", x="R")
    decode("t", "ACC to Y", acc="R", y="R")
    decode("V", "X to operand", then="I", x="R", operand="R")
    decode("u", "Y to operand", then="I", y="R", operand="R")
    decode("D", "X to address", then="I", x="R", count="R")
    decode("E", "X to address", then="T", x="R", count="R")
    decode("W", "X to target", x="R", count="R")
    decode("i", "count up", x="R")
    decode("d", "count down", x="R")
    decode("<", "shift left", acc="R")
    decode(">", "shift right 0", acc="R")
    decode("p", "push", then="#", acc="R")
    decode("q", "pop", stack="L", operand="R")
    decode("R", "return", stack="L", count="R")
    decode("?", "read", input="R", operand="R")
    decode(".", "write", acc="R")
    decode("b", "emit word", acc="R")
    decode("r", "tape get", data="R", operand="R")
    decode("v", "tape put", acc="R")
    decode("]", "tape right", data="R")
    decode("[", "tape left", data="L")
