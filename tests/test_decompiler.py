import random
from pathlib import Path

import pytest

from cpu.assembler import assemble
from cpu.compiler import compile_source, compile_with_lines
from cpu.decompiler import DecompileError, decompile, disassemble
from cpu.emulator import emulate
from cpu.fuzz import words

ROOT = Path(__file__).parent.parent
SOURCES = sorted([*ROOT.glob("programs/*.c"), *ROOT.glob("programs/lab/*.c")])


@pytest.mark.parametrize("path", SOURCES, ids=lambda path: path.stem)
def test_programs_come_back(path):
    """decompile() compares the instructions itself, but a test should not take its word for it"""
    assembly = compile_source(path.read_text(encoding="utf-8"))
    program = assemble(assembly)
    assert assemble(disassemble(program.word([5, 0]))).word() == program.word([5, 0])
    for start in (program.word([1, 2]), assembly):
        assert assemble(compile_source(decompile(start))).code == program.code


def test_readable():
    source = """#width 16
word factorial(word n) { if (n < 2) return 1; return factorial(n - 1) * n; }
void main() { word i; say("Go\\n"); for (i = 0; i < 9; i++) if (i != 4 && !(i & 1)) out(factorial(i)); }"""
    assert decompile(compile_source(source)) == """#width 16

word factorial(word a) {
    if (a < 2) return 1;
    return factorial(a - 1) * a;
}

void main() {
    word i;
    say("Go\\n");
    for (i = 0; i < 9; i++) {
        if (i != 4 && !(i & 1)) out(factorial(i));
    }
}
"""


def test_assembly_keeps_its_names():
    source = "word best = 3, board[] = {1, 0, 2}; void show(word n) { out(n + board[n]); } void main() { show(best); board[2] = 5; }"
    text = decompile(compile_source(source))
    assert "word best = 3;" in text and "word board[3] = {1, 0, 2};" in text and "show(best);" in text and "board[2] = 5;" in text


@pytest.mark.parametrize("name", ["sort.asm", "hanoi.asm", "rule110.asm"])
def test_assembly_written_by_hand_is_refused(name):
    with pytest.raises(DecompileError, match="not written by the C compiler"):
        decompile((ROOT / "programs" / name).read_text(encoding="utf-8"))


@pytest.mark.parametrize("word", ["", "hello", "^f#0000#I#1", "^f#0000#I#1#", "^f#0000#I#2#!", "^f#0000#c#0#!",
                                  "^f#0000#Z#0#!12", "^f##Z#0#!", "^f#0000#P#-1111#!"])
def test_words_that_are_not_programs(word):
    with pytest.raises(DecompileError):
        disassemble(word or "^")


def test_disassembling_random_words():
    """The fuzzer's words have every kind of operand, and the old instructions, so only what they do has to be the same."""
    checked = 0
    for word, _ in zip(words(7), range(3000)):
        if not word.startswith("^f"):
            continue
        try:
            again = assemble(disassemble(word)).word()
        except DecompileError as error:
            assert "before the program" in str(error)
            continue
        before, after = emulate(word, 2000), emulate(again, 2000)
        assert (before.status, before.output, before.acc, before.ram) == (after.status, after.output, after.acc, after.ram), word
        checked += 1
    assert checked > 1000


def test_each_line_knows_its_source():
    source = "word g[] = {7};\nvoid main() {\n    word i;\n    for (i = 0;\n         i < 3; i++)\n        out(i);\n    out(g[0]);\n}\n"
    assembly, origins = compile_with_lines(source)
    lines = assembly.splitlines()
    assert assembly == compile_source(source) and len(lines) == len(origins)
    assert {origins[i] for i, line in enumerate(lines) if "OUT" in line} == {6, 7}
    assert origins[lines.index("        LDA #7")] == 1
    assert origins[-1] == 8 and origins[0] == 0


# Random programs, to compile and read back. They are not run: many never end.


