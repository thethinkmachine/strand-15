"""Multiply ACC by the operand: add ACC into the product once for each 1 in the operand.

For each operand bit the product head starts one cell further left, so nothing is ever shifted.
"""
from .common import *

NAME = "Multiplier"


def add(rule):
    # a product as wide as ACC, all zeros
    rule("times clear", {ACC: BITS, OPERAND: BIT_OR_END, SCRATCH: BLANK}, "times clear",
         write={SCRATCH: "0"}, move={ACC: "L", SCRATCH: "R"})
    rule("times clear", {OPERAND: BIT_OR_END, SCRATCH: BLANK}, "times ready", move={ACC: "R", SCRATCH: "L"})
    rule("times ready", {ACC: BITS, OPERAND: BIT_OR_END, SCRATCH: "0"}, "times ready", move={ACC: "R"})
    rule("times ready", {ACC: BLANK, OPERAND: BIT_OR_END, SCRATCH: "0"}, "times", move={ACC: "L"})

    rule("times", {ACC: BITS, OPERAND: "0", SCRATCH: BITS}, "times", move={OPERAND: "L", SCRATCH: "L"})
    rule("times", {ACC: BITS, OPERAND: "1", SCRATCH: BITS}, "times add 0")
    rule("times", {ACC: BITS, OPERAND: BITS, SCRATCH: LEFTEND}, "times done", move={ACC: "L", OPERAND: "L"})
    rule("times", {ACC: BITS, OPERAND: LEFTEND, SCRATCH: BITS}, "times done", move={ACC: "L", SCRATCH: "L"})
    rule("times", {ACC: BITS}, "times done", move={ACC: "L"})
    for carry in (0, 1):
        for a in BITS:
            for p in BITS:
                total = int(a) + int(p) + carry
                rule(f"times add {carry}", {ACC: a, OPERAND: "1", SCRATCH: p}, f"times add {total >> 1}",
                     write={SCRATCH: str(total & 1)}, move={ACC: "L", SCRATCH: "L"})
        rule(f"times add {carry}", {ACC: BIT_OR_END, OPERAND: "1", SCRATCH: LEFTEND}, "times back", move={ACC: "R", SCRATCH: "R"})
    rule("times back", {ACC: BITS, OPERAND: "1", SCRATCH: BITS}, "times back", move={ACC: "R", SCRATCH: "R"})
    rule("times back", {ACC: BLANK, OPERAND: "1", SCRATCH: OLD_BIT}, "times next", move={ACC: "L", SCRATCH: "L"})
    rule("times next", {ACC: BITS, OPERAND: "1", SCRATCH: BITS}, "times", move={SCRATCH: "L", OPERAND: "L"})

    # all three heads go home, then the product replaces ACC
    for a in BIT_OR_END:
        for b in BIT_OR_END:
            for p in BIT_OR_END:
                at = {ACC: a, OPERAND: b, SCRATCH: p}
                left = {t: "L" for t, symbol in at.items() if symbol != LEFTEND}
                if left:
                    rule("times done", at, "times done", move=left)
                else:
                    rule("times done", {}, "product", move={ACC: "R", SCRATCH: "R"})
    for p in BITS:
        rule("product", {ACC: BITS, SCRATCH: p}, "product", write={ACC: p, SCRATCH: BLANK}, move={ACC: "R", SCRATCH: "R"})
    rule("product", {ACC: BLANK, SCRATCH: BLANK}, "product home", move={ACC: "L", SCRATCH: "L"})
    rule("product home", {ACC: BITS, SCRATCH: BLANK}, "product home", move={ACC: "L", SCRATCH: "L"})
    rule("product home", {}, "fetch", move=NEXT)
