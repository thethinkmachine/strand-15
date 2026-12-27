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


def variables(game, state, *wanted):
    """The variables of a compiled game, read from RAM as it stopped. An array comes as a list."""
    at, found = 0, {}
    for line in compile_source((ROOT / "programs" / (game + ".c")).read_text(encoding="utf-8")).splitlines():
        kind, *names = line.split() or [""]
        if kind == ".array":
            found[names[0]] = [state.ram.get(at + i, 0) for i in range(int(names[1]))]
            at += int(names[1])
        elif kind == ".var":
            found |= {name: state.ram.get(at + i, 0) for i, name in enumerate(names)}
            at += len(names)
    return [found["g_" + name] for name in wanted]


def play(game, keys):
    state = emulate(load(str(ROOT / "programs" / (game + ".c"))).word(keys))
    assert state.status == "halted"
    return state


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
        return int(pictures(play("trench", keys).output)[-1][1].split()[3])     # the best so far
    assert score([16]*110) >= score([0]*110) + 10


def commands(output):
    """The commands of docs/screen.md on a tape, each with its numbers"""
    numbers, at = [int(n, 2) for n in output.split(";") if n], 0
    while at < len(numbers):
        command, at = numbers[at], at + 1
        assert command < 17
        count = [0, 2, 1, 4, 0, 2, 4, 4, 3, 3, 3, 0, 4, 2][command] if command < 14 else numbers[at]
        at += command > 13
        assert at + count <= len(numbers)
        yield command, numbers[at:at + count]
        at += count


def test_marble_jump():
    heights = [numbers[2] for command, numbers in commands(play("marble", [4] + [0]*20).output) if command == 12]    # the marble is a shape
    assert len(heights) == 22
    assert min(heights) < heights[0] - 5 and heights[-1] == heights[0]


def pictures(output):
    """What a game drew with boxes, by the commands of docs/screen.md: the colour of each square of 16 pixels, the text and the pace."""
    squares, inside, text, pace, colour, shown = {}, False, "", 0, 2, []
    for command, more in commands(output):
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
    state = emulate(load(str(ROOT / "programs/chess.c")).word(32 if c == " " else ord(c) for c in moves + " "))
    page = pictures(state.output)[-1][1]
    assert state.status == "halted" and expected in page.splitlines()


def test_chess_page():
    state = emulate(load(str(ROOT / "programs/chess.c")).word([*map(ord, "e2e4"), 32, 32]))
    first, *typed, moved, played = [page for _, page, _ in pictures(state.output)]
    assert first.endswith("A move is like e2e4. Enter plays one for you.\nWhite to move\n")
    assert [page.removeprefix(first) for page in typed] == ["e", "e2", "e2e", "e2e4"]
    assert moved.splitlines()[-2:] == ["Last move e2e4", "Black to move"] and played.endswith("White to move\n")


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


@pytest.mark.parametrize("skipped", range(8))
def test_maze(skipped):
    grid, = variables("maze", play("maze", [ord("n")]*skipped), "map")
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
    keys = [1, 2, 4, 8, ord("n")]
    after = [variables("maze", play("maze", keys[:n]), "px", "py", "ang", "map") for n in range(6)]
    assert after[0][:3] == [0x1800, 0x1800, 0]
    assert after[1][:3] == [0x1800, 0x1800, 15]
    assert after[2] == after[0]  # turning back
    assert after[3][:3] == [0x2000, 0x1800, 0]
    assert after[4] == after[0]  # stepping back
    assert after[5][3] != after[0][3]  # another maze
    turns = "\n".join(f"{c} {n}" for c, n in commands(play("maze", keys).output)).split("\n0 []")[:-1]
    assert len(turns) == 6 and turns[2] == turns[4] and turns[5] != turns[4]


def test_sunrift_rgb():
    lines, texts = [], []
    for command, numbers in commands(play("sunrift", [36, 0, 1, 109, 112]).output):
        if command == 14:
            lines.append(numbers)
        elif command == 15:
            texts.append("".join(map(chr, numbers)))
    assert [line[:5] for line in lines] == [[0, row, 25, 1, 0] for row in range(15)]*3
    assert all(len(line) == 30 and max(line) < 65536 for line in lines)
    pages = [page.splitlines() for page in "".join(texts).split("\f")[1:]]
    assert [page[0][:13] for page in pages] == ["Sunstones 0/3", "Sunstones 1/3", "Sunstones 1/3"]
    assert [page[2] for page in pages] == ["Aim at a sunstone", "Mined", "Placed shale"]


@pytest.mark.skipif(not shutil.which("node"), reason="JavaScript tests need Node")
def test_fast_cpu():
    rng = random.Random(15)
    words = [random_word(rng) for _ in range(1500)]
    words.extend(assemble(f".width {width}\nLDA #-1\nMUL #-1\nSHL\nOUT").word() for width in [26, 27, 64, 256])
    typed = [{" ": 16, "\n": 32}.get(c, ord(c)) for c in (ROOT / "programs/os-example.txt").read_text()]
    words.append(load(str(ROOT / "programs/os.c")).word(typed))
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
