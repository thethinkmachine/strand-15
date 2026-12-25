"""Film a walk through the 3D maze as a GIF. Every frame comes from the Turing machine's output tape;
the colours and the map are added here.

    pip install pillow
    python scripts/film_maze.py docs/media/maze.gif
"""
import math
import sys
from collections import deque
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from cpu.blocks import build
from cpu.cli import load
from cpu.emulator import readable
from cpu.turing import runner

ROUTE = [(1, 1), (8, 7), (8, 13)]
FORWARD, LEFT, RIGHT = 1, 2, 3
CELL_W, CELL_H, MAP_CELL = 15, 30, 13
COLOURS = {  # the letter's background, and the letter
    ".": ((19, 24, 38), (48, 58, 84)), ":": ((38, 30, 25), (88, 70, 56)),
    "%": ((214, 120, 62), (255, 190, 130)), "=": ((150, 82, 46), (206, 132, 84)),
    "+": ((120, 60, 42), (176, 100, 74)), "-": ((84, 46, 38), (136, 82, 64)),
}


def shortest(walls, start, end):
    queue, before = deque([start]), {start: None}
    while queue:
        x, y = queue.popleft()
        for cell in ((x + 1, y), (x, y + 1), (x - 1, y), (x, y - 1)):
            if cell not in before and not walls[cell[1]][cell[0]]:
                before[cell] = (x, y)
                queue.append(cell)
    path = [end]
    while before[path[-1]]:
        path.append(before[path[-1]])
    return path[::-1]


def walk(walls):
    """The keys to press, and where they lead: x, y and one of 16 directions."""
    path = [ROUTE[0]]
    for a, b in zip(ROUTE, ROUTE[1:]):
        path += shortest(walls, a, b)[1:]
    keys, poses, x, y, facing = [], [(1.5, 1.5, 0)], 1.5, 1.5, 0
    for (x0, y0), (x1, y1) in zip(path, path[1:]):
        dx, dy = x1 - x0, y1 - y0
        wanted = {(1, 0): 0, (0, 1): 4, (-1, 0): 8, (0, -1): 12}[dx, dy]
        while facing != wanted:
            key = RIGHT if (wanted - facing) % 16 <= 8 else LEFT
            facing = (facing + (1 if key == RIGHT else -1)) % 16
            keys.append(key)
            poses.append((x, y, facing))
        for _ in range(2):  # a step is half a cell
            x, y = x + dx / 2, y + dy / 2
            keys.append(FORWARD)
            poses.append((x, y, facing))
    return keys, poses


def draw(frame, pose, walls, font):
    rows = frame.split("\n")
    left = len(rows[0]) * CELL_W + 12
    image = Image.new("RGB", (left + 16 * MAP_CELL + 12, len(rows) * CELL_H), (12, 14, 20))
    pen = ImageDraw.Draw(image)
    for y, row in enumerate(rows):
        for x, letter in enumerate(row):
            back, front = COLOURS[letter]
            pen.rectangle([x * CELL_W, y * CELL_H, (x + 1) * CELL_W - 1, (y + 1) * CELL_H - 1], fill=back)
            pen.text(((x + 0.5) * CELL_W, (y + 0.5) * CELL_H), letter, font=font, fill=front, anchor="mm")
    for y, row in enumerate(walls):
        for x, wall in enumerate(row):
            if wall:
                at = left + x * MAP_CELL, 12 + y * MAP_CELL
                pen.rectangle([*at, at[0] + MAP_CELL - 1, at[1] + MAP_CELL - 1], fill=(120, 72, 48))
    x, y, facing = pose
    cx, cy, angle = left + x * MAP_CELL, 12 + y * MAP_CELL, facing * math.pi / 8
    pen.line([cx, cy, cx + 16 * math.cos(angle), cy + 16 * math.sin(angle)], fill=(255, 220, 120), width=3)
    pen.ellipse([cx - 4, cy - 4, cx + 4, cy + 4], fill=(255, 220, 120))
    return image


def main():
    program = load(str(Path(__file__).parent.parent / "programs" / "maze3d.asm"))
    walls = [program.data[i:i + 16] for i in range(0, 256, 16)]
    keys, poses = walk(walls)
    run = runner(build()).run(program.word(keys))
    frames = readable(run.output).strip().split("\n\n")
    print(f"{len(frames)} frames, {run.steps:,} moves of the machine")
    font = ImageFont.load_default(22)
    images = [draw(frame, pose, walls, font) for frame, pose in zip(frames, poses)]
    times = [900] + [170] * (len(images) - 2) + [1800]
    images[0].save(sys.argv[1], save_all=True, append_images=images[1:], duration=times, loop=0)


if __name__ == "__main__":
    main()
