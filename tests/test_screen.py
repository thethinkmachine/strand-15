"""docs/screen.md, and the reader for it in site/screen.js."""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

from cpu.assembler import assemble
from cpu.compiler import compile_source
from cpu.emulator import emulate

ROOT = Path(__file__).parent.parent
GUIDE = (ROOT / "docs/screen.md").read_text(encoding="utf-8")
needs_node = pytest.mark.skipif(not shutil.which("node"), reason="needs node")
READ = """
const Screen = require("./site/screen.js"), tapes = JSON.parse(require("fs").readFileSync(0, "utf8"));
console.log(JSON.stringify(tapes.map(tape => {
  const whole = new Screen().add(tape), cut = new Screen();
  for (const c of tape) cut.add(c);
  const look = ({ picture: p, text, pace }) => {
    const rows = [];
    for (let y = 0; p && y < Math.min(p.h, 40); y++) {
      rows.push(Array.from({ length: Math.min(p.w, 40) }, (_, x) => {
        const [r, g, b, a] = p.pixels.slice(4 * (y * p.w + x));
        return a ? "#" + [r, g, b].map(v => v.toString(16).padStart(2, "0")).join("") : "";
      }));
    }
    return { rows, text, pace };
  };
  if (JSON.stringify(look(whole)) !== JSON.stringify(look(cut))) throw Error("cut in pieces, it is another picture");
  return look(whole);
})));
"""
WHITE, RED, GREEN = "#f8f9fb", "#ff0000", "#00ff00"


def tape(*numbers):
    return "".join(f"{n:b};" for n in numbers)


def read(*tapes):
    done = subprocess.run(["node", "-e", READ], input=json.dumps(tapes), capture_output=True, text=True, encoding="utf-8", cwd=ROOT)
    assert not done.returncode, done.stderr
    return json.loads(done.stdout)


def shape(screen, colour=WHITE):
    return ["".join("*" if c == colour else "." if not c else "?" for c in row) for row in screen["rows"]]


@needs_node
def test_reader():
    box = (1, 4, 2, 6, 1, 0, 2, 1)
    pen, line, unknown, short, shown, slid, pixels, text, pace, turned = read(
        "*v*v*>*>*",
        tape(1, 5, 3, 7, 0, 0, 4, 2),
        tape(*box[:3], 99, 3, 6, 0, 0, 5000, 1, 7, *box[3:]),
        tape(*box, 14, 2, 1, 1),
        tape(*box, 0, 4),
        tape(1, 4, 2, 13, 64, 64, 6, 63, 64, 3, 1),
        tape(1, 2, 2, 14, 9, 0, 0, 2, 2, 1, 0xF800, 0xF800, 0x07E0, 0x107E0),
        tape(15, 3, 65, 12, 66, 15, 5, 0xD83D, 0x905, 0xDE00, 0x110000, 10, 77, 1, 5),
        tape(16, 1, 50, 16, 0, 16, 2, 60000, 7),
        tape(1, 4, 2, 10, 1, 4, 2, 6, 0, 0, 2, 1, 5, 0, 1, 11, 12, 1, 0, 0, 1),
    )
    assert shape(pen) == [".....", ".*...", ".*...", ".***.", "....."]
    assert shape(line) == ["*....", ".**..", "...**"]                 # halves go up
    assert shape(unknown) == [".**.", "...."]                         # a command nobody knows is skipped by its count
    assert shape(short) == shape(shown) == [".**.", "...."]
    assert shape(slid) == ["**..", "...."]
    assert pixels["rows"] == [[RED, GREEN], [RED, GREEN]]
    assert text["text"] == "B\u0905\n"
    assert pace["pace"] == 10000
    assert shape(turned) == ["..**", "...*"]


@needs_node
def test_examples_in_the_guide():
    first, letters = re.findall(r"```c\n(.*?)```", GUIDE, re.S)
    sources = first, "void main() {" + letters + "}"
    picture, page = read(*("".join(emulate(assemble(compile_source(source)).word()).output) for source in sources))
    assert (len(picture["rows"][0]), len(picture["rows"])) == (32, 20)
    assert [row.count("#f7ce46") for row in picture["rows"]] == [0] * 5 + [8] * 6 + [0] * 9
    assert page["text"] == "HELLO\n"


@needs_node
def test_the_limit_is_exact():
    """One command does 4,194,304 of work: a box over 1,000,000 squares counts as 1,000,008, and one that is begun is finished."""
    layers = [n for colour in range(3, 9) for n in (2, colour, 6, 0, 0, 1000, 1000)]
    kept = 10, 1, 1, 1, *layers, 11
    small, big = read(tape(*kept, 1, 1, 1, 12, 1, 0, 0, 0), tape(*kept, 1, 1000, 1000, 12, 1, 0, 0, 0))
    assert small["rows"] == [["#3dc6d9"]]                            # on one square all six are drawn
    assert big["rows"][0][0] == "#46a758"                            # on a big picture the fifth is the last


@needs_node
def test_rubbing_out_is_work():
    """With no size, a box of colour 0 over 512 by 512 counts in full, so a dot after fifteen is drawn and after sixteen is not."""
    def after(boxes):
        return tape(10, 1, 1, 1, 2, 999, *(6, 0, 0, 512, 512) * boxes, 2, 4, 5, 3, 3, 11, 12, 1, 0, 0, 0)

    fifteen, sixteen = (sum(map(bool, sum(picture["rows"], []))) for picture in read(after(15), after(16)))
    assert (fifteen, sixteen) == (1, 0)


@needs_node
def test_a_block_costs_what_it_has():
    """A large block with one colour in it, placed 2,560,000 times, once took 25 minutes."""
    nested = [n for k in range(2, 6) for n in (10, k, 1, 1, *(12, k - 1, 0, 0, 0) * 40, 11)]
    done, = read(tape(1, 1024, 1024, 10, 1, 1024, 1024, 14, 6, 0, 0, 1024, 1024, 0, 0xF800, 11, *nested, 12, 5, 0, 0, 0))
    assert done["rows"][0][:2] == [RED, ""]


@needs_node
def test_plain_text():
    """A tape that starts with a letter is all letters, and one that starts with the pen is not."""
    def look(*tapes):
        return [(bool(screen["rows"]), screen["text"]) for screen in read(*tapes)]

    hi = tape(72, 73)
    assert look(hi, hi + tape(10, 6, 0, 0, 5, 5), hi + "*>*", tape(72, 12, 73), "/" + hi) == [
        (False, "HI"), (False, "HI\n"), (False, "HI"), (False, "I"), (False, "HI")]
    assert look(tape(72, 8, 8, 73, 10, 8, 74, 8)) == [(False, "I\n")]
    assert look(tape(15, 3, 8, 65, 8), tape(15, 4, 65, 10, 8, 66)) == [(False, ""), (False, "A\nB")]
    assert look("*" + hi)[0][0]


def test_keys_line():
    """The line for a machine file says what the table of keys says."""
    found = re.findall(r'(?:(\w+)|"((?:[^"\\]|\\.)+)") as "([01]+);"', GUIDE)
    keys = {re.sub(r"\\(.)", r"\1", mark) or name: bits for name, mark, bits in found}
    want = {"nothing": 0, "left": 1, "right": 2, "up": 4, "down": 8, "space": 16, "enter": 32}
    want |= {"backspace": 127, "escape": 128, "tab": 129, "mouse": 130}
    want |= {chr(n): n for n in range(33, 127) if not 65 <= n <= 90}
    assert {k: int(v, 2) for k, v in keys.items()} == want
