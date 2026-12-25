"""Arithmetic, logic, comparison and shifts, one bit at a time from the low end.

An operand shorter than ACC runs into its left end, which counts as zeros.
"""
from .common import *

NAME = "ALU"


def add(rule):
    def bitwise(state, step, done, done_move):
        """step(a, b) gives the next state and the bit to write"""
        for a in BITS:
            for b in BIT_OR_END:
                to, out = step(int(a), bit(b))
                rule(state, {ACC: a, OPERAND: b}, to, write={ACC: str(out)},
                     move={ACC: "L", **({OPERAND: "L"} if b != LEFTEND else {})})
        rule(state, {OPERAND: BITS}, state, move={OPERAND: "L"})  # an operand longer than ACC
        rule(state, {}, done, move=done_move)

    for c in (0, 1):
        bitwise(f"add {c}", lambda a, b: (f"add {(a + b + c) >> 1}", (a + b + c) & 1), f"set carry {c}", {FLAGS: "R"})
        bitwise(f"subtract {c}", lambda a, b: (f"subtract {int(a - b - c < 0)}", (a - b - c) & 1), f"set carry {c}", {FLAGS: "R"})
    for name, function in {"and": lambda a, b: a & b, "or": lambda a, b: a | b,
                           "xor": lambda a, b: a ^ b, "load": lambda a, b: b}.items():
        bitwise(name, lambda a, b: (name, function(a, b)), "fetch", NEXT)
    bitwise("load input", lambda a, b: ("load input", b), "set carry 0", {FLAGS: "R"})

    # a higher bit overrules what the lower ones said
    for so_far in "=fg":
        bitwise(f"compare {so_far}", lambda a, b: (f"compare {'f' if a > b else 'g' if a < b else so_far}", a),
                f"set order {so_far}", {FLAGS: "R"})
        rule(f"set order {so_far}", {FLAGS: ORDERS}, "fetch", write={FLAGS: so_far}, move={FLAGS: "L", ROM: "R"})

    # the flags tape holds the last comparison, then the carry
    for name in ("add", "subtract"):
        ready = {ACC: BLANK, OPERAND: BLANK}
        rule(f"carry in {name}", {**ready, FLAGS: ORDERS}, f"carry in {name}", move={FLAGS: "R"})
        for c in BITS:
            rule(f"carry in {name}", {**ready, FLAGS: c}, f"carry in {name} {c}", move={FLAGS: "L"})
            rule(f"carry in {name} {c}", {**ready, FLAGS: ORDERS}, f"{name} {c}", move={FLAGS: "L", ACC: "L", OPERAND: "L"})
    for c in BITS:
        rule(f"set carry {c}", {FLAGS: ORDERS}, f"set carry {c}", move={FLAGS: "R"})
        rule(f"set carry {c}", {FLAGS: BITS}, "carry home", write={FLAGS: c}, move={FLAGS: "L"})
    rule("carry home", {FLAGS: ORDERS}, "fetch", move={FLAGS: "L", ROM: "R"})

    rule("shift left", {ACC: BITS}, "shift left", move={ACC: "R"})
    rule("shift left", {ACC: BLANK}, "shift left 0", move={ACC: "L"})
    for c in BITS:
        for a in BITS:
            rule(f"shift left {c}", {ACC: a}, f"shift left {a}", write={ACC: c}, move={ACC: "L"})
            rule(f"shift right {c}", {ACC: a}, f"shift right {a}", write={ACC: c}, move={ACC: "R"})
        rule(f"shift left {c}", {}, f"set carry {c}", move={FLAGS: "R"})
        rule(f"shift right {c}", {ACC: BLANK}, f"shifted out {c}", move={ACC: "L"})
        rule(f"shifted out {c}", {ACC: BITS}, f"shifted out {c}", move={ACC: "L"})
        rule(f"shifted out {c}", {}, f"set carry {c}", move={FLAGS: "R"})
