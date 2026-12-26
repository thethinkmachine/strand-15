"""Write site/*data.js: the machine's rules, the instruction set, the example programs and the compiler, for the website.

    python scripts/build_site.py
"""
import json
from pathlib import Path

from cpu.blocks import build
from cpu.compiler import compile_source
from cpu.image import ABOUT
from cpu.isa import INSTRUCTIONS, OPERAND_SYMBOLS, PRINTABLE
from cpu.machine import BLANK, HALT, LEFTEND, TAPES

ROOT = Path(__file__).parent.parent
PROGRAMS = ["sort.asm", "primes.asm", "hanoi.asm", "rule110.asm", "tour.c", "universal.c", "os.c"]
ARCADE = [
    "city.c", "canyon.c", "trench.c", "rally.c", "tunnel.c", "marble.c",
    "maze.c", "sunrift.c", "snake.c", "race.c", "rogue.c", "chess.c"]
SYMBOL = {BLANK: "_", LEFTEND: "("}  # neither is a symbol of the machine
MOVE = {"left": "L", "right": "R", "stay": "."}


def text():
    machine = build()
    states = [*machine.rules, HALT]
    number = {state: i for i, state in enumerate(states)}
    rules = []
    for state, rows in machine.rules.items():
        for symbols, (to, written, moves) in rows.items():
            columns = ("".join(SYMBOL.get(s, s) for s in part) for part in (symbols, written))
            rules.append(" ".join([str(number[state]), str(number[to]), *columns, "".join(MOVE[m] for m in moves)]))
    programs = {}
    for name in PROGRAMS:
        source = (ROOT / "programs" / name).read_text(encoding="utf-8")
        programs[name] = compile_source(source) if name.endswith(".c") else source
    data = {
        "tapes": list(TAPES.items()),
        "states": [[state, machine.block_of[state]] for state in states],
        "about": ABOUT,
        "start": number[machine.start],
        "instructions": [[i.name, i.symbol, i.operand, i.does] for i in INSTRUCTIONS if not i.legacy],
        "printable": PRINTABLE,
        "operandSymbols": OPERAND_SYMBOLS,
        "programs": programs,
        "osExample": (ROOT / "programs" / "os-example.txt").read_text(encoding="utf-8"),
        "rules": rules,
    }
    return "// Written by scripts/build_site.py. Do not edit.\nconst STRAND = " + json.dumps(data, indent=0) + ";\n"


def arcade_text():
    games = {}
    for name in ARCADE:
        source = (ROOT / "programs" / name).read_text(encoding="utf-8")
        games[name] = {"source": source, "assembly": compile_source(source)}
    return "// Written by scripts/build_site.py. Do not edit.\nconst ARCADE = " + json.dumps(games, indent=2) + ";\n"


def lab_text():
    folder = ROOT / "programs/lab"
    items = json.loads((folder / "examples.json").read_text(encoding="utf-8"))
    for name, item in items.items():
        path = folder / (name + (".loom" if name == "loom" else ".c"))
        item["source"] = path.read_text(encoding="utf-8")
        item["assembly"] = (folder / "loom.asm").read_text(encoding="utf-8") if name == "loom" else compile_source(item["source"])
    return "// Written by scripts/build_site.py. Do not edit.\nconst LAB = " + json.dumps(items, indent=2) + ";\n"


def compiler_text():
    """The Python that the page runs in the browser, as it is in the repository"""
    names = ["__init__", "isa", "assembler", "emulator", "compiler", "decompiler"]
    files = {f"cpu/{name}.py": (ROOT / "cpu" / f"{name}.py").read_text(encoding="utf-8") for name in names}
    return "// Written by scripts/build_site.py. Do not edit.\nconst PYTHON = " + json.dumps(files, indent=2) + ";\n"


if __name__ == "__main__":
    (ROOT / "site" / "compiler-data.js").write_text(compiler_text(), encoding="utf-8", newline="\n")
    (ROOT / "site" / "lab-data.js").write_text(lab_text(), encoding="utf-8", newline="\n")
    (ROOT / "site" / "arcade-data.js").write_text(arcade_text(), encoding="utf-8", newline="\n")
    (ROOT / "site" / "data.js").write_text(text(), encoding="utf-8", newline="\n")
