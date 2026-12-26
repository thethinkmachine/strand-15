"""Back from the machine's first tape: to assembly for any program, and to the C-like language for a compiled one.

The compiler goes over the source once and always writes the same instructions for the same expression, so its
output can be read back. A region of code is run on symbols: ACC holds an expression instead of a number, PUSH and
POP move expressions, and a comparison with a branch becomes a condition. Names, comments and the way a program was
laid out are not in the code, and several ways to write a loop compile to the same thing, so the source that comes
back is not the one that went in. It is compiled again and compared, though: decompile() returns a program with
exactly the same instructions, or raises DecompileError.
"""
import re
from collections import namedtuple

from .assembler import Program, _Assembler, assemble
from .compiler import ASSIGNMENTS, DIVIDE, KEYWORDS, LEVELS, CompileError, compile_source
from .emulator import well_formed
from .isa import ABSOLUTE, ADDRESS, BY_SYMBOL, NONE, SYMBOL, TARGET

COMPARE = {"BNE": "==", "BEQ": "!=", "BGE": "<", "BLT": ">="}
FLIPPED = {"<": ">", ">=": "<="}
ARITHMETIC = {"ADD": "+", "SUB": "-", "AND": "&", "OR": "|", "XOR": "^", "MUL": "*"}
COMMUTATIVE = "+&|^*"
LEVEL = {operator: i + 2 for i, level in enumerate(LEVELS) for operator in level}
UNARY, POSTFIX, PRIMARY = 12, 13, 14
CONDITIONS = ("==", "!=", "<", ">", "<=", ">=", "&&", "||")
# instructions that use the ACC an expression left behind
CONSUMERS = {"STA", *ARITHMETIC, "ADC", "SBC", "CMP", "SHL", "SHR", "TAX", "PUSH", "OUT", "EMITW", "TPUT"}
T, S = 0, 1
Loop = namedtuple("Loop", "done again")  # where break and continue go


class DecompileError(Exception):
    pass


# --- the word, and assembly


def read_word(word):
    """The Program in a machine word. Its inputs become the program's data."""
    word = "".join(word.split())
    program, mark, data = word.partition("!")
    header, _, rest = program.partition("#")
    seed, _, rest = rest.partition("#")
    parts = rest.split("#")
    if header != "^f" or not re.fullmatch("[01]+", seed) or not mark:
        raise DecompileError("a machine word looks like ^f#00000000#I#101#.#0#!  and this does not")
    if parts.pop() or len(parts) % 2:
        raise DecompileError("the last instruction is not complete")
    code = list(zip(parts[0::2], parts[1::2]))
    for i, (opcode, operand) in enumerate(code):
        if not well_formed(opcode, operand):
            raise DecompileError(f"instruction {i} is not one the machine has: {opcode}#{operand}#")
    if not re.fullmatch("([01]+(;[01]+)*)?", data):
        raise DecompileError("the input after ! has to be binary numbers with ; between them")
    return Program(len(seed), int(seed, 2), code, [int(n, 2) for n in data.split(";")] if data else [])


def destination(operand, index):
    """The instruction a jump goes to."""
    n = int(operand.lstrip("+-"), 2)
    return index + 1 + n if operand[0] == "+" else index - n if operand[0] == "-" else n


