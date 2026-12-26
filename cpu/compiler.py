"""A compiler for a small C-like language. docs/language.md describes it.

It reads the source once and writes assembly as it goes. Expressions become small tuples first:

    ("num", 5)  ("var", "x")  ("address", "a")  ("label", "END")  ("text", "hi")
    ("memory", address)  ("binary", op, left, right)  ("not", e)  ("choose", test, a, b)
    ("assign", place, value)  ("postfix", assign, op)  ("call", name, arguments)

Every expression leaves its value in ACC. Local variables are in RAM from the Y register up,
global ones have fixed addresses, and unfinished values wait on the stack.
"""
import re

from .isa import PRINTABLE

TOKEN = re.compile(r"""
    (?P<skip>\s+ | //[^\n]* | /\*.*?\*/)
  | (?P<number>0x[0-9a-fA-F]+ | \d+)
  | (?P<character>'(?:\\.|[^'])')
  | (?P<text>"(?:\\.|[^"])*")
  | (?P<name>[A-Za-z_]\w*)
  | (?P<operator><<= | >>= | \+\+ | -- | && | \|\| | [-+*/%&|^=!<>]= | << | >> | [-+*/%&|^~!<>=(){}\[\],;?:])
""", re.VERBOSE | re.DOTALL)
ESCAPES = {"n": "\n", "0": "\0", "\\": "\\", "'": "'", '"': '"'}

