"""Regression checks for the browser CPU and the arcade display protocol."""
import json
import random
import runpy
import shutil
import subprocess
from pathlib import Path

import pytest

from cpu.assembler import assemble
from cpu.cli import load
from cpu.emulator import LIMIT, emulate
from cpu.fuzz import random_word

ROOT = Path(__file__).resolve().parents[1]


def test_arcade_data():
    generate = runpy.run_path(str(ROOT / "scripts/build_site.py"))["arcade_text"]
    assert (ROOT / "site/arcade-data.js").read_text(encoding="utf-8") == generate()


def frames(game, keys, size):
    word = load(str(ROOT / "programs" / (game + ".c"))).word(keys)
    state = emulate(word)
    assert state.status == "halted"
    out = [int(n, 2) for n in state.output.split(";") if n]
    assert len(out) % size == 0
    return [out[i:i+size] for i in range(0, len(out), size)]


def test_snake():
    turns = frames("snake", [4] + [0]*10, 195)
    assert turns[1][-1] == 2  # no reversing
    assert turns[5][-3:] == [1, 0, 2]  # ate one fruit
    assert turns[-1][-2] == 1  # wall


def test_life():
    turns = frames("life", [1, 16 + 50, 16 + 51, 16 + 52, 0, 0], 194)
    assert turns[1][-1] == 0
    assert turns[-1][:192] == turns[-3][:192] != turns[-2][:192]
    assert turns[-1][-2:] == [2, 3]


def test_sunrift_rgb():
    start, mined, placed = frames("sunrift", [36, 0, 1, 109, 112], 384)
    assert start[-3:] == [0, 5, 0]
    assert mined[-3:] == [1, 2, 1]
    assert placed[-3:] == [1, 1, 2]
    assert all(max(frame[:375]) < 65536 for frame in (start, mined, placed))


@pytest.mark.skipif(not shutil.which("node"), reason="JavaScript tests need Node")
def test_fast_cpu():
    rng = random.Random(15)
    words = [random_word(rng) for _ in range(1500)]
    words.extend(assemble(f".width {width}\nLDA #-1\nMUL #-1\nSHL\nOUT").word() for width in [26, 27, 64, 256])
    words.append(load(str(ROOT / "programs/os.c")).word(map(ord, (ROOT / "programs/os-example.txt").read_text())))
    script = (ROOT / "site/cpu.js").read_text() + """
const words = JSON.parse(require("fs").readFileSync(0,"utf8"));
console.log(JSON.stringify(words.map(word => {
  const c = new FastCPU(word);
  c.run(20000);
  return [c.status,String(c.acc),String(c.x),String(c.y),c.order,+c.carry,c.output,c.emitted,
          Object.fromEntries([...c.ram].map(([a,b])=>[a,String(b)])),c.cell,[...c.cells].sort((a,b)=>a-b)];
})));
"""
    expected = []
    checked = []
    for word in words:
        s = emulate(word, 20000 if word == words[-1] else 120)
        if s.status != LIMIT:
            checked.append(word)
            expected.append([s.status, str(s.acc), str(s.x), str(s.y), s.order, s.carry, s.output, s.code_tape,
                             {str(a): str(b) for a, b in s.ram.items()}, s.cell, sorted(i for i, bit in s.cells.items() if bit)])
    result = subprocess.run(["node", "-e", script], input=json.dumps(checked), capture_output=True, text=True, check=True)
    actual = json.loads(result.stdout)
    for word, got, want in zip(checked, actual, expected, strict=True):
        assert got == want, word
