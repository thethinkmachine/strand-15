"""Push and pop. Each entry is a # and then the word, low bit first."""
from .common import *

NAME = "Stack"


def add(rule):
    rule("push", {ACC: BITS}, "push", move={ACC: "R"})
    rule("push", {ACC: BLANK}, "push 2", move={ACC: "L"})
    for b in BITS:
        rule("push 2", {ACC: b}, "push 2", write={STACK: b}, move={ACC: "L", STACK: "R"})
        rule("pop", {STACK: b, OPERAND: OLD_BIT}, "pop", write={OPERAND: b, STACK: BLANK}, move={STACK: "L", OPERAND: "R"})
    rule("push 2", {}, "fetch", move=NEXT)
    # a popped word goes through the operand tape and ends as a load
    rule("pop", {STACK: "#", OPERAND: OLD_BIT}, "align", write={STACK: "I", OPERAND: BLANK}, move={STACK: "R"})
