"""Every kind of jump: put a count on the counter tape, then step over that many instructions."""
from .common import *

NAME = "Jump Unit"
COUNTED = {COUNT: "#"}  # the counter waits on its end mark while another head travels


def add(rule):
    seek(rule)
    skips_and_branches(rule)
    targets(rule)
    seek_back(rule)
    call_and_return(rule)
    rewind(rule)


def seek(rule):
    """Count down on the # before an instruction. When the count runs out, run that instruction."""
    rule("seek", {}, "fetch", move=NEXT)
    rule("seek", {COUNT: "l"}, "erase", write={COUNT: LEFTEND}, move={ROM: "R"})  # unless code is to be loaded there
    rule("seek", {COUNT: "0"}, "seek", write={COUNT: "1"}, move={COUNT: "L"})
    for d in DIGITS[1:]:
        rule("seek", {COUNT: d}, "seek 2", write={COUNT: str(int(d) - 1)}, move={COUNT: "R"})
    rule("seek 2", {COUNT: BITS}, "seek 2", move={COUNT: "R"})
    rule("seek 2", COUNTED, "pass", move={ROM: "R"})
    rule("pass", {ROM: OPCODES, **COUNTED}, "pass 2", move={ROM: "R"})
    rule("pass", {ROM: "!", **COUNTED}, HALT)
    rule("pass 2", COUNTED, "pass operand", move={ROM: "R"})
    rule("pass operand", {ROM: OPERAND_SYMBOLS, **COUNTED}, "pass operand", move={ROM: "R"})
    rule("pass operand", COUNTED, "seek", move={COUNT: "L"})


def skips_and_branches(rule):
    rule("skip if", {FLAGS: "f="}, "skip", move={FLAGS: "L"})
    rule("skip if", {FLAGS: "g"}, "not taken", move={FLAGS: "L"})
    rule("skip", {}, "skip digit", move={ROM: "R", COUNT: "R"})
    for d in DIGITS:
        rule("skip digit", {ROM: d, COUNT: OLD_COUNT}, "skip end", write={COUNT: d}, move={ROM: "R", COUNT: "R"})
    rule("skip end", {COUNT: OLD_COUNT}, "seek", write={COUNT: "#"}, move={COUNT: "L"})
    rule("not taken", {}, "not taken 2", move={ROM: "R"})
    rule("not taken 2", {ROM: DIGITS + "+-"}, "not taken 2", move={ROM: "R"})
    rule("not taken 2", {}, "fetch", move=NEXT)

    for name, when in {"equal": "=", "not equal": "fg", "at least": "f=", "below": "g"}.items():
        rule(f"branch {name}", {FLAGS: when}, "target", move={FLAGS: "L"})
        rule(f"branch {name}", {FLAGS: [o for o in ORDERS if o not in when]}, "not taken", move={FLAGS: "L"})
    rule("branch carry", {FLAGS: ORDERS}, "branch carry", move={FLAGS: "R"})
    rule("branch carry", {FLAGS: "1"}, "branch home yes", move={FLAGS: "L"})
    rule("branch carry", {FLAGS: "0"}, "branch home no", move={FLAGS: "L"})
    rule("branch home yes", {FLAGS: ORDERS}, "target", move={FLAGS: "L"})
    rule("branch home no", {FLAGS: ORDERS}, "not taken", move={FLAGS: "L"})


def targets(rule):
    """A target is an instruction's number, or + or - a number of instructions from here."""
    rule("target", {}, "target first", move={ROM: "R", COUNT: "R"})
    for b in BITS:
        for state, to in (("target first", "target absolute"), ("target absolute", "target absolute"),
                          ("target ahead", "target ahead"), ("target back", "target back")):
            rule(state, {ROM: b, COUNT: OLD_COUNT}, to, write={COUNT: b}, move={ROM: "R", COUNT: "R"})
    rule("target first", {ROM: "+", COUNT: OLD_COUNT}, "target ahead", move={ROM: "R"})
    rule("target first", {ROM: "-", COUNT: OLD_COUNT}, "target back", move={ROM: "R"})
    rule("target absolute", {COUNT: OLD_COUNT}, "rewind", write={COUNT: "#"})
    rule("target ahead", {COUNT: OLD_COUNT}, "seek", write={COUNT: "#"}, move={COUNT: "L"})
    rule("target back", {COUNT: OLD_COUNT}, "back", write={COUNT: "#"}, move={ROM: "L"})
    for b in BITS:
        rule("X to target", {X: b, COUNT: OLD_COUNT}, "X to target", write={COUNT: b}, move={X: "R", COUNT: "R"})
    rule("X to target", {X: BLANK, COUNT: OLD_COUNT}, "X to target home", write={COUNT: "#"}, move={X: "L"})
    rule("X to target home", {X: BITS, **COUNTED}, "X to target home", move={X: "L"})
    rule("X to target home", COUNTED, "rewind")


