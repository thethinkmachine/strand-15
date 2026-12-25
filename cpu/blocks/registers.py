"""X and Y: copying ACC into them, counting X up and down, and adding to Y."""
from .common import *

NAME = "Registers"


def add(rule):
    for name, tape, home in (("X", X, "both home"), ("Y", Y, "ACC and Y home")):
        for a in BITS:
            rule(f"ACC to {name}", {ACC: a, tape: BITS}, f"ACC to {name}", write={tape: a}, move={ACC: "R", tape: "R"})
        rule(f"ACC to {name}", {ACC: BLANK, tape: BLANK}, home, move={ACC: "L", tape: "L"})
        for a in BITS:
            rule(home, {ACC: a, tape: a}, home, move={ACC: "L", tape: "L"})
        rule(home, {}, "fetch", move=NEXT)

    for name, carries, stops in (("count up", "1", "0"), ("count down", "0", "1")):
        rule(name, {X: BITS}, name, move={X: "R"})
        rule(name, {X: BLANK}, f"{name} 2", move={X: "L"})
        rule(f"{name} 2", {X: carries}, f"{name} 2", write={X: stops}, move={X: "L"})
        rule(f"{name} 2", {X: stops}, "counted", write={X: carries}, move={X: "L"})
        rule(f"{name} 2", {}, "fetch", move=NEXT)
    rule("counted", {X: BITS}, "counted", move={X: "L"})
    rule("counted", {}, "fetch", move=NEXT)

    rule("move Y", {ACC: BITS, Y: BITS, OPERAND: BLANK}, "move Y", move={ACC: "L", Y: "R"})
    rule("move Y", {Y: BLANK, OPERAND: BLANK}, "move Y 0", move={Y: "L", OPERAND: "L"})
    for carry in (0, 1):
        state = f"move Y {carry}"
        for a in BITS:
            for b in BIT_OR_END:
                total = int(a) + bit(b) + carry
                rule(state, {Y: a, OPERAND: b}, f"move Y {total >> 1}", write={Y: str(total & 1)},
                     move={Y: "L", **({OPERAND: "L"} if b != LEFTEND else {})})
        rule(state, {OPERAND: BITS}, state, move={OPERAND: "L"})
        rule(state, {}, "fetch", move=NEXT)
