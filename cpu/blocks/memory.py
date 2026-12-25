"""Find a word of RAM, and copy it out or write to it.

The RAM head stays where it was last used: on the comma before word n, with n on the place tape.
To reach another word the unit subtracts the two numbers and walks the difference, ahead or back.
"""
from ..isa import VALUE, of_kind
from .common import *

NAME = "Memory Unit"


def add(rule):
    read_address(rule)
    work_out_distance(rule)
    walk_ahead(rule)
    walk_back(rule)
    copy(rule)


def read_address(rule):
    """The address goes on the counter tape: digits, X, or digits to be added to Y."""
    subtract = {"move": {COUNT: "L", PLACE: "R", SCRATCH: "R"}}
    rule("address", {}, "address digits first", move={ROM: "R", COUNT: "R"})
    for b in BITS:
        for state in ("address digits first", "address digits"):
            rule(state, {ROM: b, COUNT: OLD_COUNT}, "address digits", write={COUNT: b}, move={ROM: "R", COUNT: "R"})
    rule("address digits first", {ROM: "*", COUNT: OLD_COUNT}, "X to address", move={ROM: "R", X: "R"})
    rule("address digits first", {ROM: "y", COUNT: OLD_COUNT}, "offset digits", move={ROM: "R"})
    rule("address digits", {COUNT: OLD_COUNT}, "distance 0", write={COUNT: "#"}, **subtract)
    for b in BITS:
        rule("offset digits", {ROM: b, COUNT: OLD_COUNT}, "offset digits", write={COUNT: b}, move={ROM: "R", COUNT: "R"})
    rule("offset digits", {COUNT: OLD_COUNT}, "offset", write={COUNT: "#"}, move={Y: "R"})
    rule("offset", {COUNT: "#", Y: BITS}, "offset", move={Y: "R"})
    rule("offset", {COUNT: "#", Y: BLANK}, "distance from Y 0 0", move={Y: "L", COUNT: "L", PLACE: "R", SCRATCH: "R"})
    for b in BITS:
        rule("X to address", {X: b, COUNT: OLD_COUNT}, "X to address", write={COUNT: b}, move={X: "R", COUNT: "R"})
    rule("X to address", {X: BLANK, COUNT: OLD_COUNT}, "X to address home", write={COUNT: "#"}, move={X: "L"})
    rule("X to address home", {X: BITS, COUNT: "#"}, "X to address home", move={X: "L"})
    rule("X to address home", {COUNT: "#"}, "distance 0", **subtract)


def work_out_distance(rule):
    """scratch = address - place, and place = address, in one pass from the low bit."""
    old_place = (BLANK, "0", "1")

    def finish(state, borrow):
        rule(state, {PLACE: BLANK, SCRATCH: BLANK}, "back ready" if borrow else "ahead ready",
             write={SCRATCH: "#"}, move={PLACE: "L", SCRATCH: "L"})

    def step(state, read, wanted, to):
        """write one bit of each; `to` names the next state from the new borrow"""
        difference = wanted - bit(read[PLACE]) - borrow
        left = {t: "L" for t in (COUNT, Y) if read.get(t, LEFTEND) != LEFTEND}
        rule(state, {**read, SCRATCH: BLANK}, to.format(int(difference < 0)),
             write={PLACE: str(wanted), SCRATCH: str(difference & 1)}, move={PLACE: "R", SCRATCH: "R", **left})

    for borrow in (0, 1):
        state = f"distance {borrow}"
        for n in BIT_OR_END:
            for p in old_place:
                if (n, p) == (LEFTEND, BLANK):
                    finish(state, borrow)
                else:
                    step(state, {COUNT: n, PLACE: p}, bit(n), "distance {}")
        for carry in (0, 1):  # the address is Y + n, added up on the way
            state = f"distance from Y {carry} {borrow}"
            for n in BIT_OR_END:
                for y in BIT_OR_END:
                    for p in old_place:
                        if (n, y, p) == (LEFTEND, LEFTEND, BLANK):
                            finish(state, borrow)
                            continue
                        total = 0 if (n, y) == (LEFTEND, LEFTEND) else bit(n) + bit(y) + carry
                        step(state, {COUNT: n, Y: y, PLACE: p}, total & 1, f"distance from Y {total >> 1} {{}}")
    for way, to, move in (("ahead", "ahead", {SCRATCH: "R"}), ("back", "step back", {RAM: "L"})):
        rule(f"{way} ready", {PLACE: BITS, SCRATCH: BITS}, f"{way} ready", move={PLACE: "L", SCRATCH: "L"})
        rule(f"{way} ready", {}, to, move=move)


