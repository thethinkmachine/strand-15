import pytest

from cpu.assembler import AssemblyError, assemble
from cpu.isa import INSTRUCTIONS, NONE


def test_operands():
    program = assemble(".width 8\n.var a b\nLDA #5\nLDA b\nLDA X\nLDA *X\nLDA Y+3\nSTA b\nSTA *X\nSTA Y+1\nADY #-1\nLDA #'A'")
    assert [operand for _, operand in program.code] == ["101", "@1", "x", "*", "y11", "1", "*", "y1", "11111111", "1000001"]


def test_jumps_go_the_short_way():
    program = assemble("start: INX\nJMP start\nJMP on\nINX\non: HLT\n" + "INX\n" * 20 + "JMP start")
    assert [operand for opcode, operand in program.code if opcode == "P"] == ["0", "+1", "0"]


def test_word():
    program = assemble(".width 4\n.seed 3\n.input 1 2\nADD #1 ; a comment")
    assert program.word([3]) == "^f#0011#A#1#!1;10;11"


def test_every_instruction_has_a_name_the_assembler_knows():
    for i in INSTRUCTIONS:
        if i.name and i.operand == NONE:
            assert assemble(i.name).code == [(i.symbol, "0")]


@pytest.mark.parametrize(("source", "message"), [
    ("LDA", "the operand is not defined"),
    ("NOP", "no instruction NOP"),
    ("INX\nADD total", "line 2: ADD total: total is not defined"),
    ("JMP nowhere", "nowhere is not defined"),
    (".width 4\nLDA #16", "does not fit in 4 bits"),
    ("INX 3", "takes no operand"),
    ("STA #3", "needs somewhere in RAM"),
    ("PRINT ~", "needs one symbol"),
    ("a: INX\na: INX", "used twice"),
    (".size 3", "no directive"),
])
def test_mistakes(source, message):
    with pytest.raises(AssemblyError, match=message):
        assemble(source)
