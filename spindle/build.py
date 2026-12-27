"""Build both Spindle editions and specialize the transition table for C/Wasm."""

import json
import re
from pathlib import Path

from font import art
from nested import nested
from ports import ports

from cpu.assembler import assemble
from cpu.blocks import build
from cpu.compiler import compile_source
from cpu.isa import BY_SYMBOL, INSTRUCTIONS, SYMBOL
from cpu.machine import BLANK, HALT, LEFTEND

BASE = Path(__file__).resolve().parent
OUT = BASE / "out"
OUT.mkdir(exist_ok=True)
machine = build()
states = [*machine.rules, HALT]
symbols = {BLANK: 0, LEFTEND: 40}


def sym(s):
    return symbols[s] if s in symbols else ord(s)


def transitions():
    # Only omit tests proved constant on *all* incoming edges. A moved head
    # always requires a fresh test. The input device can also change tape 8.
    incoming = {s: [set() for _ in range(15)] for s in states}
    for rows in machine.rules.values():
        for to, w, m in rows.values():
            for t in range(15):
                incoming[to][t].add(w[t] if m[t] == "stay" else None)
    lines = [f"// {len(states)} states, {sum(map(len, machine.rules.values()))} rules"]
    for s, rows in machine.rules.items():
        lines += [f"S{states.index(s)}:", f"STEP({states.index(s)});"]
        if s == "read":
            lines += ["if(!CELL(8)){ suspend_input(); }"]
        if s == "fetch":
            lines += ["instructions++;"]

        def write_row(row):
            dest, w, m = rows[row]
            changes = []
            for t, op in enumerate(m):
                if row[t] != w[t]:
                    changes.append(f"CELL({t})={sym(w[t])};")
                if op != "stay":
                    changes.append(f"{'R' if op == 'right' else 'L'}({t});")
            lines.append("".join(changes) + f"goto S{states.index(dest)};")

        # Some rows share an opcode but differ on another tape. Verify
        # all non-proven columns before executing that row.
        def emit(keys, cols):
            if not cols:
                assert len(keys) == 1
                write_row(keys[0])
                return
            t = max(cols, key=lambda i: len({r[i] for r in keys}))
            lines.append(f"switch(CELL({t})){{")
            for c in sorted({r[t] for r in keys}):
                lines.append(f"case {sym(c)}:")
                emit([r for r in keys if r[t] == c], cols - {t})
            lines.append("default:goto stuck;}")

        cols = {i for i, values in enumerate(incoming[s]) if s == machine.start or values != {row[i] for row in rows} or len(values) != 1}
        if s == "read":
            cols.add(8)
        emit(list(rows), cols)
    lines.append(f"S{states.index(HALT)}: status=2;return;")
    (OUT / "config.h").write_text(f"#define READ_STATE {states.index('read')}\n")
    (OUT / "states.h").write_text("\n".join(lines))
    (OUT / "resume.h").write_text("\n".join(f"case {i}: goto S{i};" for i in range(len(states))))


def key(name):
    h = 0
    for c in name:
        h = (h * 33 + ord(c)) & 65535
    return h