def instructions(program):
    """(name, operand) for each instruction: a number for a jump, text as in assembly for the rest."""
    result, size = [], 1 << program.width
    for index, (symbol, operand) in enumerate(program.code):
        does = BY_SYMBOL[symbol]
        if does.legacy:  # there is a newer instruction for each
            if symbol in "MJ":
                result.append(("JMP" if symbol == "M" else "BGE", index + 1 + int(operand)))
                continue
            name = "STA" if symbol == "E" else "LDA"
            result.append((name, "*X" if symbol in "DE" else show_operand(operand, ADDRESS, size)))
        elif does.operand in (TARGET, ABSOLUTE):
            target = destination(operand, index)
            if target < 0:
                raise DecompileError(f"instruction {index} jumps to before the program")
            result.append((does.name, target))
        else:
            text = "" if does.operand == NONE else operand if does.operand == SYMBOL else show_operand(operand, does.operand, size)
            result.append((does.name, "#-" + str(size - int(text[1:])) if does.name == "ADY" and text[0] == "#" and
                           int(text[1:]) > size // 2 else text))
    return result


def show_operand(operand, kind, size):
    if operand == "*":
        return "*X"
    if operand == "x":
        return "X"
    if operand[0] == "y":
        return f"Y+{int(operand[1:], 2) % size}"
    if operand[0] == "@" or kind == ADDRESS:
        return str(int(operand.lstrip("@"), 2))
    return f"#{int(operand, 2) % size}"


def disassemble(program):
    """Assembly for a machine word or a Program. Assembling it gives the same instructions."""
    program = read_word(program) if isinstance(program, str) else program
    code, end = instructions(program), len(program.code)
    targets = sorted({operand for _, operand in code if isinstance(operand, int) and operand < end})
    labels = {target: f"L{n}" for n, target in enumerate(targets, 1)}
    lines = [f".width {program.width}"]
    if program.seed:
        lines.append(f".seed {program.seed}")
    if program.data:
        lines.append(".input " + " ".join(map(str, program.data)))
    for index, (name, operand) in enumerate(code):
        if index in labels:
            lines.append(f"{labels[index]}:")
        if isinstance(operand, int):
            if name == "LOAD" and operand > end:
                name, operand = "HLT", ""  # loading past the end only halts
            else:
                operand = labels.get(operand, "END")
        lines.append(f"        {name} {operand}".rstrip())
    return "\n".join(lines) + "\n"


# --- expressions, as in the compiler, with ("global", address) and ("local", offset from Y) for the variables


def simple(e):
    """Can an instruction fetch this by itself?"""
    return e[0] in ("num", "global", "local", "address", "code")


def pure(e):
    """Does this only work something out?"""
    if e[0] in ("assign", "postfix", "call", "say", "print", "left"):
        return False
    return all(pure(part) for part in e if isinstance(part, tuple))


def complete(e):
    """Can this be a statement? If not, somebody wants its value."""
    return e[0] in ("assign", "say", "print", "left") or (e[0] == "call" and e[1] not in ("in", "tape_get", "tape_left"))


def walk(e):
    yield e
    for part in e:
        if isinstance(part, tuple):
            yield from walk(part)
        elif isinstance(part, list):
            for item in part:
                yield from walk(item)


def change(e, function):
    """The same tree, with function(node) in place of each node, from the leaves up."""
    def each(part):
        if isinstance(part, tuple):
            return change(part, function)
        return [change(item, function) for item in part] if isinstance(part, list) else part

    return function(tuple(each(part) for part in e))


class Mismatch(Exception):
    """This is not how the compiler would have written it. targets: where jumps that found no place wanted to go."""

    def __init__(self, *targets):
        super().__init__(*targets)
        self.targets = targets


class Reader:
    """Statements from the instructions of one function."""

    def __init__(self, code, runtime, valued):
        self.code, self.runtime, self.valued = code, runtime, valued
        self.back = {}  # where loops begin: the jumps that go back there
        for i, (name, operand) in enumerate(code):
            if name == "JMP" and operand <= i:
                self.back.setdefault(operand, []).append(i)
        self.regions = {}  # what each region was read as: many are tried more than once
        self.arguments = {}  # function: how many
        self.frame = None
        self.mask = None

    def is_(self, i, name, operand=None):
        return i < len(self.code) and self.code[i][0] == name and operand in (None, self.code[i][1])

    def names(self, i, *names):
        return [name for name, _ in self.code[i:i + len(names)]] == list(names)

    def fetch(self, text, held):
        """The expression an operand stands for."""
        if text[0] == "#":
            return ("num", int(text[1:]))
        if text.startswith("Y+"):
            return ("local", int(text[2:]))
        if text in ("X", "*X"):
            raise Mismatch
        address = int(text)
        if address == T:
            if held is None:
                raise Mismatch
            # an instruction could have fetched something simple itself, so there was more to it: x << 0 compiles to that
            return ("binary", "<<", held, ("num", 0)) if simple(held) else held
        if address < self.runtime["globals"]:
            raise Mismatch
        return ("global", address)

    def function(self, start, end):
        body, value = self.region(start, end, None)
        if value is not None:
            body.append(("expression", value))
        return body

    def wanted(self, i, end, wanted):
        """Is what is in ACC at i used there?"""
        if i == end:
            return wanted
        return self.code[i][0] in CONSUMERS or (self.valued and self.code[i][0] == "RET")

    def region(self, i, end, loop, wanted=False, inside=None, until=None, aim=None):
        key = i, end, loop, wanted, inside, until, aim
        if key not in self.regions:
            try:
                self.regions[key] = self.read(*key)
            except Mismatch as error:
                self.regions[key] = error
        result = self.regions[key]
        if isinstance(result, Mismatch):
            raise Mismatch(*result.targets)
        return result if until is not None else (list(result[0]), result[1])

    def read(self, i, end, loop, wanted, inside, until, aim, acc=None):
        """Statements, and the expression still in ACC, for the instructions from i up to end.

        inside: (start, jump) of the loop whose body this is, if the body begins where the loop does.
        until: read one condition instead, that goes no further than end, or to until if it is false.
        aim: where that condition should go if it is false, if that is known.
        """
        done, stack, held = [], [], None

        def leave():
            nonlocal acc
            if acc is not None:
                if stack:
                    raise Mismatch
                self.add(done, ("expression", acc))
                acc = None

        while i < end:
            name, operand = self.code[i]
            if until is not None and done:
                raise Mismatch
            if i in self.back and not stack:
                before = inside[1] if inside and inside[0] == i else end
                found = self.loop(i, before, inside is not None and inside[0] == i, len(inside) > 2 if inside else False)
                if found:
                    leave()
                    statement, i = found
                    self.add(done, statement)
                    continue
            step = 1
            if name in ("LDA", "TYA", "IN", "TGET", "TRIGHT", "TLEFT", "PRINT", "EMIT", "EMITOP", "HLT"):
                leave()
            if name == "LDA":
                acc = self.fetch(operand, held)
                if operand == str(T):
                    held = None
            elif name == "TYA":
                if not self.is_(i + 1, "ADD") or self.code[i + 1][1][0] != "#":
                    raise Mismatch
                acc, step = ("place", int(self.code[i + 1][1][1:])), 2
            elif name == "IN":
                if not (self.names(i, "IN", "BCS", "JMP", "LDA") and self.code[i + 1][1] == i + 3 and self.code[i + 2][1] == i + 4
                        and self.code[i + 3][1] == f"#{self.mask}"):
                    raise Mismatch
                acc, step = ("call", "in", []), 4
            elif name == "TGET":
                acc = ("call", "tape_get", [])
            elif name == "TRIGHT":
                acc = ("call", "tape_right", [])
            elif name == "TLEFT":
                acc = ("left",)
                if self.is_(i + 1, "LDA", "#0") and self.is_(i + 2, "ADC", "#0"):
                    acc, step = ("call", "tape_left", []), 3
            elif name == "HLT":
                acc = ("call", "halt", [])
            elif name == "PRINT":
                acc = ("print", operand)
            elif name in ("EMIT", "EMITOP"):
                acc = ("call", name.lower(), [("character", operand)])
            elif name == "RET":
                if acc == ("left",):  # it left no value
                    leave()
                self.add(done, ("return", acc))
                acc = None
            elif name == "JMP":
                leave()
                if loop and operand == loop.done:
                    done.append(("break",))
                elif loop and operand == loop.again:
                    done.append(("continue",))
                else:
                    raise Mismatch(operand)
            elif name == "ADY":
                leave()
                acc, step = self.call(i, []), 3
            elif name == "POP":
                if acc is not None or not stack:
                    raise Mismatch
                if self.is_(i + 1, "STA") and self.code[i + 1][1].startswith("Y+"):
                    acc, step = self.several_arguments(i, stack)
                else:
                    acc = stack.pop()
            elif name == "CALL" and operand == self.runtime["run"]:
                leave()
                acc = ("call", "run", [])
            elif acc is None:
                raise Mismatch
            elif name == "PUSH":
                stack.append(acc)
                acc = None
            elif name == "STA":
                acc, held, step = self.store(i, acc, held)
            elif name == "TAX":
                if self.is_(i + 1, "LDA", "*X"):
                    acc, step = ("memory", acc), 2
                elif self.names(i, "TAX", "LDA", "STA") and self.code[i + 2][1] == "*X":
                    acc, step = ("assign", ("memory", acc), self.fetch(self.code[i + 1][1], held)), 3
                    held = None
                else:
                    raise Mismatch
            elif name in ARITHMETIC:
                right = self.fetch(operand, held)
                if operand == str(T):
                    held = None
                acc = self.arithmetic(ARITHMETIC[name], acc, right)
            elif name in ("SHL", "SHR"):
                while self.is_(i + step, name) and step < self.mask.bit_length():  # never more in one shift
                    step += 1
                acc = ("binary", "<<" if name == "SHL" else ">>", acc, ("num", step))
            elif name == "OUT":
                if acc[0] == "say":
                    acc = ("say", acc[1] + acc[1][-1])
                elif acc[:2] == ("call", "out") and acc[2][0][0] == "num" and acc[2][0][1] < 0x110000:
                    acc = ("say", chr(acc[2][0][1]) * 2)
                else:
                    acc = ("call", "out", [acc])
            elif name in ("EMITW", "TPUT"):
                acc = ("call", "emitw" if name == "EMITW" else "tape_put", [acc])
            elif name == "CMP":
                branch, target = self.code[i + 1] if i + 1 < len(self.code) else ("", 0)
                if branch not in COMPARE or target <= i + 1:
                    raise Mismatch
                right = self.fetch(operand, held)
                if operand == str(T):
                    held = None
                test = ("binary", COMPARE[branch], acc, right)
                acc = None
                limit = end if until is None else until
                test, no, i = self.combine(test, target, i + 2, end, limit, aim)
                ways = [(test, no, i)]
                while (again := self.twice(*ways[-1], end, limit, aim)) and len(ways) < 4:
                    ways.append(again)
                if until is not None and not stack and not done:
                    for way in ways:
                        if way[1] == aim:
                            return way
                choice = next(filter(None, (self.choice(*way, end, bool(stack) or wanted) for way in ways)), None)
                if choice and until is not None and not stack and not done and held is None:
                    try:
                        return self.read(choice[1], end, None, False, None, until, aim, choice[0])
                    except Mismatch:
                        return test, no, i
                if choice:
                    acc, i = choice
                    continue
                if until is not None:
                    if stack or done:
                        raise Mismatch
                    return test, no, i
                if stack:
                    raise Mismatch
                lost = ()
                for way in ways:
                    try:
                        statement, i = self.branch(*way, end, loop)
                        break
                    except Mismatch as error:
                        lost += error.targets
                else:
                    raise Mismatch(*lost)
                self.add(done, statement)
                continue
            else:
                raise Mismatch
            i += step
        if until is not None or stack or held is not None or i != end:
            raise Mismatch
        return done, acc

    def arithmetic(self, operator, left, right):
        if left[0] == "assign" and right == ("num", 1) and left[2][0] == "binary" and left[2][2:] == (left[1], ("num", 1)):
            if (left[2][1], operator) in (("+", "-"), ("-", "+")):
                return ("postfix", left, left[2][1])
        if operator in COMMUTATIVE and simple(left) and not simple(right):
            left = ("binary", "<<", left, ("num", 0))  # the compiler would have turned them round
        return ("binary", operator, left, right)

    def store(self, i, acc, held):
        """STA: the new ACC, what T holds, and how many instructions that took."""
        operand = self.code[i][1]
        if operand == "*X":
            raise Mismatch
        if operand.startswith("Y+"):
            slot = int(operand[2:])
            if self.is_(i + 1, "ADY", f"#{slot}") and self.is_(i + 2, "CALL"):
                return self.call(i + 1, [acc]), held, 4
            return ("assign", ("local", slot), acc), held, 1
        address, first = int(operand), self.runtime["globals"]
        if address == T:
            if held is not None:
                raise Mismatch
            return None, acc, 1
        if address == S:
            if not self.names(i, "STA", "LDA", "STA", "LDA", "CMP", "BEQ", "SUB", "STA", "LDA") or \
                    not self.names(i + 10, "STA", "JMP", "LDA") or self.code[i + 11][1] != i + 3 or \
                    self.code[i + 9][0] not in ("SHL", "SHR"):
                raise Mismatch
            count = self.code[i + 1][1]
            by = self.fetch(count, held)
            by = ("address", by[1]) if by[0] == "num" else by  # a known number of shifts is written out
            e = ("binary", "<<" if self.is_(i + 9, "SHL") else ">>", acc, by)
            return e, None if count == str(T) else held, 13
        if address < first:  # DIVN
            if not self.names(i, "STA", "LDA", "STA", "CALL") or self.code[i + 3][1] != self.runtime["divide"]:
                raise Mismatch
            divisor = self.code[i + 1][1]
            rest = self.is_(i + 4, "LDA", "4")
            e = ("binary", "%" if rest else "/", acc, self.fetch(divisor, held))
            return e, None if divisor == str(T) else held, 5 if rest else 4
        return ("assign", ("global", address), acc), held, 1

    def call(self, i, arguments):
        """ADY #frame, CALL, ADY #-frame"""
        if not self.names(i, "ADY", "CALL", "ADY"):
            raise Mismatch
        frame, back = (int(self.code[k][1][1:]) for k in (i, i + 2))
        target = self.code[i + 1][1]
        if (frame + back) & self.mask or self.frame not in (None, frame) or self.arguments.get(target, len(arguments)) != len(arguments):
            raise Mismatch
        self.frame = frame
        self.arguments[target] = len(arguments)
        return ("call", target, arguments)

    def several_arguments(self, i, stack):
        slots, at = [], i
        while self.is_(at, "POP") and self.is_(at + 1, "STA") and self.code[at + 1][1].startswith("Y+"):
            slots.append(int(self.code[at + 1][1][2:]))
            at += 2
        count = len(slots)
        if len(stack) < count or not self.is_(at, "ADY", f"#{slots[-1]}") or slots[::-1] != list(range(slots[-1], slots[-1] + count)):
            raise Mismatch
        arguments = stack[-count:]
        del stack[-count:]
        return self.call(at, arguments), at - i + 3

    # --- conditions: true falls through, false jumps

    def condition(self, i, end, limit, aim=None):
        """(test, where false goes, where true goes on) for the code at i, or None"""
        try:
            return self.region(i, end, None, until=limit, inside=(i, -1), aim=aim) if i < end else None
        except Mismatch:
            return None

    def combine(self, test, no, i, end, limit, aim):
        """Put together the parts of a condition with !, && and ||."""
        while i < end and i not in self.back:
            name, target = self.code[i]
            if name == "JMP" and no == i + 1 and target > i + 1 and no != aim:
                other = self.condition(i + 1, target, limit) if target <= end else None
                if other and other[2] == target:
                    test, no, i = ("binary", "||", test, other[0]), other[1], target
                elif target <= limit and test[0] != "not":
                    test, no, i = ("not", test), target, i + 1
                else:
                    break
                continue
            other = self.condition(i, end, limit, no)
            if not other or other[1] != no:
                break
            test, i = conjunction(test, other[0]), other[2]
        return test, no, i

    def twice(self, test, no, i, end, limit, aim):
        """combine() with !! in it, which it leaves alone: if (!a) break; looks the same"""
        if i < end and self.is_(i, "JMP") and no == i + 1 and i + 1 < self.code[i][1] <= limit and no != aim:
            return self.combine(("not", test), self.code[i][1], i + 1, end, limit, aim)
        return None

    def otherwise(self, no, i, end):
        """Where the code after an else begins, if this has one."""
        return self.code[no - 1][1] if i < no <= end and self.is_(no - 1, "JMP") and no <= self.code[no - 1][1] <= end else None

    def choice(self, test, no, i, end, wanted):
        """test ? a : b, if that is what this is, and where it ends"""
        done = self.otherwise(no, i, end)
        if done is None or done == no:
            return None
        wanted = self.wanted(done, end, wanted)
        try:
            first, a = self.region(i, no - 1, None, True)
            second, b = self.region(no, done, None, True)
        except Mismatch:
            return None
        if first or second or a is None or b is None or (not wanted and complete(a) and complete(b)):
            return None
        if (a, b) == (("num", 1), ("num", 0)) and not known(test):
            return test, done
        return ("choose", test, a, b), done

    # --- statements

    def branch(self, test, no, i, end, loop):
        if no > end:
            raise Mismatch(no)
        done, lost = self.otherwise(no, i, end), ()
        if done is not None:
            try:
                return ("if", test, self.block(i, no - 1, loop), self.block(no, done, loop)), done
            except Mismatch as error:
                lost = error.targets
        try:
            return ("if", test, self.block(i, no, loop), None), no
        except Mismatch as error:
            raise Mismatch(*error.targets, *lost) from None

    def block(self, i, end, loop, inside=None):
        done, value = self.region(i, end, loop, inside=inside)
        if value is not None:
            self.add(done, ("expression", value))
        return done

    def loop(self, i, end, nested, force):
        """The loop that begins at i and ends before end, if there is one, and where it ends."""
        jumps = [j for j in self.back[i] if j < end]
        if not jumps:
            return None
        lost = ()
        for last in reversed(jumps):
            done = last + 1
            test = self.condition(i, last, done, done)
            if test and test[1] == done and not (test[0][0] == "not" and test[0][1][0] == "not"):
                try:
                    return self.body(i, test[2], last, test[0]), done
                except Mismatch as error:
                    lost += error.targets
            if nested and not force:
                continue
            for deep in ((), (True,)):
                try:
                    return self.body(i, i, last, None, (i, last, *deep)), done
                except Mismatch as error:
                    lost += error.targets
        if nested:
            return None  # the jump is a continue
        raise Mismatch(*lost)

    def body(self, start, i, last, test, inside=None):
        try:
            return ("while", test, self.block(i, last, Loop(last + 1, start), inside))
        except Mismatch as error:
            lost = error.targets
        # continue goes to the last part of a for
        for again in sorted({target for target in lost if i < target <= last}, reverse=True):
            try:
                body = self.block(i, again, Loop(last + 1, again), inside)
                step = self.block(again, last, None)
            except Mismatch as error:
                lost += error.targets
                continue
            if not step or (len(step) == 1 and step[0][0] == "expression"):
                return ("for", None, test, step[0][1] if step else None, body)
        raise Mismatch(*set(lost))

    def add(self, done, statement):
        """Append a statement, and make a for of a while that counts."""
        before = done[-1] if done else None
        if statement[0] == "while" and statement[1] and statement[2] and not own_continue(statement[2]):
            last = statement[2][-1]
            variable = assigned(last)
            if variable and assigned(before) == variable and variable in walk(statement[1]):
                statement = ("for", None, statement[1], last[1], statement[2][:-1])
        if statement[0] == "for" and statement[1] is None and statement[3] and assigned(("expression", statement[3])):
            if assigned(before) == assigned(("expression", statement[3])):
                done.pop()
                statement = ("for", before[1], *statement[2:])
        done.append(statement)


def assigned(statement):
    """The variable a statement sets, if that is all it does"""
    if statement and statement[0] == "expression" and statement[1][0] == "assign" and statement[1][1][0] in ("local", "global"):
        return statement[1][1]
    return None


def own_continue(body):
    return any(s[0] == "continue" or (s[0] == "if" and (own_continue(s[2]) or own_continue(s[3] or []))) for s in body)


# --- the whole program


class Decompiler:
    def __init__(self, program, names=None):
        self.program = program
        self.code = instructions(program)
        self.mask = (1 << program.width) - 1
        self.known = names or {}  # from assembly: "functions" {index: name}, "globals" {address: (name, words, array)}
        if program.seed:
            raise DecompileError("the compiler never starts ACC at anything but 0")

    def source(self):
        self.read_opening()
        spans = self.functions(self.first)
        valued = set()
        while True:  # whether a function returns something shows where it is called
            readers, bodies = {}, {}
            for start, end in spans:
                reader = Reader(self.code, self.runtime, start in valued)
                reader.mask = self.mask
                bodies[start] = reader.function(start, end)
                readers[start] = reader
            used = set(self.used_calls(bodies))
            if used <= valued:
                break
            valued |= used
        self.arguments = {start: 0 for start in bodies}
        for reader in readers.values():
            for target, count in reader.arguments.items():
                if target not in bodies or self.arguments[target] not in (0, count):
                    raise Mismatch
                self.arguments[target] = count
        self.valued = valued
        self.frames = {start: reader.frame for start, reader in readers.items()}
        self.text = any(isinstance(v, dict) and as_text(v) for v in self.values.values())  # does it deal in letters?
        self.text = self.text or any(len(line) > 1 for body in bodies.values() for line in self.said(body))
        nodes = [e for body in bodies.values() for e in self.expressions(body)]
        self.from_input = [e[1] for e in nodes if e[0] == "assign" and e[1][0] == "global" and e[2] == ("call", "in", [])]
        self.bases = None
        bodies = {start: self.addresses(body, bodies) for start, body in bodies.items()}
        bodies = self.pointers(bodies)
        return self.write(bodies)

    def read_opening(self):
        """The first values of global variables, the call of main and the runtime"""
        code, i = self.code, 0
        self.values, base, element = {}, None, 0  # address: a value, or {element: value}
        while i < len(code) and code[i][0] == "LDA":
            names = [name for name, _ in code[i:i + 3]]
            if names == ["LDA", "ADD", "TAX"]:
                base, element = int(code[i][1][1:]), int(code[i + 1][1][1:])
            elif names == ["LDA", "STA", "INX"] and base is not None and code[i + 1][1] == "*X":
                self.values.setdefault(base, {})[element] = int(code[i][1][1:])
                element += 1
            elif names[:2] == ["LDA", "STA"] and code[i + 1][1].isdigit() and code[i][1][0] == "#":
                self.values[int(code[i + 1][1])] = int(code[i][1][1:])
                i += 2
                continue
            else:
                raise Mismatch
            i += 3
        if [name for name, _ in code[i:i + 3]] != ["ADY", "CALL", "HLT"] or code[i][1][0] != "#":
            raise Mismatch
        # Nothing else can begin inside an array whose values are known
        self.inside = {base + i for base, v in self.values.items() if isinstance(v, dict) for i in range(1, max(v) + 1)}
        self.end_of_globals, self.main = int(code[i][1][1:]) & self.mask, code[i + 1][1]
        i += 3
        self.runtime = {"divide": None, "run": None, "globals": 2}
        divide = assemble(f".width {self.program.width}\n.var T S DIVN DIVD DIVR DIVI\n" + "        HLT\n" * i +
                          DIVIDE.format(width=self.program.width)).code[i:]
        if self.program.code[i:i + len(divide)] == divide:
            self.runtime.update(divide=i, globals=6)
            i += len(divide)
        if i < len(code) and code[i] == ("LOAD", len(code)):
            self.runtime["run"] = i
            i += 1
        self.first = i

    def functions(self, first):
        """(start, end) of each function. One that is never called begins after a RET that nothing jumps over."""
        starts = {operand for name, operand in self.code[first:] if name == "CALL"} | {self.main, first}
        starts = sorted(starts - {self.runtime["divide"], self.runtime["run"]})
        if starts[0] != first or starts[-1] >= len(self.code):
            raise Mismatch
        spans = []
        for start, end in zip(starts, [*starts[1:], len(self.code)]):
            furthest = start
            for i in range(start, end):
                name, operand = self.code[i]
                if isinstance(operand, int) and name not in ("CALL", "LOAD"):
                    furthest = max(furthest, operand)
                returns = name == "RET" and i + 1 < end and furthest <= i
                if returns and not any(isinstance(o, int) and n not in ("CALL", "LOAD") and o <= i for n, o in self.code[i + 1:end]):
                    spans.append((start, i + 1))
                    start = furthest = i + 1
            spans.append((start, end))
        if any(self.code[end - 1][0] != "RET" for _, end in spans):
            raise Mismatch
        return spans

    @staticmethod
    def used_calls(bodies):
        """The functions whose value is used"""
        def called(e, top=True):
            for part in walk(e):
                if part[0] == "call" and isinstance(part[1], int) and not (top and part is e):
                    yield part[1]

        def look(body):
            for s in body:
                if s[0] == "expression":
                    yield from called(s[1])
                elif s[0] == "return" and s[1]:
                    yield from called(s[1], complete(s[1]))
                elif s[0] == "if":
                    yield from called(s[1], False)
                    yield from look(s[2])
                    yield from look(s[3] or [])
                elif s[0] in ("while", "for"):
                    parts = s[1:2] if s[0] == "while" else s[2:3]
                    for e in parts:
                        yield from called(e, False) if e else ()
                    if s[0] == "for":
                        for e in (s[1], s[3]):
                            yield from called(e) if e else ()
                    yield from look(s[-1])

        for body in bodies.values():
            yield from look(body)

    def said(self, body):
        """The text a function writes, a run of letters at a time"""
        self.text = True
        for s in self.join(body):
            if s[0] == "expression" and s[1][0] == "say":
                yield s[1][1]
            for part in s[1:]:
                if isinstance(part, list):
                    yield from self.said(part)

    # --- which numbers are addresses

    def everywhere(self, body, function):
        """body, with function(e) for each expression e"""
        def one(part):
            if isinstance(part, list):
                return self.everywhere(part, function)
            return change(part, function) if isinstance(part, tuple) else part

        return [tuple(one(part) for part in s) for s in body]

    @staticmethod
    def expressions(body):
        for s in body:
            for part in s[1:]:
                if isinstance(part, list):
                    yield from Decompiler.expressions(part)
                elif isinstance(part, tuple):
                    yield from walk(part)

    def is_global(self, n):
        if self.known:
            return n in self.known["globals"]
        return self.runtime["globals"] <= n < self.end_of_globals and n not in self.inside

    def addresses(self, body, bodies):
        """Numbers that can only be addresses, from the way they are used"""
        def number(e):
            if e[1] == len(self.code) and self.runtime["run"] is not None:
                return ("code",)
            return ("address", e[1]) if self.is_global(e[1]) else e

        def base(e, sure=False):
            """The sum in a memory access, with its array as an address. sure: only if it is known to be one"""
            terms = [e]
            while terms[0][0] == "binary" and terms[0][1] == "+":
                terms[:1] = terms[0][2:]
            if any(term[0] in ("address", "code") for term in terms):
                return e
            local = terms[0][0] == "place"
            # x[3] is a variable and a number, but the compiler puts an array after an index it has to work out
            likely = [i for i, term in enumerate(terms) if term[0] == "num" and self.is_global(term[1]) and
                      (i == 0 or local or i > 1 or not simple(terms[0])) and (local or term[1] not in direct)]
            if sure:
                return [terms[i][1] for i in likely] if len(likely) == 1 and not local else []
            chosen = next((i for i in reversed(likely) if terms[i][1] in self.bases), likely[-1] if likely else None)
            if chosen is None:
                return e
            terms[chosen] = number(terms[chosen])
            result = terms[0]
            for term in terms[1:]:
                result = ("binary", "+", result, term)
            return result

        direct = {address for address, value in self.values.items() if isinstance(value, int)}

        def look(e):
            if e[0] == "num" and e[1] == len(self.code) and self.runtime["run"] is not None:
                return ("code",)
            # two plain numbers would have been worked out
            if e[0] == "binary" and e[2][0] == e[3][0] == "num" and e[1:] != ("!=", e[2], ("num", 0)):
                left = number(e[2])
                return ("binary", e[1], left, e[3] if left[0] != "num" else number(e[3]))
            if e[0] == "binary" and e[1] in ("&&", "||") and all(side[0] == "binary" and side[2][0] == "num" for side in e[2:]):
                first, second = (("binary", *side[1:2], number(side[2]), side[3]) for side in e[2:])
                return ("binary", e[1], first, second)
            if e[0] == "memory":
                return ("memory", base(e[1]))
            return e

        if self.bases is None:
            self.bases = {at for at, value in self.values.items() if isinstance(value, dict)}
            for each in bodies.values():
                self.bases.update(n for e in self.expressions(each) if e[0] == "memory" for n in base(e[1], True))
        return self.everywhere(body, look)

    def pointers(self, bodies):
        """Numbers given to a parameter that is used as a pointer"""
        pointers = set()
        for start, body in bodies.items():
            for e in self.expressions(body):
                if e[0] == "memory":
                    at = e[1]
                    while at[0] == "binary" and at[1] == "+":
                        at = at[2]
                    if at[0] == "local" and at[1] < self.arguments[start]:
                        pointers.add((start, at[1]))

        def look(e):
            if e[0] != "call" or not isinstance(e[1], int):
                return e
            return ("call", e[1], [("address", a[1]) if a[0] == "num" and (e[1], i) in pointers and self.is_global(a[1]) else a
                                   for i, a in enumerate(e[2])])

        return {start: self.everywhere(body, look) for start, body in bodies.items()}

    # --- variables

    def lay_out(self, first, end, direct, taken, elements=False):
        """(address, words, is it an array) for each variable between first and end.

        direct: used by itself; taken: its address is used; elements: may an element of an array look like a variable?"""
        starts = sorted({first, *direct, *taken} if end > first else set())
        found = []
        for at, after in zip(starts, [*starts[1:], end]):
            if at in direct and (after - at == 1 or at not in taken or not elements):
                found.append((at, 1, False))
                if after - at > 1:
                    found.append((at + 1, after - at - 1, after - at > 2))
            else:
                found.append((at, after - at, at in taken or after - at > 1))
        return found

    def global_variables(self, bodies):
        nodes = [e for body in bodies.values() for e in self.expressions(body)]
        if self.known:
            return [(at, words, array, name) for at, (name, words, array) in sorted(self.known["globals"].items())]
        direct = {e[1] for e in nodes if e[0] == "global"} | {at for at, v in self.values.items() if isinstance(v, int)}
        taken = {e[1] for e in nodes if e[0] == "address"} | {at for at, v in self.values.items() if isinstance(v, dict)}
        found = self.lay_out(self.runtime["globals"], self.end_of_globals, direct, taken)
        return [(at, words, array, f"{'table' if array else 'g'}{i}") for i, (at, words, array) in enumerate(found, 1)]

    def write(self, bodies):
        self.names, self.arrays = {}, set()
        lines = [f"#width {self.program.width}"]
        for at, words, array, name in self.global_variables(bodies):
            self.names["global", at] = name
            if array:
                self.arrays.add(("global", at))
            lines.append(f"word {name}{f'[{words}]' if array else ''}{self.initial(at, words)};")
        self.function_names = {}
        for start in bodies:
            name = self.known["functions"].get(start) if self.known else None
            taken = {*self.function_names.values(), *(self.known.get("functions", {}).values())}
            self.function_names[start] = name or ("main" if start == self.main else unused(f"f{len(self.function_names) + 1}", taken))
        for start, body in bodies.items():
            lines += ["", *self.function(start, body)]
        return "\n".join(lines) + "\n"

    def initial(self, at, words):
        value = self.values.get(at)
        if value is None:
            return ""
        if isinstance(value, int):
            return f" = {self.number(value)}"
        values = [value.get(i, 0) for i in range(max(value) + 1)]
        if len(values) > words:
            raise Mismatch
        if words == len(values) + 1 and as_text(value):
            return f" = {quote(as_text(value))}"
        return f" = {{{', '.join(map(self.number, values))}}}"

    def function(self, start, body):
        nodes, count = list(self.expressions(body)), self.arguments[start]
        direct = {e[1] for e in nodes if e[0] == "local"}
        taken = {e[1] for e in nodes if e[0] == "place"}
        end = self.frames[start]
        unknown = end is None  # nothing is called, so nothing says how far the variables go
        end = max([count - 1, *direct, *taken]) + 1 if unknown else end
        if count > end:
            raise Mismatch
        self.names = {key: name for key, name in self.names.items() if key[0] == "global"}
        self.arrays = {key for key in self.arrays if key[0] == "global"}
        used = {*self.names.values(), *self.function_names.values()}
        for i in range(count):
            self.names["local", i] = unused(chr(ord("a") + i) if count <= 8 else f"a{i}", used)
        counters = dict.fromkeys(self.counters(body))
        letters = iter([letter for letter in "ijk" if letter not in used])
        for variable in counters:
            if variable[0] == "local" and variable not in self.names and (letter := next(letters, None)):
                self.names[variable] = letter
        self.letters = self.from_input + [e[1] for e in nodes if e[0] == "assign" and e[1][0] == "local" and e[2] == ("call", "in", [])]
        declared, note = [], ""
        own = range(count, end)
        for at, words, array in self.lay_out(count, end, direct.intersection(own), taken.intersection(own), True):
            name = self.names.setdefault(("local", at), unused(f"{'t' if array else 'v'}{at}", used))
            if array:
                self.arrays.add(("local", at))
                if unknown and at + words == end:
                    note = f"  // the code does not say how long {name} is"
            declared.append(f"{name}[{words}]" if array else name)
        # a function's first line, its variables, then what it does
        parameters = ", ".join("word " + self.names["local", i] for i in range(count))
        kind = "word" if start in self.valued or any(s[0] == "return" and s[1] and not complete(s[1]) for s in self.flat(body)) else "void"
        lines = [f"{kind if start != self.main else 'void'} {self.function_names[start]}({parameters}) {{"]
        if declared:
            lines.append(f"    word {', '.join(declared)};{note}")
        if body[-1] == ("return", None) and (len(body) < 2 or body[-2][0] != "return"):
            body = body[:-1]
        elif body[-1][0] == "return" and body[-1][1] and complete(body[-1][1]) and start not in self.valued:
            body = [*body[:-1], ("expression", body[-1][1])]
        return [*lines, *self.statements(body, 1, start), "}"]

    def flat(self, body):
        for s in body:
            yield s
            for part in s[1:]:
                if isinstance(part, list):
                    yield from self.flat(part)

    def counters(self, body):
        for s in self.flat(body):
            if s[0] == "for" and s[1]:
                yield s[1][1]

    # --- text

    def join(self, body):
        """Letters written one after another are one say; symbols are one print."""
        result = []
        for s in body:
            e = s[1] if s[0] == "expression" else None
            if self.text and e and e[:2] == ("call", "out") and e[2][0][0] == "num" and (32 <= e[2][0][1] < 127 or e[2][0][1] == 10):
                e = ("say", chr(e[2][0][1]))
            last = result[-1][1] if result and result[-1][0] == "expression" else ("",)
            if e and e[0] == last[0] and (e[0] == "print" or (e[0] == "say" and last[1][-1] != e[1][0])):
                result[-1] = ("expression", (e[0], last[1] + e[1]))
            else:
                result.append(("expression", e) if e else s)
        return result

    def statements(self, body, depth, start):
        lines, indent = [], "    " * depth

        def nest(head, inner, tail=""):
            """head { inner } tail, or on one line without the braces"""
            inside = self.statements(inner, depth + 1, start)
            if not inside:
                return [f"{indent}{head} {{ }}{tail}" if tail else f"{indent}{head};"]
            if len(inside) == 1 and not tail and inner[0][0] in ("expression", "break", "continue", "return"):
                return [f"{indent}{head} {inside[0].strip()}"]
            return [f"{indent}{head} {{", *inside, f"{indent}}}{tail}"]

        for s in self.join(body):
            kind = s[0]
            if kind == "expression":
                lines.append(f"{indent}{self.alone(s[1])};")
            elif kind in ("break", "continue"):
                lines.append(f"{indent}{kind};")
            elif kind == "return":
                if s[1] and (not complete(s[1]) or start in self.valued):
                    lines.append(f"{indent}return {self.show(s[1])};")
                else:
                    lines += [f"{indent}{self.alone(s[1])};"] if s[1] else []
                    lines.append(f"{indent}return;")
            elif kind == "if":
                head = f"if ({self.test(s[1])})"
                if s[3] is None and s[1][:2] == ("binary", "&&") and known(s[1][2]) and known(s[1][3]):  # && would be worked out
                    lines += nest(f"if ({self.test(s[1][2])})", [("if", s[1][3], s[2], None)])
                    continue
                if s[3] is None:
                    lines += nest(head, s[2])
                    continue
                lines += nest(head, s[2], " else")
                other = self.statements(s[3], depth, start)
                if len(s[3]) == 1 and s[3][0][0] == "if":
                    lines[-1] += " " + other[0].strip()
                    lines += other[1:]
                elif not other:
                    lines[-1] += ";"
                else:
                    lines[-1] += " {"
                    lines += [*self.statements(s[3], depth + 1, start), f"{indent}}}"]
            elif kind == "while" and s[1] and known(s[1]) and s[1][2][1] and own_continue(s[2]):
                lines += nest(f"while ({self.show(('address', s[1][2][1]))})", s[2])
            elif kind == "while" and not (s[1] and known(s[1]) and s[1][2][1]):
                lines += nest(f"while ({self.test(s[1]) if s[1] else 1})", s[2])
            else:
                first, test, step, inner = s[1:] if kind == "for" else (None, s[1], None, s[2])
                parts = [self.show(first) if first else "", self.test(test) if test else "", self.alone(step) if step else ""]
                lines += nest(f"for ({parts[0]};{' ' + parts[1] if parts[1] else ''};{' ' + parts[2] if parts[2] else ''})", inner)
        return lines

    def number(self, n):
        return f"-{self.mask + 1 - n}" if n > self.mask - 256 and self.program.width > 8 else str(n)

    def test(self, e, level=0):
        """A condition where only true or false matters: x and not x != 0"""
        if e[0] == "binary" and e[1] == "!=" and e[3] == ("num", 0) and not is_condition(e[2]):
            return self.show(e[2], level)
        return self.show(e, level, True)

    def show(self, e, level=0, condition=False):
        own, text = getattr(self, "show_" + e[0])(*e[1:])
        return f"({text})" if own < level else text

    def show_num(self, n):
        text = self.number(n)
        return (UNARY if text[0] == "-" else PRIMARY), text

    def show_character(self, c):
        return PRIMARY, quote(c, "'")

    def show_code(self):
        return PRIMARY, "CODE"

    def show_left(self):
        return POSTFIX, "tape_left()"

    def show_say(self, text):
        return POSTFIX, f"say({quote(text)})"

    def show_print(self, text):
        return POSTFIX, f"print({quote(text)})"

    def variable(self, kind, at):
        if (kind, at) in self.names:
            name = self.names[kind, at]
            return PRIMARY, name + "[0]" if (kind, at) in self.arrays else name
        starts = [n for k, n in self.names if k == kind == "local" and n < at]
        if not starts:
            raise Mismatch
        start = max(starts)  # a known element of a local array, or past the end of one
        name = self.names[kind, start]
        return POSTFIX, f"{name if (kind, start) in self.arrays else f'(&{name})'}[{at - start}]"

    def show_global(self, at):
        return self.variable("global", at)

    def show_local(self, at):
        return self.variable("local", at)

    def address_of(self, kind, at):
        if (kind, at) not in self.names:
            raise Mismatch
        name = self.names[kind, at]
        return (PRIMARY, name) if (kind, at) in self.arrays else (UNARY, "&" + name)

    def show_address(self, at):
        return self.address_of("global", at)

    def show_place(self, at):
        return self.address_of("local", at)

    def show_memory(self, e):
        if e[0] == "binary" and e[1] == "+":
            _, _, base, index = e
            if index[0] == "address" and not simple(base):
                base, index = index, base
            if base[0] in ("global", "local", "address", "place", "memory", "call"):
                return POSTFIX, f"{self.show(base, POSTFIX)}[{self.show(index)}]"
        return UNARY, f"*{self.show(e, UNARY)}"

    def show_not(self, e):
        return UNARY, f"!{self.test(e, UNARY)}"

    def show_binary(self, operator, left, right):
        if operator in ("&&", "||"):
            if left[:2] == ("binary", operator) and known(left[2]) and known(left[3]):  # do not let it be worked out
                left, right = left[2], ("binary", operator, left[3], right)
            level = LEVEL[operator]
            return level, f"{self.test(left, level)} {operator} {self.test(right, level + 1)}"
        if operator in FLIPPED and left[0] == "num":
            operator, left, right = FLIPPED[operator], right, left
        if operator == "-" and left == ("num", 0):
            text = self.show(right, UNARY)
            return UNARY, f"-({text})" if text[0] == "-" else f"-{text}"
        if operator == "^" and right == ("num", self.mask):
            return UNARY, f"~{self.show(left, UNARY)}"
        level = LEVEL[operator]
        if self.text and operator not in ("*", "/", "%", "<<", ">>", "&"):
            left, right = self.letter(right, left), self.letter(left, right)
        return level, f"{self.show(left, level)} {operator} {self.show(right, level + 1)}"

    def letter(self, beside, e):
        """A number next to something that came from the input, as a letter"""
        if e[0] == "num" and (beside in self.letters or beside == ("call", "in", []) or
                              (beside[0] == "assign" and beside[2] == ("call", "in", []))):
            if e[1] == self.mask:
                return ("end",)
            if 32 <= e[1] < 127 or e[1] == 10:
                return ("character", chr(e[1]))
        return e

    def show_end(self):
        return PRIMARY, "EOF"

    def show_choose(self, test, first, second):
        return 1, f"{self.test(test, 2)} ? {self.show(first)} : {self.show(second, 1)}"

    def show_assign(self, place, value):
        target = self.show(place, UNARY)
        if value[0] == "binary" and value[1] + "=" in ASSIGNMENTS and pure(place):
            _, operator, left, right = value
            if operator in COMMUTATIVE and right == place and simple(place) and not simple(left):
                left, right = right, left
            if left == place:
                if right == ("num", 1) and operator in "+-":
                    return UNARY, operator * 2 + target
                return 0, f"{target} {operator}= {self.show(right)}"
        return 0, f"{target} = {self.show(value)}"

    def alone(self, e):
        """An expression whose value is not used: i++ and not ++i"""
        text = self.show(e)
        return self.show(e[1], POSTFIX) + text[:2] if e[0] == "assign" and text[:2] in ("++", "--") else text

    def show_postfix(self, assignment, operator):
        return POSTFIX, f"{self.show(assignment[1], POSTFIX)}{operator * 2}"

    def show_call(self, name, arguments):
        name = self.function_names[name] if isinstance(name, int) else name
        return POSTFIX, f"{name}({', '.join(self.show(a) for a in arguments)})"


def unused(name, names):
    """name, or something like it that is not in names"""
    while name in names:
        name += "_"
    return name


def conjunction(left, right):
    """left && right, grouped from the left"""
    if right[:2] == ("binary", "&&"):
        left, right = conjunction(left, right[2]), right[3]
    return ("binary", "&&", left, right)


def known(test):
    """A comparison of two numbers, which the compiler works out"""
    return test[0] == "binary" and test[2][0] == test[3][0] == "num"


def as_text(values):
    """The first values of an array as text, or None"""
    text = [values.get(i, 0) for i in range(max(values) + 1)]
    return "".join(map(chr, text)) if len(text) > 2 and all(32 <= n < 127 or n == 10 for n in text) else None


def is_condition(e):
    return e[0] == "not" or (e[0] == "binary" and e[1] in CONDITIONS)


def quote(text, mark='"'):
    for character, escape in (("\\", "\\\\"), (mark, "\\" + mark), ("\n", "\\n"), ("\0", "\\0")):
        text = text.replace(character, escape)
    return mark + text + mark


def names_in(assembly):
    """The names the compiler left in its assembly: f_ for functions, g_ for global variables"""
    reader = _Assembler(assembly)
    names = {name: at for name, at in reader.names.items() if name.startswith("g_")}
    if "f_main" not in reader.labels or "FRAMES" not in reader.names:
        return None
    arrays = set(re.findall(r"^\.array (\w+)", assembly, re.MULTILINE))
    order = [*sorted(names.values()), reader.names["FRAMES"]]
    return {
        "functions": {at: name[2:] for name, at in reader.labels.items() if name.startswith("f_") and name[2:] not in KEYWORDS},
        "globals": {at: (name[2:], order[order.index(at) + 1] - at, name in arrays) for name, at in names.items()},
    }


def decompile(program):
    """C-like source for a machine word, a Program or assembly. It compiles to exactly the same instructions."""
    names = None
    if isinstance(program, str):
        if program.lstrip().startswith("^"):
            program = read_word(program)
        else:
            names = names_in(program)
            program = assemble(program)
    try:
        source = Decompiler(program, names).source()
        same = assemble(compile_source(source)).code == program.code
    except (Mismatch, CompileError, RecursionError) as error:
        raise DecompileError("this was not written by the C compiler, or not in a way I can read back") from error
    if not same:
        raise DecompileError("the C I found does not compile to the same instructions, so I am not showing it")
    return source
