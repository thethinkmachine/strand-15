"""The instruction set: the one list the machine, the assembler, the emulator and the docs agree on."""
from dataclasses import dataclass

# What an instruction's operand may be, and how it is written on the program tape.
NONE = "none"  #      0            a placeholder, stepped over
VALUE = "value"  #    101 @101 x * y101
ADDRESS = "address"  # 101 * y101
TARGET = "target"  #  101 +101 -101
ABSOLUTE = "absolute"  # 101
DIGIT = "digit"  #    0 to 9
SYMBOL = "symbol"  #  any one symbol


@dataclass(frozen=True)
class Instruction:
    symbol: str
    name: str
    operand: str
    does: str
    legacy: bool = False  # kept so older programs run; the assembler never writes it


INSTRUCTIONS = [
    Instruction("I", "LDA", VALUE, "ACC = v"),
    Instruction("T", "STA", ADDRESS, "RAM[a] = ACC"),
    Instruction("A", "ADD", VALUE, "ACC = ACC + v; sets the carry"),
    Instruction("S", "SUB", VALUE, "ACC = ACC - v; sets the carry if it borrowed"),
    Instruction("a", "ADC", VALUE, "ACC = ACC + v + carry"),
    Instruction("s", "SBC", VALUE, "ACC = ACC - v - carry"),
    Instruction("m", "MUL", VALUE, "ACC = ACC * v, the low bits"),
    Instruction("N", "AND", VALUE, "ACC = ACC and v"),
    Instruction("O", "OR", VALUE, "ACC = ACC or v"),
    Instruction("X", "XOR", VALUE, "ACC = ACC xor v"),
    Instruction("C", "CMP", VALUE, "compare ACC with v, for the branches"),
    Instruction("<", "SHL", NONE, "shift left; the bit that falls out is the carry"),
    Instruction(">", "SHR", NONE, "shift right; the bit that falls out is the carry"),
    Instruction("U", "TAX", NONE, "X = ACC"),
    Instruction("V", "TXA", NONE, "ACC = X"),
    Instruction("i", "INX", NONE, "X = X + 1"),
    Instruction("d", "DEX", NONE, "X = X - 1"),
    Instruction("t", "TAY", NONE, "Y = ACC"),
    Instruction("u", "TYA", NONE, "ACC = Y"),
    Instruction("y", "ADY", VALUE, "Y = Y + v"),
    Instruction("p", "PUSH", NONE, "push ACC"),
    Instruction("q", "POP", NONE, "pop into ACC; popping nothing is an error"),
    Instruction("P", "JMP", TARGET, "jump"),
    Instruction("B", "BEQ", TARGET, "jump if ACC was equal"),
    Instruction("Q", "BNE", TARGET, "jump if ACC was not equal"),
    Instruction("G", "BGE", TARGET, "jump if ACC was at least v"),
    Instruction("H", "BLT", TARGET, "jump if ACC was below v"),
    Instruction("Y", "BCS", TARGET, "jump if the carry is set"),
    Instruction("W", "JMPX", NONE, "jump to instruction X"),
    Instruction("K", "CALL", ABSOLUTE, "push the return address and jump"),
    Instruction("R", "RET", NONE, "return; with nothing to return to, halt"),
    Instruction("Z", "HLT", NONE, "halt"),
    Instruction("?", "IN", NONE, "ACC = the next input word; the carry says there was none"),
    Instruction(".", "OUT", NONE, "write ACC to the output"),
    Instruction("&", "PRINT", SYMBOL, "write one symbol to the output; / is a new line"),
    Instruction("r", "TGET", NONE, "ACC = the data tape's cell, 0 or 1"),
    Instruction("v", "TPUT", NONE, "the data tape's cell = the low bit of ACC"),
    Instruction("]", "TRIGHT", NONE, "move the data tape's head right"),
    Instruction("[", "TLEFT", NONE, "move it left; the carry says it was already at the end"),
    Instruction("e", "EMIT", SYMBOL, "write a symbol on the code tape"),
    Instruction("w", "EMITOP", SYMBOL, "write a symbol and # on the code tape"),
    Instruction("b", "EMITW", NONE, "write ACC and # on the code tape"),
    Instruction("l", "LOAD", ABSOLUTE, "replace the program from there on with the code tape, and go there"),
    Instruction("L", "", ADDRESS, "ACC = RAM[a]", legacy=True),
    Instruction("D", "", NONE, "ACC = RAM[X]", legacy=True),
    Instruction("E", "", NONE, "RAM[X] = ACC", legacy=True),
    Instruction("M", "", DIGIT, "skip d instructions", legacy=True),
    Instruction("J", "", DIGIT, "skip d instructions if ACC was at least v", legacy=True),
]

BY_NAME = {i.name: i for i in INSTRUCTIONS if i.name}
BY_SYMBOL = {i.symbol: i for i in INSTRUCTIONS}
OPCODES = "".join(BY_SYMBOL)

DIGITS = "0123456789"
PRINTABLE = DIGITS + "ABCDEFGHIJKLMNOPQRSTUVWXYZ" + ".:-+*%=@/x"
# every symbol that can stand between an instruction's two #s
OPERAND_SYMBOLS = "".join(dict.fromkeys(PRINTABLE + "y" + OPCODES))


def of_kind(*kinds):
    return "".join(i.symbol for i in INSTRUCTIONS if i.operand in kinds)