def seek_back(rule):
    rule("back", {ROM: OPERAND_SYMBOLS, **COUNTED}, "back", move={ROM: "L"})
    rule("back", COUNTED, "back 2", move={ROM: "L"})
    rule("back 2", {ROM: OPCODES, **COUNTED}, "back 3", move={ROM: "L"})
    rule("back 3", COUNTED, "seek back", move={COUNT: "L"})
    rule("seek back", {}, "fetch", move=NEXT)
    rule("seek back", {COUNT: "0"}, "seek back", write={COUNT: "1"}, move={COUNT: "L"})
    rule("seek back", {COUNT: "1"}, "seek back 2", write={COUNT: "0"}, move={COUNT: "R"})
    rule("seek back 2", {COUNT: BITS}, "seek back 2", move={COUNT: "R"})
    rule("seek back 2", COUNTED, "back", move={ROM: "L"})


def call_and_return(rule):
    """The return address is the number of instructions from the call back to the start."""
    top = {STACK: "#"}
    rule("call", {}, "call target", write=top, move={ROM: "R", COUNT: "R"})
    for b in BITS:
        rule("call target", {ROM: b, COUNT: OLD_COUNT, **top}, "call target", write={COUNT: b}, move={ROM: "R", COUNT: "R"})
    rule("call target", {COUNT: OLD_COUNT, **top}, "count back", write={COUNT: "#"}, move={ROM: "L"})
    counting = {**COUNTED, **top}
    rule("count back", {ROM: OPERAND_SYMBOLS, **counting}, "count back", move={ROM: "L"})
    rule("count back", counting, "count back 2", move={ROM: "L"})
    rule("count back 2", {ROM: OPCODES, **counting}, "add one", move={ROM: "L", STACK: "R"})
    rule("count back 2", {ROM: "fg", **counting}, "call go", move={ROM: "R", STACK: "R"})
    rule("add one", {STACK: "1", **COUNTED}, "add one", write={STACK: "0"}, move={STACK: "R"})
    rule("add one", {STACK: ("0", BLANK), **COUNTED}, "add one home", write={STACK: "1"}, move={STACK: "L"})
    rule("add one home", {STACK: BITS, **COUNTED}, "add one home", move={STACK: "L"})
    rule("add one home", counting, "count back", move={ROM: "L"})
    rule("call go", {STACK: BITS, **COUNTED}, "call go", move={STACK: "R"})
    rule("call go", COUNTED, "first", move={ROM: "R"})

    for b in BITS:
        rule("return", {STACK: b, COUNT: OLD_COUNT}, "return", write={COUNT: b, STACK: BLANK}, move={STACK: "L", COUNT: "R"})
    rule("return", {STACK: "#", COUNT: OLD_COUNT}, "rewind", write={COUNT: "#", STACK: BLANK})
    rule("return", {STACK: LEFTEND, COUNT: OLD_COUNT}, HALT)


def rewind(rule):
    """Back to the # before instruction 0, and count from there."""
    rule("rewind", {ROM: sorted(set(PROGRAM_SYMBOLS) | set("fg")), **COUNTED}, "rewind", move={ROM: "L"})
    rule("rewind", {ROM: "^", **COUNTED}, "rewound", move={ROM: "R"})
    rule("rewound", {ROM: "fg", **COUNTED}, "rewound", move={ROM: "R"})
    rule("rewound", COUNTED, "first", move={ROM: "R"})
    rule("first", {ROM: BITS, **COUNTED}, "first", move={ROM: "R"})
    rule("first", COUNTED, "seek", move={COUNT: "L"})
