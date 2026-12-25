"""Write instructions on the code tape, then put them in the program and run them."""
from .common import *

NAME = "Code Loader"


def add(rule):
    rule("emit", {}, "emit symbol", move={ROM: "R"})
    rule("emit opcode", {}, "emit opcode symbol", move={ROM: "R"})
    for s in OPERAND_SYMBOLS:
        rule("emit symbol", {ROM: s}, "printed", write={CODE: s}, move={ROM: "R", CODE: "R"})
        rule("emit opcode symbol", {ROM: s}, "emit mark", write={CODE: s}, move={ROM: "R", CODE: "R"})
    rule("emit mark", {}, "printed", write={CODE: "#"}, move={CODE: "R"})
    for b in BITS:
        rule("emit word", {ACC: b}, "emit word", write={CODE: b}, move={ACC: "R", CODE: "R"})
    rule("emit word", {ACC: BLANK}, "written", write={CODE: "#"}, move={ACC: "L", CODE: "R"})

    # an l under the count makes the jump unit's seek end at "erase"
    rule("load code", {}, "target absolute", write={COUNT: "l"}, move={ROM: "R", COUNT: "R"})
    rule("erase", {ROM: PROGRAM_SYMBOLS}, "erase", write={ROM: BLANK}, move={ROM: "R"})
    rule("erase", {ROM: "!"}, "erased", write={ROM: BLANK}, move={ROM: "L"})
    rule("erased", {ROM: BLANK}, "erased", move={ROM: "L"})
    rule("erased", {}, "code start", move={ROM: "R", CODE: "L"})
    rule("code start", {ROM: BLANK, CODE: PROGRAM_SYMBOLS}, "code start", move={CODE: "L"})
    rule("code start", {ROM: BLANK, CODE: LEFTEND}, "copy code", move={CODE: "R"})
    for s in PROGRAM_SYMBOLS:
        rule("copy code", {ROM: BLANK, CODE: s}, "copy code", write={ROM: s}, move={ROM: "R", CODE: "R"})
        rule("code home", {ROM: s, CODE: s}, "code home", write={CODE: BLANK}, move={ROM: "L", CODE: "L"})
    rule("copy code", {ROM: BLANK}, "code home", write={ROM: "!"}, move={ROM: "L", CODE: "L"})
    rule("code home", {CODE: LEFTEND}, "fetch", move={ROM: "R", CODE: "R"})