def prepare():
    src = "\n".join(
        (BASE / (name + ".s15")).read_text()
        for name in ["core", "files", "tasks", "tools", "shell", "desk", "assembler", "cmini", "extra", "apps", "packages"]
    )
    src += "\n" + ports(BASE)
    variables = re.findall(r"^word [^;()\n]+;$", src, flags=re.M)
    src = re.sub(r"^word [^;()\n]+;$", "", src, flags=re.M)
    src = src.replace("#width 16", "#width 16\n" + "\n".join(variables))
    demo = "int main(){return 6*7;}"
    src = src.replace("// DEMOSOURCE", "".join(f"studio[editorlen++]={ord(c)};" for c in demo))
    translate = "\n".join(f"        if(h=={key(i.name)})code={ord(i.symbol)};" for i in INSTRUCTIONS if not i.legacy)
    src = src.replace("// INSTRUCTION SET", translate)
    names = set(re.findall('KEY\\("([^"]+)"\\)', src))
    assert len({key(n) for n in names}) == len(names)
    src = re.sub('KEY\\("([^"]+)"\\)', lambda m: str(key(m[1])), src)
    src = re.sub('NAME\\("([^"]+)"\\)', lambda m: "".join(f"nm[{i}]={ord(c)};" for i, c in enumerate(m[1] + "\0")), src)
    src = re.sub('TEXT\\("([^"]*)"\\)', lambda m: "".join(f"put({ord(c)});" for c in m[1]), src)
    src = src.replace("// WRITEBYTE", "tape_put(v);tape_right();v>>=1;" * 8)
    src = src.replace("// READBYTE", "v=0;" + "".join(f"v|=tape_get()<<{i};tape_right();" for i in range(8)))

    # Inline leaf display routines. A CALL otherwise walks back to ROM zero.
    def rectangle(m):
        x, y, w, h, c = m[1].split(",")
        return f"{{out(32768+({c}));out(({y})*256+({x}));out(({h})*256+({w}));}}"

    def anchor(m):
        x, y, c = m[1].split(",")
        return f"{{out(33024+({c}));out(({y})*256+({x}));}}"

    src = re.sub(r"\brect\(([^();]+)\);", rectangle, src)
    src = re.sub(r"\bat\(([^();]+)\);", anchor, src)
    return art(src)


def generate():
    src = prepare()
    (OUT / "kernel.c").write_text(src)
    asm = compile_source(src)
    # Locals belong near the hot globals, before the large cold buffers.
    asm = asm.replace(".var FRAMES\n", "").replace(".array g_line ", ".array FRAMES 384\n.array g_line ")
    asm = re.sub(r" +ADY #(FRAME|BACK)_(\w+)\n", lambda m: "" if f".equ {m[1]}_{m[2]} 0\n" in asm else m[0], asm)
    (OUT / "kernel.asm").write_text(asm)
    p = assemble(asm)
    assert len(p.code) < 65000
    print(len(p.code), "instructions", len(p.word()), "ROM symbols")
    (OUT / "kernel.word").write_text(p.word())
    (OUT / "rom.h").write_text("static const char rom[]=" + json.dumps(p.word()) + ";\n")

    def operand(op, arg):
        if BY_SYMBOL[op].operand == SYMBOL:
            return "'" + arg
        if arg in ("*", "x"):
            return arg
        pre = arg[0] if arg[0] in "@y+-" else ""
        return pre + str(int(arg[len(pre) :], 2))

    listing = "".join(f"{BY_SYMBOL[op].name} {operand(op, arg)}\n" for op, arg in p.code)
    (OUT / "kernel.s").write_text(listing + "!\n")
    (OUT / "guest.word").write_text(nested(BASE))
    (OUT / "source.h").write_text("static const char listing[]=" + json.dumps(listing + "!") + ";\n")
    native(src)
    transitions()


def native(src):
    # Use the same word offsets for array references in the freestanding C build.
    # C promotes small integers to int. Preserve the word-size wrap of
    # negative displacements and comparisons in Pocket chess.
    src = src.replace("diff!=-2", "diff!=65534").replace("diff==2*step", "diff==(word)(2*step)")
    src = src.replace("diff==step-1", "diff==(word)(step-1)").replace("diff==step+1", "diff==(word)(step+1)")
    src = src.replace("#width 16", "").replace("void main()", "void boot_native()")
    src = re.sub(r"^const (\w+) = (\d+);", r"#define \1 \2", src, flags=re.M)
    names = {}

    def reserve(m):
        names[m[1]] = 1 + sum(names.values())
        start = names[m[1]]
        names[m[1]] = int(m[2])
        return f"enum {{ {m[1]} = {start} }};\n"

    src = re.sub(r"^word (\w+)\[(\d+)\];", reserve, src, flags=re.M)
    assert sum(names.values()) < 65000
    src = re.sub(r"\b(" + "|".join(names) + r")\[", r"(mem+\1)[", src)
    prototypes = "".join(s + ";\n" for s in re.findall(r"^(?:word|void) \w+\([^)]*\)(?=\s*\{)", src, re.M))
    (OUT / "native.h").write_text(prototypes + src)


if __name__ == "__main__":
    generate()