def walk_ahead(rule):
    """Count the distance down to nothing, one word for each. The distance has its low bit first."""
    rule("ahead", {SCRATCH: "0"}, "ahead", write={SCRATCH: "1"}, move={SCRATCH: "R"})
    rule("ahead", {SCRATCH: "1"}, "step ahead", write={SCRATCH: "0"}, move={SCRATCH: "L", RAM: "R"})
    rule("ahead", {SCRATCH: "#"}, "arrive", write={SCRATCH: BLANK}, move={SCRATCH: "L", RAM: "R"})
    for s in ("1", LEFTEND):
        for r in "01,":
            if (s, r) == (LEFTEND, ","):
                rule("step ahead", {}, "ahead", move={SCRATCH: "R"})
            else:
                rule("step ahead", {SCRATCH: s, RAM: r}, "step ahead",
                     move={**({SCRATCH: "L"} if s != LEFTEND else {}), **({RAM: "R"} if r != "," else {})})

    # a word never used before is made as zeros, as wide as ACC
    rule("step ahead", {SCRATCH: "1", RAM: BLANK}, "step ahead", move={SCRATCH: "L"})
    rule("step ahead", {RAM: BLANK}, "grow", move={ACC: "R"})
    rule("grow", {RAM: BLANK, ACC: BITS}, "grow", write={RAM: "0"}, move={ACC: "R", RAM: "R"})
    rule("grow", {RAM: BLANK, ACC: BLANK}, "grown", write={RAM: ","}, move={ACC: "L"})
    rule("grown", {ACC: BITS}, "grown", move={ACC: "L"})
    rule("grown", {}, "ahead", move={SCRATCH: "R"})

    rule("arrive", {SCRATCH: "1", RAM: OLD_BIT}, "arrive", write={SCRATCH: BLANK}, move={SCRATCH: "L"})
    rule("arrive", {RAM: BITS}, "found", move={STACK: "L"})
    rule("arrive", {RAM: BLANK}, "new word", move={ACC: "R"})
    rule("new word", {RAM: BLANK, ACC: BITS}, "new word", write={RAM: "0"}, move={ACC: "R", RAM: "R"})
    rule("new word", {RAM: BLANK, ACC: BLANK}, "new word home", write={RAM: ","}, move={ACC: "L", RAM: "L"})
    rule("new word home", {RAM: "0", ACC: BITS}, "new word home", move={ACC: "L", RAM: "L"})
    rule("new word home", {}, "arrive", move={RAM: "R"})


def walk_back(rule):
    """A negative distance is counted up to nothing instead."""
    for s in ("0", LEFTEND):
        for r in "01,":
            if (s, r) == (LEFTEND, ","):
                rule("step back", {}, "count up to 0", move={SCRATCH: "R"})
            else:
                rule("step back", {SCRATCH: s, RAM: r}, "step back",
                     move={**({SCRATCH: "L"} if s != LEFTEND else {}), **({RAM: "L"} if r != "," else {})})
    rule("count up to 0", {SCRATCH: "1"}, "count up to 0", write={SCRATCH: "0"}, move={SCRATCH: "R"})
    rule("count up to 0", {SCRATCH: "0"}, "step back", write={SCRATCH: "1"}, move={SCRATCH: "L", RAM: "L"})
    rule("count up to 0", {SCRATCH: "#"}, "arrive back", write={SCRATCH: BLANK}, move={SCRATCH: "L"})
    rule("arrive back", {SCRATCH: "0"}, "arrive back", write={SCRATCH: BLANK}, move={SCRATCH: "L"})
    rule("arrive back", {}, "arrive", move={RAM: "R"})


def copy(rule):
    """The opcode waiting on the stack says whether to read or to write."""
    rule("found", {RAM: BITS, STACK: "T"}, "store", write={STACK: BLANK}, move={ACC: "R"})
    rule("found", {RAM: BITS, STACK: of_kind(VALUE)}, "copy word", move={STACK: "R", OPERAND: "R"})
    for b in BITS:
        rule("copy word", {RAM: b, OPERAND: OLD_BIT}, "copy word", write={OPERAND: b}, move={RAM: "R", OPERAND: "R"})
        rule("store", {RAM: BITS, ACC: b}, "store", write={RAM: b}, move={RAM: "R", ACC: "R"})
        rule("stored", {RAM: b, ACC: b}, "stored", move={RAM: "L", ACC: "L"})
    rule("copy word", {OPERAND: OLD_BIT}, "align", write={OPERAND: BLANK}, move={RAM: "L", ACC: "R"})
    rule("store", {ACC: BLANK}, "stored", move={RAM: "L", ACC: "L"})
    rule("stored", {}, "fetch", move=NEXT)
