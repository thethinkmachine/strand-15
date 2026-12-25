"""What the machine should do, one instruction at a time: the reference the machine is tested against."""
import re
from dataclasses import dataclass, field

from .isa import ABSOLUTE, ADDRESS, BY_SYMBOL, DIGIT, NONE, SYMBOL, TARGET, VALUE

HALTED, STUCK, LIMIT, BAD_CODE = "halted", "stuck", "limit", "bad code"

OPERAND_PATTERN = {
    NONE: r"\d*", VALUE: r"[01]+|@[01]+|y[01]+|x|\*", ADDRESS: r"[01]+|y[01]+|\*",
    TARGET: r"[+-]?[01]+", ABSOLUTE: r"[01]+", DIGIT: r"\d", SYMBOL: r".",
}


def well_formed(opcode, operand):
    return opcode in BY_SYMBOL and re.fullmatch(OPERAND_PATTERN[BY_SYMBOL[opcode].operand], operand) is not None


@dataclass
class State:
    acc: int
    order: str  # the last comparison: f above, g below, = equal
    x: int = 0
    y: int = 0
    carry: int = 0
    pc: int = 0
    ram: dict = field(default_factory=dict)
    stack: list = field(default_factory=list)
    output: str = ""
    code_tape: str = ""
    cells: dict = field(default_factory=dict)  # the data tape
    cell: int = 0
    status: str = LIMIT
    instructions: int = 0


def emulate(word, max_instructions=10**7):
    """Run a word the machine would read, and return the State it ends in."""
    program, _, data = word.partition("!")
    header, seed, *parts = program.split("#")
    code = list(zip(parts[0::2], parts[1::2]))
    inputs = [int(d, 2) for d in data.split(";")][::-1] if data else []
    width, size = len(seed), 1 << len(seed)
    s = State(acc=int(seed, 2), order=header[1])
    output, emitted = [], []

    def address(operand):
        if operand == "*":
            return s.x
        if operand[0] == "y":
            return (s.y + int(operand[1:], 2)) % size
        return int(operand, 2)

    def value(operand):
        if operand == "x":
            return s.x
        if operand[0] in "*@y":
            return s.ram.get(address(operand.removeprefix("@")), 0)
        return int(operand, 2)

    def taken(opcode):
        return {"P": True, "B": s.order == "=", "Q": s.order != "=", "G": s.order != "g",
                "H": s.order == "g", "Y": s.carry == 1}[opcode]

    def finish(status):
        s.status, s.output, s.code_tape = status, "".join(output), "".join(emitted)
        return s

    while s.instructions < max_instructions:
        if s.pc >= len(code):
            return finish(HALTED)
        op, operand = code[s.pc]
        s.pc += 1
        s.instructions += 1
        kind = BY_SYMBOL[op].operand
        if kind == VALUE:
            v = value(operand)
            if op in "Aa":
                total = s.acc + v + (s.carry if op == "a" else 0)
                s.acc, s.carry = total % size, total >> width
            elif op in "Ss":
                total = s.acc - v - (s.carry if op == "s" else 0)
                s.acc, s.carry = total % size, int(total < 0)
            elif op == "C":
                s.order = "f" if s.acc > v else "g" if s.acc < v else "="
            elif op == "y":
                s.y = (s.y + v) % size
            else:
                s.acc = {"I": v, "N": s.acc & v, "O": s.acc | v, "X": s.acc ^ v, "m": s.acc * v % size}[op]
        elif op == "T":
            s.ram[address(operand)] = s.acc
        elif op == "L":
            s.acc = s.ram.get(address(operand), 0)
        elif kind == TARGET:
            if taken(op):
                n = int(operand.lstrip("+-"), 2)
                s.pc = s.pc + n if operand[0] == "+" else s.pc - 1 - n if operand[0] == "-" else n
                if s.pc < 0:
                    return finish(STUCK)
        elif kind == DIGIT:
            if op == "M" or s.order != "g":
                s.pc += int(operand)
        elif op == "K":
            s.stack.append(s.pc)
            s.pc = int(operand, 2)
        elif op == "l":
            s.pc = int(operand, 2)
            if s.pc > len(code):
                return finish(HALTED)  # like any jump past the end
            tokens, emitted = "".join(emitted).split("#"), []
            new = list(zip(tokens[0::2], tokens[1::2]))
            if tokens[-1] or len(tokens) % 2 == 0 or not all(well_formed(*i) for i in new):
                return finish(BAD_CODE)
            code[s.pc:] = new
        elif op == "&":
            output.append(operand)
        elif op in "ew":
            emitted.append(operand + ("#" if op == "w" else ""))
        elif op == "Z":
            return finish(HALTED)
        elif op == "R":
            if not s.stack:
                return finish(HALTED)
            s.pc = s.stack.pop()
        elif op == "q":
            if not s.stack:
                return finish(STUCK)
            s.acc = s.stack.pop() % size
        elif op == "?":
            s.carry = int(not inputs)
            if inputs:
                s.acc = inputs.pop() % size
        elif op == "[":
            s.carry = int(s.cell == 0)
            s.cell = max(s.cell - 1, 0)
        else:
            _simple(s, op, width, size, output, emitted)
        if s.pc > len(code):
            return finish(HALTED)
    return finish(LIMIT)


def _simple(s, op, width, size, output, emitted):
    """instructions with no operand that only move data about"""
    if op == "U":
        s.x = s.acc
    elif op == "V":
        s.acc = s.x
    elif op == "t":
        s.y = s.acc
    elif op == "u":
        s.acc = s.y
    elif op == "i":
        s.x = (s.x + 1) % size
    elif op == "d":
        s.x = (s.x - 1) % size
    elif op == "D":
        s.acc = s.ram.get(s.x, 0)
    elif op == "E":
        s.ram[s.x] = s.acc
    elif op == "<":
        s.carry, s.acc = s.acc >> (width - 1), (s.acc << 1) % size
    elif op == ">":
        s.carry, s.acc = s.acc & 1, s.acc >> 1
    elif op == "p":
        s.stack.append(s.acc)
    elif op == "W":
        s.pc = s.x
    elif op == ".":
        output.append(f"{s.acc:0{width}b};")
    elif op == "b":
        emitted.append(f"{s.acc:0{width}b}#")
    elif op == "r":
        s.acc = s.cells.get(s.cell, 0)
    elif op == "v":
        s.cells[s.cell] = s.acc & 1
    elif op == "]":
        s.cells.setdefault(s.cell, 0)
        s.cell += 1
    else:
        raise ValueError(f"no instruction {op}")


def readable(output, as_text=False):
    """Output words as numbers, or as letters; printed / as new lines."""
    def show(match):
        n = int(match[1], 2)
        return chr(n) if as_text else f"{n} "

    return re.sub(r"([01]+);", show, output).replace("/", "\n")
