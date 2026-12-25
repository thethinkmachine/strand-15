"""Set up the tapes, copy the seed into ACC, and copy the input to its own tape."""
from .common import *

NAME = "Start"


def add(rule):
    marked = [ACC, FLAGS, OPERAND, COUNT, X, STACK, PLACE, SCRATCH, Y, CODE, DATA]
    empty = {t: BLANK for t in marked + [RAM, INPUT, OUTPUT]}
    rule("begin", {ROM: "^", **empty}, "flag",
         write={**{t: LEFTEND for t in marked}, RAM: ",", INPUT: ";"},
         move={t: "R" for t in (ROM, FLAGS, STACK, INPUT, CODE, DATA)})
    for flag in "fg":
        rule("flag", {ROM: flag, FLAGS: BLANK, INPUT: BLANK, DATA: BLANK}, "flag carry",
             write={FLAGS: flag, DATA: ","}, move={ROM: "R", FLAGS: "R", INPUT: "L"})
    rule("flag carry", {FLAGS: BLANK}, "flag home", write={FLAGS: "0"}, move={FLAGS: "L"})
    rule("flag home", {FLAGS: "fg"}, "seed", move={ROM: "R", FLAGS: "L", ACC: "R", X: "R", Y: "R"})

    # the seed's length is the word size: X and Y get as many zeros
    for b in BITS:
        rule("seed", {ROM: b, ACC: BLANK, X: BLANK, Y: BLANK}, "seed",
             write={ACC: b, X: "0", Y: "0"}, move={ROM: "R", ACC: "R", X: "R", Y: "R"})
    rule("seed", {ACC: BLANK, X: BLANK, Y: BLANK}, "seed home", move={ACC: "L", X: "L", Y: "L"})
    rule("seed home", {ACC: BITS, X: "0", Y: "0"}, "seed home", move={ACC: "L", X: "L", Y: "L"})

    # input follows the program's !. It is wiped as it is copied, so that code can be loaded there
    rule("seed home", {}, "find input", move={ROM: "R", INPUT: "R"})
    rule("find input", {ROM: PROGRAM_SYMBOLS, INPUT: BLANK}, "find input", move={ROM: "R"})
    rule("find input", {ROM: "!", INPUT: BLANK}, "copy input", move={ROM: "R"})
    for s in BITS + ";":
        rule("copy input", {ROM: s, INPUT: BLANK}, "copy input",
             write={INPUT: s, ROM: BLANK}, move={ROM: "R", INPUT: "R"})
    rule("copy input", {ROM: BLANK, INPUT: BLANK}, "close input", move={INPUT: "L"})
    rule("close input", {ROM: BLANK, INPUT: BITS}, "close input 2", move={INPUT: "R"})
    rule("close input 2", {ROM: BLANK, INPUT: BLANK}, "rewind input", write={INPUT: ";"}, move={ROM: "L", INPUT: "L"})
    rule("close input", {ROM: BLANK, INPUT: ";"}, "rewind input", move={ROM: "L"})
    rule("rewind input", {ROM: BLANK, INPUT: BITS + ";"}, "rewind input", move={ROM: "L", INPUT: "L"})
    rule("rewind input", {ROM: "!", INPUT: BITS + ";"}, "rewind input 2", move={COUNT: "R"})
    rule("rewind input 2", {ROM: "!", COUNT: BLANK, INPUT: BITS}, "rewind input 2", move={INPUT: "L"})
    rule("rewind input 2", {ROM: "!", COUNT: BLANK}, "rewind", write={COUNT: "#"}, move={ROM: "L"})
