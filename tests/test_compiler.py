import random

import pytest

from cpu.assembler import assemble
from cpu.compiler import CompileError, compile_source
from cpu.emulator import emulate, readable


def run(source, inputs=(), text=False):
    state = emulate(assemble(compile_source(source)).word(inputs), 10**6)
    assert state.status == "halted"
    return readable(state.output, text).strip()


def test_control_flow():
    assert run("""void main() {
        word i, n = 0;
        for (i = 0; i < 20; i++) { if (i == 3) continue; if (i > 6) break; n += i; }
        while (n > 10) n -= 7;
        out(n); out(i);
    }""") == "4 7"


def test_functions_arrays_and_pointers():
    assert run("""word table[] = {3, 1, 2}; word total = 7;
    word sum(word a, word n) { word s = 0; while (n--) s += *a++; return s; }
    void add(word p, word v) { *p += v; }
    word depth(word n) { word here[2]; here[0] = n; here[1] = n ? depth(n - 1) : 100; return here[0] + here[1]; }
    void main() { word x = 5, near[3]; add(&x, 4); near[2] = x; near[table[1]] = 8; add(&total, sum(table, 3));
        out(x); out(near[1] + near[2]); out(total); out(depth(4)); }""") == "9 17 13 110"


def test_arguments_that_are_calls():
    assert run("word f(word a, word b, word c) { return a * 100 + b * 10 + c; }"
               "void main() { out(f(1, f(0, 0, 2), f(0, f(0, 0, 0), 3))); }") == "123"


def test_input_and_text():
    source = r'void main() { word c; while ((c = in()) != EOF) out(c + 1); say("ok\n"); }'
    assert run(source, map(ord, "HAL"), text=True) == "IBMok"


def test_a_step_that_changes_what_it_reads_is_refused():
    with pytest.raises(CompileError, match="write this out in full"):
        compile_source("word a[3]; void main() { word i = 0; a[i++] += 1; }")


@pytest.mark.parametrize(("source", "message"), [
    ("void main() { x = 1; }", "line 1: x is not declared"),
    ("void main() {\n  f(1);\n}", "line 2: there is no function f"),
    ("word f(word a) { return a; } void main() { f(1, 2); }", "f takes 1 arguments, not 2"),
    ("word x;", "there has to be a function main"),
    ("void main() { word a = 1 }", "expected ';'"),
    ("void main() { break; }", "break is not in a loop"),
    ("void main() { 3 = 4; }", "cannot assign"),
    ("void main() { word a; word a; }", "a is declared twice"),
    ('void main() { print("no"); }', "print has no symbol"),
    ("void out(word a) { } void main() { }", "out is built in"),
    ("void main() { @ }", "cannot read"),
])
def test_mistakes(source, message):
    with pytest.raises(CompileError, match=message):
        compile_source(source)


# Random expressions, checked against Python's own arithmetic on 16-bit words

MASK = 0xFFFF
BINARY = {
    "+": lambda a, b: a + b, "-": lambda a, b: a - b, "*": lambda a, b: a * b, "/": lambda a, b: a // b, "%": lambda a, b: a % b,
    "&": lambda a, b: a & b, "|": lambda a, b: a | b, "^": lambda a, b: a ^ b, "<<": lambda a, b: a << b, ">>": lambda a, b: a >> b,
    "==": lambda a, b: a == b, "!=": lambda a, b: a != b, "<": lambda a, b: a < b, ">": lambda a, b: a > b,
    "<=": lambda a, b: a <= b, ">=": lambda a, b: a >= b, "&&": lambda a, b: bool(a and b), "||": lambda a, b: bool(a or b),
}


def random_expression(rng, values, depth):
    """C text, and its value"""
    if depth == 0 or rng.random() < 0.15:
        if rng.random() < 0.3:
            n = rng.choice([0, 1, 2, 7, 255, rng.randrange(MASK + 1)])
            return str(n), n
        return rng.choice(list(values.items()))
    text, value = random_expression(rng, values, depth - 1)
    kind = rng.choice([*BINARY, "~", "!", "neg", "?", "f"])
    if kind in ("~", "!", "neg"):
        result = {"~": ~value, "!": not value, "neg": -value}[kind]
        return f"({'-' if kind == 'neg' else kind}{text})", int(result) & MASK
    other, second = random_expression(rng, values, depth - 1)
    if kind == "?":
        third_text, third = random_expression(rng, values, depth - 1)
        return f"({text} ? {other} : {third_text})", second if value else third
    if kind == "f":
        return f"f({text}, {other})", (value - second) * 3 & MASK if value > second else (value - second & MASK) ^ second
    if kind in "/%":
        other, second = f"({other} | 1)", second | 1
    if kind in ("<<", ">>"):
        other, second = f"({other} & 15)", second & 15
    return f"({text} {kind} {other})", int(BINARY[kind](value, second)) & MASK


@pytest.mark.parametrize("seed", range(60))
def test_random_expressions(turing, seed):
    rng = random.Random(seed)
    a, b, g, t0, t1 = (rng.choice([rng.randrange(MASK + 1), rng.randrange(9)]) for _ in range(5))
    values = {"a": a, "b": b, "g": g, "t[0]": t0, "t[b % 2]": [t0, t1][b % 2], "u[2]": a ^ 99, "*p": b}
    expressions = [random_expression(rng, values, 3) for _ in range(4)]
    source = f"""word g = {g}, t[] = {{{t0}, {t1}}};
    word f(word x, word y) {{ word z = x - y; if (x > y) return z * 3; return z ^ y; }}
    void main() {{ word a = {a}, b = {b}, u[3], p = &b; u[2] = a ^ 99;
        {' '.join(f'out({text});' for text, _ in expressions[:3])}
        if ({expressions[3][0]}) out(1); else out(0); }}"""
    word = assemble(compile_source(source)).word()
    want = "".join(f"{value:016b};" for _, value in expressions[:3]) + f"{int(bool(expressions[3][1])):016b};"
    assert emulate(word).output == want, source
    assert turing.run(word).output == want, source
