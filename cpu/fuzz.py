"""Random programs, to compare the machine with the emulator."""
import random

from .emulator import BAD_CODE, HALTED, LIMIT, emulate
from .isa import ABSOLUTE, ADDRESS, DIGIT, INSTRUCTIONS, NONE, PRINTABLE, SYMBOL, TARGET, VALUE, of_kind

WIDTHS = [1, 2, 3, 5, 8, 12, 16]
SAFE_TO_WRITE = "ASIOmyTL" + of_kind(NONE).replace("R", "").replace("W", "")  # for code the program writes


def random_word(rng, length=None):
    """A program in the machine's own notation, with every kind of instruction and operand."""
    width, length = rng.choice(WIDTHS), length or rng.randrange(1, 18)
    favourites = rng.sample(INSTRUCTIONS, rng.randrange(2, 12))
    code = []

    def number():
        return format(rng.choice([rng.randrange(1 << width), rng.randrange(1 << min(width, 2))]), "b")

    def place():
        return format(rng.randrange(min(rng.choice([6, 40]), 1 << width)), "b")

    def operand(kind, index):
        if kind == VALUE:
            return rng.choice([number(), number(), "x", "*", "@" + place(), "y" + number()])
        if kind == ADDRESS:
            return rng.choice([place(), place(), "*", "y" + number()])
        if kind == TARGET:
            target = rng.randrange(length + 1)
            if rng.random() < 0.3:
                return format(target, "b")
            return f"+{target - index - 1:b}" if target > index else f"-{index - target:b}"
        if kind == ABSOLUTE:
            return format(rng.randrange(length + 1), "b")
        if kind == DIGIT:
            return str(rng.randrange(10))
        return rng.choice(PRINTABLE) if kind == SYMBOL else "0"

    def write_and_load():
        """write one to three instructions a symbol at a time, and load them"""
        new = [rng.choice(SAFE_TO_WRITE) for _ in range(rng.randrange(1, 4))]
        for opcode in new:
            kind = next(i.operand for i in INSTRUCTIONS if i.symbol == opcode)
            code.append(f"w#{opcode}#")
            text = operand(kind, len(code))
            code.extend(f"e#{s}#" for s in text[:-1])
            code.append(f"w#{text[-1]}#")
        end = len(code) + 1
        code.append(f"l#{rng.choice([end, end, end + rng.randrange(3), rng.randrange(end)]):b}#")

    while len(code) < length:
        instruction = rng.choice(favourites if rng.random() < 0.8 else INSTRUCTIONS)
        if instruction.symbol in "ewl":
            write_and_load()
        else:
            code.append(f"{instruction.symbol}#{operand(instruction.operand, len(code))}#")
    inputs = ";".join(number() for _ in range(rng.randrange(4)))
    return f"^{rng.choice('fg')}#{rng.randrange(1 << width):0{width}b}#{''.join(code)}!{inputs}"


def difference(runner, word, max_instructions=120):
    """None if the machine does what the emulator does, "skipped" for endless runs, or what went wrong."""
    want = emulate(word, max_instructions)
    if want.status in (LIMIT, BAD_CODE):
        return "skipped"
    run = runner.run(word, 10**8)
    if run.status != want.status:
        return f"{run.status} in {run.state}, not {want.status}"
    if run.status != HALTED:
        return None
    got = run.registers()
    for name in ("acc", "x", "y", "order", "carry", "code_tape"):
        if got[name] != getattr(want, name):
            return f"{name} is {got[name]!r}, not {getattr(want, name)!r}"
    if run.output != want.output:
        return f"the output is {run.output!r}, not {want.output!r}"
    for address in {*got["ram"], *want.ram}:
        if got["ram"].get(address, 0) != want.ram.get(address, 0):
            return f"RAM[{address}] is {got['ram'].get(address, 0)}, not {want.ram.get(address, 0)}"
    for cell, bit in want.cells.items():
        if got["cells"][cell:cell + 1] != str(bit):
            return f"data tape cell {cell} is not {bit}"
    return None


def words(seed=1):
    rng = random.Random(seed)
    while True:
        yield random_word(rng)