class Writer:
    def __init__(self, seed):
        self.random = random.Random(seed)
        self.functions = {f"f{i}": self.random.randrange(4) for i in range(self.random.randrange(4))}

    def pick(self, *choices):
        return self.random.choice(choices)

    def number(self):
        return str(self.pick(0, 1, 2, 3, 7, 10, 48, 65, 200, 65535, self.random.randrange(65536)))

    def place(self, depth):
        kind = self.random.randrange(8)
        if kind < 4 or depth < 1:
            return self.pick("x", "y", "z", "g", "h")
        if kind < 6:
            return f"{self.pick('m', 't')}[{self.expression(depth - 1)}]"
        return self.pick("p[2]", "*p", "t[1]", "m[3]", f"*({self.expression(depth - 1)})", f"p[{self.expression(depth - 1)}]")

    def expression(self, depth):
        kind = self.random.randrange(20 if depth > 0 else 4)
        inner = lambda: self.expression(depth - 1)
        if kind < 2:
            return self.number()
        if kind < 5:
            return self.place(depth)
        if kind < 12:
            operator = self.pick(*"+-*/%&|^", "<<", ">>", "==", "!=", "<", ">", "<=", ">=", "&&", "||")
            return f"({inner()} {operator} {inner()})"
        if kind == 12:
            return f"({inner()} ? {inner()} : {inner()})"
        if kind == 13:
            return f"({self.place(depth - 1)} = {inner()})"
        if kind == 14:
            name = self.pick("x", "y", "g", "m[x]", "t[2]", "t[y]", "*p")
            operator = self.pick("+", "-", "/", "<<", "&")
            return self.pick(f"({name}++)", f"({name}--)", f"(++{name})", f"(--{name})", f"({name} {operator}= {inner()})")
        if kind == 15:
            return f"({self.pick('-', '!', '~', '!!')}{inner()})"
        if kind == 16:
            return self.pick("in()", "tape_get()", "tape_left()", "&x", "&g", "&m[2]", "&t[1]", "m", "t")
        if self.functions:
            return self.call(depth - 1)
        return inner()

    def call(self, depth):
        name = self.pick(*self.functions)
        return f"{name}({', '.join(self.expression(depth) for _ in range(self.functions[name]))})"

    def statement(self, depth, looping):
        kind = self.random.randrange(22 if depth > 0 else 12)
        value = lambda: self.expression(2)
        if kind < 4:
            return f"{self.place(1)} = {value()};"
        if kind < 5:
            return self.pick("x++;", "g--;", "m[y]++;", "t[1] += 3;", "++*p;", f"y {self.pick('+', '*', '^', '>>')}= {value()};")
        if kind < 6:
            return self.pick('say("Hi there\\n");', 'say("book");', 'print("AB/");', "out('!');", "out(10);",
                             "tape_left();", "tape_right();",
                             "halt();", 'say("\\"q\\" \\\\");')
        if kind < 8:
            return self.pick(f"out({value()});", f"tape_put({value()});", f"out({value()});",
                             ";", f"{self.call(1)};" if self.functions else ";")
        if kind < 10 and looping:
            return self.pick("break;", "continue;", f"if ({value()}) break;",
                             f"if ({value()}) continue;", f"if (!({value()})) continue;")
        if kind < 11:
            return self.pick("return;", f"return {value()};",
                             f"if ({value()}) return {value()};", f"if ({value()}) return;")
        body = lambda looping=looping: self.block(depth - 1, looping)
        if kind < 15:
            return f"if ({value()}) {body()}" + self.pick("", "", f" else {body()}", f" else if ({value()}) {body()} else {body()}")
        if kind < 17:
            return f"while ({self.pick('1', value(), value())}) {body(True)}"
        if kind < 20:
            first, step = self.pick("x = 0", f"y = {value()}", ""), self.pick("x++", "y -= 2", "", f"g = {value()}")
            return f"for ({first}; {self.pick('', 'x < 9', value())}; {step}) {body(True)}"
        return "{ word z = 1, w[3]; w[x] = z; " + self.statement(depth - 1, looping) + " w[1] = w[z]; }"

    def block(self, depth, looping):
        return "{ " + " ".join(self.statement(depth, looping) for _ in range(self.random.randrange(1, 5))) + " }"

    def program(self):
        parts = ["#width 16", "word g = 5, m[9], h, n[] = {4, 0, 6}, s[] = \"text\";"]
        for name, count in [*self.functions.items(), ("main", 0)]:
            parameters = ", ".join(f"word a{i}" for i in range(count))
            variables = f"word x, y = {self.number()}, z, t[4], p = m;"
            parts.append(f"{self.pick('word', 'void')} {name}({parameters}) {{ {variables} {self.block(3, False)} }}")
        return "\n".join(parts)


@pytest.mark.parametrize("seed", range(100))
def test_random_programs(seed):
    source = Writer(seed).program()
    program = assemble(compile_source(source))
    assert assemble(compile_source(decompile(program.word()))).code == program.code, source
