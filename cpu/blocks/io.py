"""Read words from the input tape, and write words and symbols to the output tape."""
from ..isa import PRINTABLE
from .common import *

NAME = "Input and Output"


def add(rule):
    for b in BITS:
        for state in ("read", "read 2"):
            rule(state, {INPUT: b, OPERAND: OLD_BIT}, "read 2", write={OPERAND: b}, move={INPUT: "R", OPERAND: "R"})
    rule("read 2", {OPERAND: OLD_BIT}, "align", write={OPERAND: BLANK, STACK: "?"}, move={STACK: "R"})
    rule("read", {INPUT: BLANK, OPERAND: OLD_BIT}, "no more input", move={INPUT: "L", OPERAND: "L"})
    rule("no more input", {}, "set carry 1", move={FLAGS: "R"})

    for b in BITS:
        rule("write", {ACC: b}, "write", write={OUTPUT: b}, move={ACC: "R", OUTPUT: "R"})
    rule("write", {ACC: BLANK}, "written", write={OUTPUT: ";"}, move={ACC: "L", OUTPUT: "R"})
    rule("written", {ACC: BITS}, "written", move={ACC: "L"})
    rule("written", {}, "fetch", move=NEXT)

    rule("print", {}, "print symbol", move={ROM: "R"})
    for s in PRINTABLE:
        rule("print symbol", {ROM: s}, "printed", write={OUTPUT: s}, move={ROM: "R", OUTPUT: "R"})
    rule("printed", {}, "fetch", move=NEXT)
