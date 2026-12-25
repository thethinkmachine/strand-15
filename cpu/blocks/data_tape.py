"""A tape of 0s and 1s with no end, moved directly by the program.

Cells have commas between them, so the head can rest on a comma whatever its cell holds.
"""
from .common import *

NAME = "Data Tape"


def add(rule):
    for c in OLD_BIT:
        rule("tape get", {DATA: c, OPERAND: OLD_BIT}, "tape got", write={OPERAND: str(bit(c))}, move={DATA: "L", OPERAND: "R"})
        rule("tape right", {DATA: c}, "tape right 2", write={DATA: str(bit(c))}, move={DATA: "R"})
    rule("tape got", {OPERAND: OLD_BIT}, "align", write={OPERAND: BLANK, STACK: "I"}, move={STACK: "R"})
    rule("tape right 2", {DATA: (BLANK, ",")}, "fetch", write={DATA: ","}, move=NEXT)
    rule("tape put", {ACC: BITS}, "tape put", move={ACC: "R"})
    rule("tape put", {ACC: BLANK}, "tape put 2", move={ACC: "L", DATA: "R"})
    for b in BITS:
        rule("tape put 2", {ACC: b, DATA: OLD_BIT}, "written", write={DATA: b}, move={DATA: "L"})
    rule("tape left", {DATA: BITS}, "set carry 0", move={DATA: "L", FLAGS: "R"})
    rule("tape left", {DATA: LEFTEND}, "set carry 1", move={DATA: "R", FLAGS: "R"})