LEVELS = [["||"], ["&&"], ["|"], ["^"], ["&"], ["==", "!="], ["<", ">", "<=", ">="], ["<<", ">>"], ["+", "-"], ["*", "/", "%"]]
ASSIGNMENTS = ["=", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<=", ">>="]
DIRECT = {"+": "ADD", "-": "SUB", "&": "AND", "|": "OR", "^": "XOR", "*": "MUL"}
FOLD = {
    "+": lambda a, b: a + b, "-": lambda a, b: a - b, "*": lambda a, b: a * b, "/": lambda a, b: a // b, "%": lambda a, b: a % b,
    "&": lambda a, b: a & b, "|": lambda a, b: a | b, "^": lambda a, b: a ^ b, "<<": lambda a, b: a << min(b, 99),
    ">>": lambda a, b: a >> b,
    "==": lambda a, b: a == b, "!=": lambda a, b: a != b, "<": lambda a, b: a < b, ">": lambda a, b: a > b,
    "<=": lambda a, b: a <= b, ">=": lambda a, b: a >= b, "&&": lambda a, b: bool(a and b), "||": lambda a, b: bool(a or b),
}
TYPES = ("word", "int", "void")
KEYWORDS = {*TYPES, "const", "if", "else", "while", "for", "break", "continue", "return"}

DIVIDE = """\
divide:                         ; DIVN / DIVD: the answer in DIVN and ACC, the remainder in DIVR
        LDA #0
        STA DIVR
        LDA #{width}
        STA DIVI
div1:   LDA DIVN
        SHL
        STA DIVN
        LDA DIVR
        ADC DIVR
        BCS div2
        CMP DIVD
        BLT div3
div2:   SUB DIVD
        STA DIVR
        LDA DIVN
        ADD #1
        STA DIVN
        JMP div4
div3:   STA DIVR
div4:   LDA DIVI
        SUB #1
        STA DIVI
        CMP #0
        BNE div1
        LDA DIVN
        RET"""


class CompileError(Exception):
    pass


def compile_source(source):
    """C-like source in, assembly out."""
    return Compiler(source).program()


def compile_with_lines(source):
    """The assembly, and for each of its lines the source line it came from, or 0 for the runtime."""
    compiler = Compiler(source)
    return compiler.program(), compiler.origins


def unescape(literal):
    return re.sub(r"\\(.)", lambda m: ESCAPES.get(m[1], m[1]), literal[1:-1], flags=re.DOTALL)


def tokens(source):
    found, at, line = [], 0, 1
    while at < len(source):
        match = TOKEN.match(source, at)
        if not match:
            raise CompileError(f"line {line}: cannot read {source[at:at + 10]!r}")
        if match.lastgroup != "skip":
            found.append((match.lastgroup, match[0], line))
        line += match[0].count("\n")
        at = match.end()
    return found + [("end", "the end of the file", line)]


class Parser:
    """Tokens and expressions."""

    def __init__(self, source):
        self.width = 16
        if match := re.search(r"^#width (\d+)[ \t]*$", source, re.MULTILINE):
            self.width = int(match[1])
        self.mask = (1 << self.width) - 1
        self.tokens = tokens(re.sub(r"^#width.*$", "", source, flags=re.MULTILINE))
        self.position = 0
        self.constants = {"EOF": self.mask}

    def error(self, message):
        raise CompileError(f"line {self.tokens[self.position][2]}: {message}")

    def at(self, *values):
        kind, value, _ = self.tokens[self.position]
        return kind in ("operator", "name") and value in values

    def take(self):
        self.position += 1
        return self.tokens[self.position - 1]

    def accept(self, *values):
        if self.at(*values):
            return self.take()[1]
        return None

    def expect(self, value):
        if not self.accept(value):
            self.error(f"expected {value!r}, found {self.tokens[self.position][1]!r}")

    def name(self):
        kind, value, _ = self.tokens[self.position]
        if kind != "name" or value in KEYWORDS:
            self.error(f"expected a name, found {value!r}")
        return self.take()[1]

    def constant(self):
        value = self.fold(self.conditional())
        if value[0] != "num":
            self.error("this has to be a constant")
        return value[1]

    def expression(self):
        place = self.conditional()
        operator = self.accept(*ASSIGNMENTS)
        if not operator:
            return place
        value = self.expression()
        if operator != "=":
            value = ("binary", operator[:-1], self.readable_twice(place), value)
        return self.assignment(place, value)

    def assignment(self, place, value):
        if place[0] not in ("var", "memory"):
            self.error("cannot assign to this")
        return ("assign", place, value)

    def readable_twice(self, e):
        """x += 1 reads x twice, so reading it must not change anything."""
        if e[0] in ("assign", "call", "postfix"):
            self.error("write this out in full: its left side does something each time it is read")
        for part in e:
            if isinstance(part, tuple):
                self.readable_twice(part)
        return e

    def conditional(self):
        test = self.binary(0)
        if not self.accept("?"):
            return test
        first = self.expression()
        self.expect(":")
        return ("choose", test, first, self.conditional())

    def binary(self, level):
        if level == len(LEVELS):
            return self.unary()
        left = self.binary(level + 1)
        while operator := self.accept(*LEVELS[level]):
            left = ("binary", operator, left, self.binary(level + 1))
        return left

    def unary(self):
        operator = self.accept("-", "~", "!", "*", "&", "++", "--")
        if operator is None:
            return self.postfix()
        e = self.unary()
        if operator == "-":
            return ("binary", "-", ("num", 0), e)
        if operator == "~":
            return ("binary", "^", e, ("num", self.mask))
        if operator == "!":
            return ("not", e)
        if operator == "*":
            return ("memory", e)
        if operator == "&":
            if e[0] == "memory":
                return e[1]
            if e[0] != "var":
                self.error("this has no address")
            return ("address", e[1])
        return self.assignment(e, ("binary", operator[0], self.readable_twice(e), ("num", 1)))

    def postfix(self):
        e = self.primary()
        while True:
            if self.accept("["):
                e = ("memory", ("binary", "+", e, self.expression()))
                self.expect("]")
            elif operator := self.accept("++", "--"):
                e = ("postfix", self.assignment(e, ("binary", operator[0], self.readable_twice(e), ("num", 1))), operator[0])
            else:
                return e

    def primary(self):
        kind, value, _ = self.tokens[self.position]
        if kind == "number":
            self.take()
            return ("num", int(value, 0) & self.mask)
        if kind == "character":
            self.take()
            return ("num", ord(unescape(value)) & self.mask)
        if kind == "text":
            self.take()
            return ("text", unescape(value))
        if self.accept("("):
            e = self.expression()
            self.expect(")")
            return e
        name = self.name()
        if self.accept("("):
            arguments = []
            while not self.accept(")"):
                arguments.append(self.expression())
                if not self.at(")"):
                    self.expect(",")
            return ("call", name, arguments)
        if name in self.constants:
            return ("num", self.constants[name])
        if name == "CODE":
            return ("label", "END")
        return ("address" if self.find(name)[1] else "var", name)

    def fold(self, e):
        """Work out what is already known."""
        if e[0] == "memory":
            return ("memory", self.fold(e[1]))
        if e[0] == "binary":
            _, operator, left, right = e
            left, right = self.fold(left), self.fold(right)
            if left[0] == right[0] == "num" and not (operator in "/%" and right[1] == 0):
                return ("num", int(FOLD[operator](left[1], right[1])) & self.mask)
            return ("binary", operator, left, right)
        return e


class Compiler(Parser):
    """Statements, and the code for everything."""

    def __init__(self, source):
        super().__init__(source)
        self.out = []
        self.line, self.lines = 0, []  # the source line being compiled, and the one behind each line of out
        self.label_count = 0
        self.globals = {}  # name: (assembly name, is it an array)
        self.declarations, self.initial = [], []
        self.functions = {}  # name: how many parameters
        self.calls = []  # checked when every function is known
        self.uses = set()  # parts of the runtime
        self.scopes, self.loops = [], []
        self.wanted = True  # is the value of this expression used?

    # --- writing assembly

    def emit(self, instruction, operand=""):
        self.write(f"        {instruction} {operand}".rstrip())

    def write(self, line):
        self.out.append(line)
        self.lines.append(self.line)

    def new_label(self):
        self.label_count += 1
        return f"L{self.label_count}"

    def label(self, label):
        self.write(f"{label}:")

    # --- names

    def find(self, name):
        for scope in reversed(self.scopes):
            if name in scope:
                return scope[name]
        if name not in self.globals:
            self.position -= 1
            self.error(f"{name} is not declared")
        return self.globals[name]

    def place_of(self, name):
        return self.find(name)[0]

    def declare_local(self, name, words=1, array=False):
        if name in self.scopes[-1]:
            self.error(f"{name} is declared twice")
        self.scopes[-1][name] = (f"Y+{self.in_use}", array)
        self.in_use += words
        self.frame = max(self.frame, self.in_use)

    # --- expressions

    def operand(self, e):
        """The operand for a value the CPU can fetch by itself, or None."""
        if e[0] == "num":
            return f"#{e[1]}"
        if e[0] == "label":
            return f"#{e[1]}"
        if e[0] == "var":
            return self.place_of(e[1])
        if e[0] == "address" and not self.place_of(e[1]).startswith("Y+"):
            return "#" + self.place_of(e[1])
        if e[0] == "memory":  # a known element of a local array
            address = self.fold(e[1])
            if address[:2] == ("binary", "+") and address[2][0] == "address" and address[3][0] == "num":
                place = self.place_of(address[2][1])
                if place.startswith("Y+"):
                    return f"Y+{int(place[2:]) + address[3][1]}"
        return None

    def both(self, left, right):
        """Leave the left value in ACC, and return the operand that is the right one."""
        self.value(left)
        if place := self.operand(right):
            return place
        self.emit("PUSH")
        self.value(right)
        self.emit("STA", "T")
        self.emit("POP")
        return "T"

    def value(self, e):
        """Code that leaves e in ACC."""
        e = self.fold(e)
        if place := self.operand(e):
            self.emit("LDA", place)
        else:
            getattr(self, "value_" + e[0])(*e[1:])

    def used(self, e):
        """value(), for a part whose value is needed even when the whole is not"""
        wanted, self.wanted = self.wanted, True
        self.value(e)
        self.wanted = wanted

    def unused(self, e):
        self.wanted = False
        self.value(e)
        self.wanted = True

    def value_text(self, _):
        self.error("text can only go to say or print")

    def value_address(self, name):
        self.emit("TYA")
        self.emit("ADD", "#" + self.place_of(name)[2:])

    def value_memory(self, address):
        self.value(address)
        self.emit("TAX")
        self.emit("LDA", "*X")

    def value_assign(self, place, value):
        value = self.fold(value)
        if target := self.operand(place):
            self.used(value)
            self.emit("STA", target)
            return
        self.used(place[1])
        if simple := self.operand(value):
            self.emit("TAX")
            self.emit("LDA", simple)
        else:
            self.emit("PUSH")
            self.used(value)
            self.emit("STA", "T")
            self.emit("POP")
            self.emit("TAX")
            self.emit("LDA", "T")
        self.emit("STA", "*X")

    def value_postfix(self, assignment, operator):
        self.value(assignment)
        if self.wanted:  # the value from before
            self.emit("SUB" if operator == "+" else "ADD", "#1")

    def value_choose(self, test, first, second):
        other, done = self.new_label(), self.new_label()
        self.unless(test, other)
        self.value(first)
        self.emit("JMP", done)
        self.label(other)
        self.value(second)
        self.label(done)

    def value_not(self, e):
        self.truth(("not", e))

    def truth(self, e):
        no, done = self.new_label(), self.new_label()
        self.unless(e, no)
        self.emit("LDA", "#1")
        self.emit("JMP", done)
        self.label(no)
        self.emit("LDA", "#0")
        self.label(done)

    def value_binary(self, operator, left, right):
        if operator in DIRECT:
            if operator != "-" and self.operand(left) and not self.operand(right):
                left, right = right, left
            self.emit(DIRECT[operator], self.both(left, right))
        elif operator in ("/", "%"):
            self.uses.add("divide")
            divisor = self.both(left, right)
            self.emit("STA", "DIVN")
            self.emit("LDA", divisor)
            self.emit("STA", "DIVD")
            self.emit("CALL", "divide")
            if operator == "%":
                self.emit("LDA", "DIVR")
        elif operator in ("<<", ">>"):
            self.shift("SHL" if operator == "<<" else "SHR", left, right)
        else:
            self.truth(("binary", operator, left, right))

    def shift(self, instruction, left, right):
        if right[0] == "num":
            self.value(left)
            for _ in range(min(right[1], self.width)):
                self.emit(instruction)
            return
        count = self.both(left, right)
        again, done = self.new_label(), self.new_label()
        self.emit("STA", "S")
        self.emit("LDA", count)
        self.emit("STA", "T")
        self.label(again)
        self.emit("LDA", "T")
        self.emit("CMP", "#0")
        self.emit("BEQ", done)
        self.emit("SUB", "#1")
        self.emit("STA", "T")
        self.emit("LDA", "S")
        self.emit(instruction)
        self.emit("STA", "S")
        self.emit("JMP", again)
        self.label(done)
        self.emit("LDA", "S")

    def unless(self, e, label):
        """Go to the label if e is 0."""
        e = self.fold(e)
        operator = e[1] if e[0] == "binary" else None
        if e[0] == "not":
            yes = self.new_label()
            self.unless(e[1], yes)
            self.emit("JMP", label)
            self.label(yes)
        elif operator == "&&":
            self.unless(e[2], label)
            self.unless(e[3], label)
        elif operator == "||":
            second, yes = self.new_label(), self.new_label()
            self.unless(e[2], second)
            self.emit("JMP", yes)
            self.label(second)
            self.unless(e[3], label)
            self.label(yes)
        elif operator in ("==", "!=", "<", ">=", ">", "<="):
            left, right = e[2:]
            if operator in (">", "<="):
                operator, left, right = {">": "<", "<=": ">="}[operator], right, left
            self.emit("CMP", self.both(left, right))
            self.emit({"==": "BNE", "!=": "BEQ", "<": "BGE", ">=": "BLT"}[operator], label)
        else:
            self.used(e)
            self.emit("CMP", "#0")
            self.emit("BEQ", label)

    # --- calls

    BUILT_IN = {"in": 0, "out": 1, "say": 1, "print": 1, "halt": 0, "run": 0, "emit": 1, "emitop": 1, "emitw": 1,
                "tape_get": 0, "tape_put": 1, "tape_left": 0, "tape_right": 0}
    ONE_INSTRUCTION = {"out": "OUT", "halt": "HLT", "emitw": "EMITW", "tape_get": "TGET", "tape_put": "TPUT", "tape_right": "TRIGHT"}

    def value_call(self, name, arguments):
        if name not in self.BUILT_IN:
            self.call(name, arguments)
            return
        if len(arguments) != self.BUILT_IN[name]:
            self.error(f"{name} takes {self.BUILT_IN[name]} arguments, not {len(arguments)}")
        if name in self.ONE_INSTRUCTION:
            for argument in arguments:
                self.used(argument)
            self.emit(self.ONE_INSTRUCTION[name])
        elif name in ("say", "print"):
            if arguments[0][0] != "text":
                self.error(f'{name} takes text, like {name}("HI")')
            getattr(self, name)(arguments[0][1])
        elif name in ("emit", "emitop"):
            if arguments[0][0] != "num":
                self.error(f"{name} takes one symbol, like {name}('A')")
            self.emit(name.upper(), chr(arguments[0][1]))
        elif name == "in":
            none, done = self.new_label(), self.new_label()
            self.emit("IN")
            self.emit("BCS", none)
            self.emit("JMP", done)
            self.label(none)
            self.emit("LDA", f"#{self.mask}")
            self.label(done)
        elif name == "tape_left":
            self.emit("TLEFT")
            if self.wanted:
                self.emit("LDA", "#0")
                self.emit("ADC", "#0")
        elif name == "run":
            self.uses.add("run")
            self.emit("CALL", "loaded")

    def say(self, text):
        before = None
        for character in text:
            if character != before:
                self.emit("LDA", f"#{ord(character)}")
            self.emit("OUT")
            before = character

    def print(self, text):
        for character in text.replace("\n", "/"):
            if character not in PRINTABLE:
                self.error(f"print has no symbol for {character!r}; say can write any letter")
            self.emit("PRINT", character)

    def call(self, name, arguments):
        """Arguments go just above this function's frame, which is where the next one's begins."""
        if name not in self.functions:
            self.error(f"there is no function {name}")
        self.calls.append((name, len(arguments), self.tokens[self.position][2]))
        self.most_arguments = max(self.most_arguments, len(arguments))
        here = self.function
        if len(arguments) == 1:
            self.used(arguments[0])
            self.emit("STA", f"Y+ARG_{here}_0")
        else:
            for argument in arguments:
                self.used(argument)
                self.emit("PUSH")
            for i in reversed(range(len(arguments))):
                self.emit("POP")
                self.emit("STA", f"Y+ARG_{here}_{i}")
        self.emit("ADY", f"#FRAME_{here}")
        self.emit("CALL", f"f_{name}")
        self.emit("ADY", f"#BACK_{here}")

    # --- statements

    def block(self):
        self.scopes.append({})
        in_use = self.in_use
        while not self.accept("}"):
            self.statement()
        self.scopes.pop()
        self.in_use = in_use  # the next block can have the room

    def statement(self):
        before, self.line = self.line, self.tokens[self.position][2]
        self.one_statement()
        self.line = before

    def one_statement(self):
        if self.accept(";"):
            return
        if self.accept("{"):
            self.block()
        elif self.accept("word", "int"):
            self.local_variables()
        elif self.accept("if"):
            self.if_statement()
        elif self.accept("while"):
            self.while_statement()
        elif self.accept("for"):
            self.for_statement()
        elif kind := self.accept("break", "continue"):
            if not self.loops:
                self.error(f"{kind} is not in a loop")
            self.emit("JMP", self.loops[-1][kind])
            self.expect(";")
        elif self.accept("return"):
            if not self.at(";"):
                self.value(self.expression())
            self.emit("RET")
            self.expect(";")
        else:
            self.unused(self.expression())
            self.expect(";")

    def local_variables(self):
        while True:
            name = self.name()
            if self.accept("["):
                self.declare_local(name, self.constant(), array=True)
                self.expect("]")
            else:
                value = self.expression() if self.accept("=") else None
                self.declare_local(name)
                if value:
                    self.unused(("assign", ("var", name), value))
            if not self.accept(","):
                break
        self.expect(";")

    def test(self):
        self.expect("(")
        e = self.expression()
        self.expect(")")
        return e

    def if_statement(self):
        no = self.new_label()
        self.unless(self.test(), no)
        self.statement()
        if self.accept("else"):
            done = self.new_label()
            self.emit("JMP", done)
            self.label(no)
            self.statement()
            self.label(done)
        else:
            self.label(no)

    def loop(self, done, again):
        self.loops.append({"break": done, "continue": again})
        self.statement()
        self.loops.pop()

    def while_statement(self):
        again, done = self.new_label(), self.new_label()
        self.label(again)
        test = self.fold(self.test())
        if test[0] != "num" or test[1] == 0:
            self.unless(test, done)
        self.loop(done, again)
        self.emit("JMP", again)
        self.label(done)

    def for_statement(self):
        self.expect("(")
        self.scopes.append({})
        in_use = self.in_use
        if self.accept("word", "int"):
            self.local_variables()
        elif not self.accept(";"):
            self.unused(self.expression())
            self.expect(";")
        test_label, done, again = self.new_label(), self.new_label(), self.new_label()
        self.label(test_label)
        if not self.at(";"):
            self.unless(self.expression(), done)
        self.expect(";")
        step = None if self.at(")") else self.expression()
        self.expect(")")
        self.loop(done, again)
        self.label(again)
        if step:
            self.unused(step)
        self.emit("JMP", test_label)
        self.label(done)
        self.scopes.pop()
        self.in_use = in_use

    # --- the whole program

    def program(self):
        # function names first, so that functions can call each other in any order
        for (_, first, _), (kind, name, _), (_, bracket, _) in zip(self.tokens, self.tokens[1:], self.tokens[2:]):
            if first in TYPES and kind == "name" and bracket == "(":
                if name in self.BUILT_IN:
                    raise CompileError(f"{name} is built in: call the function something else")
                self.functions[name] = None
        while self.tokens[self.position][0] != "end":
            if self.accept("const"):
                name = self.name()
                self.expect("=")
                self.constants[name] = self.constant()
                self.expect(";")
                continue
            if not self.accept(*TYPES):
                self.error(f"expected a declaration, found {self.tokens[self.position][1]!r}")
            name = self.name()
            if self.accept("("):
                self.define(name)
            else:
                self.global_variables(name)
        for name, count, line in self.calls:
            if self.functions[name] != count:
                raise CompileError(f"line {line}: {name} takes {self.functions[name]} arguments, not {count}")
        if self.functions.get("main") != 0:
            raise CompileError("there has to be a function main, with no arguments")
        opening = self.opening()
        self.origins = [line for _, line in opening] + self.lines
        return "\n".join([text for text, _ in opening] + self.out) + "\n"

    def define(self, name):
        if self.functions[name] is not None:
            self.error(f"{name} is defined twice")
        self.function, self.line = name, self.tokens[self.position][2]
        self.scopes = [{}]
        self.in_use = self.frame = self.most_arguments = 0
        parameters = 0
        while not self.accept(")"):
            if self.accept("void"):
                continue
            if not self.accept("word", "int"):
                self.error("expected word and a name")
            self.declare_local(self.name())
            parameters += 1
            if not self.at(")"):
                self.expect(",")
        self.functions[name] = parameters
        self.label(f"f_{name}")
        self.expect("{")
        self.block()
        self.line = self.tokens[self.position - 1][2]
        if self.out[-1].strip() != "RET":
            self.emit("RET")
        self.scopes = []
        self.declarations += [f".equ FRAME_{name} {self.frame}", f".equ BACK_{name} {-self.frame}"]
        self.declarations += [f".equ ARG_{name}_{i} {self.frame + i}" for i in range(self.most_arguments)]

    def global_variables(self, name):
        while True:
            line = self.tokens[self.position - 1][2]
            if name in self.globals:
                self.error(f"{name} is declared twice")
            place = "g_" + name
            if self.accept("["):
                size = None if self.at("]") else self.constant()
                self.expect("]")
                values = self.initial_values() if self.accept("=") else []
                self.globals[name] = (place, True)
                self.declarations.append(f".array {place} {size or len(values)}")
                self.initial += [(place, i, v, line) for i, v in enumerate(values) if v]
            else:
                value = self.constant() if self.accept("=") else 0
                self.globals[name] = (place, False)
                self.declarations.append(f".var {place}")
                if value:
                    self.initial.append((place, None, value, line))
            if not self.accept(","):
                break
            name = self.name()
        self.expect(";")

    def initial_values(self):
        if self.tokens[self.position][0] == "text":
            return [ord(c) for c in unescape(self.take()[1])] + [0]
        values = []
        self.expect("{")
        while not self.accept("}"):
            values.append(self.constant())
            if not self.at("}"):
                self.expect(",")
        return values

    def opening(self):
        """Declarations, the globals' first values, the call of main, and the runtime, each with its source line."""
        lines = [f".width {self.width}", ".var T S"]
        if "divide" in self.uses:
            lines.append(".var DIVN DIVD DIVR DIVI")
        lines = [(text, 0) for text in lines + self.declarations + [".var FRAMES"]]
        next_element = None
        for place, i, value, line in self.initial:
            if i is None:
                lines += [(f"        LDA #{value}", line), (f"        STA {place}", line)]
                continue
            if (place, i) != next_element:
                lines += [(f"        LDA #{place}", line), (f"        ADD #{i}", line), ("        TAX", line)]
            lines += [(f"        LDA #{value}", line), ("        STA *X", line), ("        INX", line)]
            next_element = (place, i + 1)
        runtime = ["        ADY #FRAMES", "        CALL f_main", "        HLT"]
        if "divide" in self.uses:
            runtime += DIVIDE.format(width=self.width).split("\n")
        if "run" in self.uses:
            runtime.append("loaded: LOAD END")
        return lines + [(text, 0) for text in runtime]
