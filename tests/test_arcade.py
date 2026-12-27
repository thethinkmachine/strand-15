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
from cpu.compiler import compile_source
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


def letters(game, keys):
    state = emulate(load(str(ROOT / "programs" / (game + ".c"))).word(map(ord, keys)))
    assert state.status == "halted"
    return "".join(chr(int(n, 2)) for n in state.output.split(";") if n)


@pytest.mark.skipif(not shutil.which("node"), reason="JavaScript tests need Node")
def test_flights():
    """The games that move by themselves, and a whole race of Drift Circuit"""
    subprocess.run(["node", "scripts/check_arcade.cjs", "--quick"], cwd=ROOT, check=True)


@pytest.mark.skipif(not shutil.which("node"), reason="JavaScript tests need Node")
def test_city_story():
    subprocess.run(["node", "scripts/play_city.cjs"], cwd=ROOT, check=True)


def test_city_pictures():
    draw = runpy.run_path(str(ROOT / "scripts/draw_city.py"))
    assert draw["table"]() in (ROOT / "programs/city.c").read_text(encoding="utf-8")


def test_trench_fire():
    def score(keys):
        return max(turn[1200] for turn in frames("trench", keys, 1206))
    assert score([16]*110) >= score([0]*110) + 10


def test_marble_jump():
    turns = frames("marble", [4] + [0]*20, 1206)

    def top(frame):  # the highest line with the marble's shine
        return min(y for y in range(30) if 0xffd4 in frame[40*y:40*y + 40])
    heights = [top(turn) for turn in turns]
    assert min(heights) < heights[0] - 5 and heights[-1] == heights[0]


def pictures(output):
    """What a game drew with boxes, by the commands of docs/screen.md: the colour of each square of 16 pixels, the text and the pace."""
    numbers, squares, inside, text, pace, colour, shown = [int(n, 2) for n in output.split(";") if n], {}, False, "", 0, 2, []
    while numbers:
        command = numbers.pop(0)
        count = numbers.pop(0) if command > 13 else [0, 2, 1, 4, 0, 2, 4, 4, 3, 3, 3, 0, 4, 2][command]
        more, numbers = numbers[:count], numbers[count:]
        assert len(more) == count and command in (0, 1, 2, 3, 6, 10, 11, 12, 15, 16)
        if command == 0:
            shown.append((dict(squares), text, pace))
        elif command == 2:
            colour, = more
        elif command == 6 and not inside:
            squares[more[1] + more[0] // 16] = colour
        elif command in (10, 11):
            inside = command == 10
        elif command == 12:                                     # two rows of the empty floor
            squares = {n: c for n, c in squares.items() if not more[2] <= n < more[2] + 32}
        elif command == 15:
            text = (text + "".join(map(chr, more))).split("\f")[-1]
        elif command == 16:
            pace, = more
    return shown


def test_snake():
    keys = [1] + [0]*10 + [4, 32]
    state = emulate(load(str(ROOT / "programs/snake.c")).word(keys))
    turns = pictures(state.output)
    assert state.status == "halted" and len(turns) == 14
    skin, stripe, head, fruit, crash = 16, 32, 48, 64, 112
    assert turns[0] == ({82: skin, 83: skin, 84: skin, 85: head, 90: fruit}, "Score 0  Best 0  Level 1", 280)
    assert turns[1][0][86] == head and turns[1][0][85] in (skin, stripe)     # no reversing
    assert turns[5][1] == "Score 1  Best 1  Level 1"
    assert turns[11][0][95] == crash and turns[11][2] == 0                   # the wall, and now it waits
    assert turns[11][1].endswith("Game over. Enter starts a new game.")
    assert turns[12] == turns[11]
    assert turns[13] == (turns[0][0], "Score 0  Best 1  Level 1", 280)


@pytest.mark.parametrize(("moves", "expected"), [
    ("f2f3 e7e5 g2g4 d8h4", "Checkmate. Black wins!"),
    ("e2e5", "Illegal move"),
    ("E2e4 e9e4 e2 f2f3 e7e5 g2g4 d8h4", "Checkmate. Black wins!"),
])
def test_chess(moves, expected):
    assert expected in letters("chess", moves)


def test_lantern_deep():
    program = load(str(ROOT / "programs/rogue.c"))

    def play(keys):
        state = emulate(program.word(keys))
        assert state.status == "halted"
        return [text.splitlines() for _, text, _ in pictures(state.output)]
    start, *turns = play([1, 1, 2, 2, 1])
    assert len(turns) == 3  # walking into a wall takes no turn
    assert [page[1].index("@") for page in (start, *turns)] == [1, 2, 3, 2]
    # The keys as digits: a way out, and a way to end
    escape = ("2282884882218422184418888822288282888888418488222222288412212222284422814828222818822288"
              "88228828222824288882282882222488222822882821128442222228888228242882822448288422188888882")
    death = ("41221128882288221828888822824888122488188828882228881222288888281182824848112222228882228822822822222888822828122"
              "222242221188228822428822128841222824822222481228888888882182444842222428822288222882124888822844222112222881888228")
    assert play(map(int, escape))[-1][12:] == ["HP 3  Gold 15  Floor 3", "Escaped with 15 gold!"]
    assert play(map(int, death))[-1][12:] == ["HP 0  Gold 18  Floor 3", "The lantern goes dark."]


def test_maze():
    program = load(str(ROOT / "programs/maze.c"))
    names = compile_source((ROOT / "programs/maze.c").read_text(encoding="utf-8")).split(".array g_map 256")[0]
    start = sum(int(line.split()[2]) if line.startswith(".array") else len(line.split()) - 1
                for line in names.splitlines() if line.startswith((".array", ".var")))
    for seed in range(12):
        state = emulate(program.word([seed]))
        grid = [state.ram.get(start + i, 0) for i in range(256)]
        assert sorted(cell for cell in grid if cell in (2, 3)) == [2, 2, 2, 3]
        # Everything but the exit can be reached without going through it, and the outside is closed.
        reached, todo = {17}, [17]
        while todo:
            at = todo.pop()
            assert 0 < at % 16 < 14 and 0 < at // 16 < 14
            for cell in (at + 1, at - 1, at + 16, at - 16):
                if grid[cell] in (0, 2) and cell not in reached:
                    reached.add(cell)
                    todo.append(cell)
        assert reached == {i for i in range(240) if i % 16 < 15 and grid[i] in (0, 2)}
        assert 220 in reached and grid[221] == 3


def test_maze_walk():
    turns = frames("maze", [0, 2, 3, 1, 4, 1, 5], 1286)
    assert turns[1][-6:] == [0x1800, 0x1800, 15, 0, 0, 1]
    assert turns[2] == turns[0]  # turning back
    assert turns[3][-6:-4] == [0x2000, 0x1800]
    assert turns[4] == turns[0]  # stepping back
    assert turns[6][-1] == 1 and turns[6][:1280] != turns[0][:1280]  # another maze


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
