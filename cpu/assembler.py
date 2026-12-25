"""The assembler: from readable instructions to the word the machine reads on its first tape."""
import re
from dataclasses import dataclass, field

from .isa import ABSOLUTE, ADDRESS, BY_NAME, NONE, OPERAND_SYMBOLS, PRINTABLE, SYMBOL, TARGET


class AssemblyError(Exception):
    pass


@dataclass
class Program:
    width: int
    seed: int
    code: list  # of (opcode, operand)
    data: list = field(default_factory=list)  # input that comes with the program

    def word(self, inputs=()):
        """What to put on the machine's first tape."""
        code = "".join(f"{opcode}#{operand}#" for opcode, operand in self.code)
        data = ";".join(format(n, "b") for n in [*self.data, *inputs])
        return f"^f#{self.seed:0{self.width}b}#{code}!{data}"


def assemble(source):
    return _Assembler(source).program()


class _Assembler:
    def __init__(self, source):
        self.width, self.seed, self.data = 8, 0, []
        self.names, self.labels = {}, {}
        self.next_address = 0
        self.lines = []  # (line number, instruction, operand text)
        for number, line in enumerate(source.splitlines(), 1):
            try:
                self.read(number, line)
            except (KeyError, ValueError) as error:
                raise AssemblyError(f"line {number}: {line.strip()}: {self.explain(error)}") from None

    @staticmethod
    def explain(error):
        return f"{error.args[0]} is not defined" if isinstance(error, KeyError) else str(error)

    def read(self, number, line):
        line = re.sub(r"('.')|;.*", lambda m: m[1] or "", line).strip()
        while label := re.match(r"([A-Za-z_]\w*):\s*", line):
            if label[1] in self.labels:
                raise ValueError(f"the label {label[1]} is used twice")
            self.labels[label[1]] = len(self.lines)
            line = line[label.end():]
        if not line:
            return
        name, _, rest = line.partition(" ")
        name, rest = name.upper(), rest.strip()
        if name.startswith("."):
            self.directive(name, rest.split())
        elif name in BY_NAME:
            self.lines.append((number, BY_NAME[name], rest))
        else:
            raise ValueError(f"there is no instruction {name}")

    def directive(self, name, args):
        if name == ".WIDTH":
            self.width = self.number(args[0])
        elif name == ".SEED":
            self.seed = self.number(args[0])
        elif name == ".INPUT":
            self.data += [self.number(a) for a in args]
        elif name == ".EQU":
            self.names[args[0]] = self.number(args[1])
        elif name == ".VAR":
            for variable in args:
                self.reserve(variable, 1)
        elif name == ".ARRAY":
            self.reserve(args[0], self.number(args[1]))
        else:
            raise ValueError(f"there is no directive {name.lower()}")

    def reserve(self, name, words):
        self.names[name] = self.next_address
        self.next_address += words

    def number(self, text):
        if text in self.names:
            return self.names[text]
        if text in self.labels:
            return self.labels[text]
        if re.fullmatch(r"'.'", text):
            return ord(text[1])
        if re.fullmatch(r"-?(0[xX][0-9a-fA-F]+|\d+)", text):
            return int(text, 0)
        raise KeyError(text or "the operand")

    def program(self):
        self.labels.setdefault("END", len(self.lines))
        code = []
        for index, (number, instruction, text) in enumerate(self.lines):
            try:
                code.append((instruction.symbol, self.operand(instruction, text, index)))
            except (KeyError, ValueError) as error:
                raise AssemblyError(f"line {number}: {instruction.name} {text}: {self.explain(error)}") from None
        return Program(self.width, self.seed, code, self.data)

    def operand(self, instruction, text, index):
        kind = instruction.operand
        if kind == NONE:
            if text:
                raise ValueError("takes no operand")
            return "0"
        if kind == SYMBOL:
            symbol = text.strip("'").replace("\\n", "/")
            allowed = PRINTABLE if instruction.name == "PRINT" else OPERAND_SYMBOLS
            if len(symbol) != 1 or symbol not in allowed:
                raise ValueError("needs one symbol the tape can hold")
            return symbol
        if kind in (TARGET, ABSOLUTE):
            if text not in self.labels:
                raise KeyError(text or "the label")
            target = self.labels[text]
            if kind == ABSOLUTE or target < abs(target - index) / 2:
                return format(target, "b")  # an absolute jump starts from the beginning of the program
            return f"+{target - index - 1:b}" if target > index else f"-{index - target:b}"
        return self.value(text, kind)

    def value(self, text, kind):
        mask = (1 << self.width) - 1
        upper = text.upper()
        if upper == "*X":
            return "*"
        if upper.startswith("Y+"):
            return f"y{self.number(text[2:]) & mask:b}"
        if text.startswith("#") or upper == "X":
            if kind == ADDRESS:
                raise ValueError("needs somewhere in RAM")
            if upper == "X":
                return "x"
            n = self.number(text[1:])
            if not -(mask + 1) // 2 <= n <= mask:
                raise ValueError(f"does not fit in {self.width} bits")
            return format(n & mask, "b")
        address = format(self.number(text), "b")
        return address if kind == ADDRESS else "@" + address
