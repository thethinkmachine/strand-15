"""Draw the pictures of programs/city.c: write its tables of colours and rectangles. Run it after changing a picture here.

A picture is a list of rectangles, painted in order. In the program, each takes two words:
x + 64*y + 4096*(colour & 15), then (width - 1) + 64*(height - 1) + 4096*(colour >> 4)."""

import re
from pathlib import Path

PROGRAM = Path(__file__).resolve().parent.parent / "programs" / "city.c"

# These get darker at night
GROUND = dict(
    road="4d4a5c", line="ffe060", pave="d8c8c0", kerb="b8a8a8", palm="2f9a50", leaf="62c868", trunk="9a6a48", sea="18a8c8", deep="1094ba",
    foam="8ae8ec", sand="ffe0a0", dune="f0c888", swamp="4f8a60", bog="3a7058", reed="a0b458", grass="6cc060", lawn="54ac54",
    pink="ff9ec0", rose="c86890", teal="70d8c8", lagoon="3a9a98", cream="ffe08c", ochre="c89848", violet="9c90d8", plum="5c50a0",
    shell="f4f0e8", grey="a8a0a8", slate="6a6478", mint="d0e8c0", moss="78a880", pool="40e0e8", coral="ff7058", shade="383448",
    peach="f8b080", wood="c08860")
# These do not
BRIGHT = dict(
    window="d8f8ff", hot="ff3090", ice="40e8ff", ultra="b070ff", lime="50ff90", amber="ff9030", red="ff3040", white="ffffff",
    dark="201830",
    lamp="fff0b0", skin="e8b088", hair="4a2c20", star="ffd040", dim="3a2048", blue="4060ff", scales="60a030", glass="304060",
    jeans="3858a0",
    paint1="ff4070", paint2="20c8c0", paint3="ffd030", paint4="f8f8f8", paint5="8050e0", paint6="ff8020", paint7="3070f0",
    paint8="60d060",
    al="20d0c0", ada="ff50a0", police="f0f0ff", boat="f8f8f8", airboat="c0b070")
NAMES = [None, *GROUND, *BRIGHT]
COLOUR = {name: i for i, name in enumerate(NAMES)} | {"paint": 127}


def palm(x, y):
    return [(x + 3, y + 4, 2, 6, "trunk"), (x, y + 2, 8, 2, "palm"), (x + 3, y - 1, 2, 7, "palm"), (x + 1, y, 6, 1, "leaf"),
            (x, y + 4, 2, 2, "palm"), (x + 6, y + 4, 2, 2, "palm"), (x + 3, y + 2, 2, 1, "leaf")]


def street():
    out = [(0, 0, 64, 20, "road"), (0, 20, 20, 44, "road"), (20, 20, 44, 44, "pave"), (20, 20, 44, 1, "kerb"), (20, 20, 1, 44, "kerb"),
           (20, 63, 44, 1, "kerb"), (63, 20, 1, 44, "kerb")]
    out += [(x, 9, 6, 2, "line") for x in (28, 40, 52)] + [(9, y, 2, 6, "line") for y in (28, 40, 52)]
    out += [(21, y, 3, 2, "pave") for y in (1, 5, 13, 17)] + [(x, 21, 2, 3, "pave") for x in (1, 5, 13, 17)]
    return out


def house(roof, wall, neon, *more, floors=2):
    """A block with a flat roof, and a wall with windows that faces down"""
    top = 60 - 5 * floors
    out = street() + [(26, 26, 37, 36, "shade"), (24, 24, 36, top - 24, roof), (24, 24, 36, 1, "shell"), (24, 24, 1, top - 24, "shell"),
                      (24, top, 36, 60 - top, wall), (24, top - 1, 36, 1, neon)]
    for floor in range(floors):
        out += [(x, top + 1 + 5 * floor, 3, 3, "window") for x in range(26, 57, 5)]
    return out + list(more)


def pool(x, y):
    return [(x - 1, y - 1, 18, 11, "shell"), (x, y, 16, 9, "pool"), (x + 2, y + 2, 5, 1, "white"), (x + 9, y + 5, 5, 1, "white")]


def parasol(x, y, colour):
    return [(x + 1, y + 1, 7, 7, "dune"), (x + 1, y, 5, 7, colour), (x, y + 1, 7, 5, colour), (x + 3, y, 1, 7, "white"),
        (x, y + 3, 7, 1, "white")]


def waves(shift):
    out = [(0, 0, 64, 64, "sea")]
    for y in range(4, 64, 10):
        x = (y * 7 + shift) % 52
        out += [(x, y, 10, 1, "foam"), (x + 2, y + 1, 6, 1, "deep"), ((x + 30) % 56, y + 5, 7, 1, "deep")]
    return out


VI = [(28, 28, 3, 9, "hot"), (31, 35, 3, 4, "hot"), (34, 38, 3, 3, "hot"), (37, 35, 3, 4, "hot"), (40, 28, 3, 9, "hot"),
    (46, 28, 9, 2, "ice"), (49, 30, 3, 9, "ice"), (46, 39, 9, 2, "ice")]
BLOCKS = [
    waves(0),
    [(0, 0, 64, 64, "sand"), (8, 6, 14, 2, "dune"), (40, 14, 12, 2, "dune"), (4, 44, 10, 2, "dune"), (36, 56, 16, 2, "dune"),
        *parasol(14, 20, "coral"), *parasol(44, 34, "teal"), (26, 22, 4, 8, "pink"), (53, 42, 4, 8, "ice"), *palm(30, 42),
        *palm(52, 4)],
    [(0, 0, 64, 64, "swamp"), (4, 8, 22, 8, "bog"), (34, 26, 24, 10, "bog"), (8, 46, 26, 9, "bog"), (30, 6, 1, 6, "reed"),
        (33, 4, 1, 8, "reed"), (36, 7, 1, 5, "reed"), (12, 30, 1, 7, "reed"), (15, 28, 1, 9, "reed"), (48, 48, 1, 7, "reed"),
        (51, 46, 1, 9, "reed"), (22, 20, 5, 3, "lawn"), (44, 14, 6, 3, "lawn"), (40, 56, 5, 3, "lawn"), (18, 10, 4, 2, "pink")],
    street() + [(24, 24, 36, 36, "grass"), (26, 50, 14, 2, "lawn"), (44, 27, 12, 2, "lawn"), (40, 24, 3, 36, "dune"),
        (24, 41, 36, 3, "dune"), (36, 37, 11, 11, "shell"), (38, 39, 7, 7, "pool"), (41, 41, 1, 3, "white"), *palm(27, 28),
        *palm(50, 30), *palm(48, 49)],
    house("pink", "rose", "ice", *pool(32, 31), (28, 42, 5, 3, "coral"), (36, 42, 5, 3, "coral"), (52, 28, 5, 5, "rose")),
    house("teal", "lagoon", "hot", (28, 28, 28, 2, "shell"), (28, 32, 28, 2, "shell"), (30, 38, 7, 7, "lagoon"),
        (32, 40, 3, 3, "shell"), *palm(48, 38)),
    house("cream", "ochre", "ice", (28, 28, 10, 8, "ochre"), (29, 29, 8, 2, "shell"), (44, 30, 8, 8, "peach"), (46, 32, 4, 4, "ochre"),
        (28, 41, 22, 2, "peach")),
    house("violet", "plum", "ultra", (30, 28, 24, 12, "plum"), (32, 30, 20, 8, "violet"), (38, 31, 2, 6, "shell"),
        (44, 31, 2, 6, "shell"), (40, 33, 4, 2, "shell"), floors=4),
    house("shell", "grey", "hot", (28, 28, 28, 15, "hot"), (30, 30, 24, 11, "dark"), (32, 32, 4, 1, "lime"), (35, 32, 1, 3, "lime"),
        (32, 35, 4, 1, "lime"), (32, 35, 1, 4, "lime"), (32, 38, 4, 1, "lime"), (39, 32, 1, 4, "lime"), (39, 35, 4, 1, "lime"),
        (42, 32, 1, 7, "lime"), (46, 32, 1, 7, "ice"), (49, 32, 1, 7, "ice"), (46, 35, 4, 1, "ice")),
    house("grey", "slate", "amber", (30, 28, 24, 15, "slate"), (34, 34, 14, 7, "amber"), (37, 31, 9, 4, "amber"),
        (39, 32, 5, 2, "glass"), (35, 40, 4, 3, "dark"), (43, 40, 4, 3, "dark"), (50, 29, 2, 2, "ice"), (52, 32, 2, 2, "hot"),
        (50, 35, 2, 2, "lime")),
    house("mint", "moss", "lime", (34, 28, 16, 16, "moss"), (37, 30, 10, 2, "star"), (37, 30, 2, 6, "star"), (37, 35, 10, 2, "star"),
        (45, 35, 2, 6, "star"), (37, 40, 10, 2, "star"), (41, 28, 2, 16, "star")),
    house("shell", "grey", "red", (34, 28, 16, 16, "white"), (39, 29, 6, 14, "red"), (35, 33, 14, 6, "red")),
    waves(0) + [(0, 0, 64, 20, "road"), (0, 20, 64, 2, "pave"), (0, 22, 64, 3, "deep"),
        (0, 0, 64, 1, "pave")] + [(x, 9, 6, 2, "line") for x in (4, 20, 36, 52)],
    house("dark", "plum", "hot", *VI),
    [],
    waves(17),
]

CAR = [(4, 1, 8, 14, "dark"), (5, 0, 6, 16, "paint"), (4, 2, 8, 12, "paint"), (5, 4, 6, 3, "glass"), (5, 11, 6, 2, "glass"),
    (5, 0, 2, 1, "lamp"), (9, 0, 2, 1, "lamp"), (5, 15, 2, 1, "red"), (9, 15, 2, 1, "red"), (3, 3, 1, 3, "dark"), (12, 3, 1, 3, "dark"),
    (3, 10, 1, 3, "dark"), (12, 10, 1, 3, "dark")]
COP = [*CAR[:1], (5, 0, 6, 16, "police"), (4, 2, 8, 12, "police"), (4, 1, 8, 3, "dark"), (4, 13, 8, 2, "dark"), (5, 4, 6, 3, "glass"),
    (4, 8, 8, 2, "paint"), (7, 8, 2, 2, "white"), *CAR[5:]]
SHIP = [(5, 13, 6, 3, "foam"), (7, 0, 2, 2, "paint"), (6, 2, 4, 2, "paint"), (5, 4, 6, 10, "paint"), (4, 6, 8, 7, "paint"),
    (6, 5, 4, 7, "wood"), (6, 6, 4, 2, "glass")]


def turned(picture):
    """A quarter to the right, so that what faced up faces right"""
    return [(16 - y - h, x, h, w, colour) for x, y, w, h, colour in picture]


def person(step, long):
    legs = [(6, 10, 2, 3 - step, "jeans"), (8, 10, 2, 2 + step, "jeans")]
    return [(5, 13, 6, 1, "shade"), *legs, (5, 6, 6, 5, "paint"), (4, 7, 1, 3, "skin"), (11, 7, 1, 3, "skin"), (6, 3, 4, 4, "skin"),
        (6, 2, 4, 2, "hair")] + ([(5, 3, 1, 5, "hair"), (10, 3, 1, 5, "hair")] if long else [])


def helicopter(blade):
    return [(7, 1, 2, 14, "dark"), (5, 3, 6, 7, "police"), (6, 3, 4, 3, "glass"), (5, 13, 6, 1, "police"), (6, 8, 4, 1, "blue"), blade]


SPRITES = [
    CAR, turned(CAR), COP, turned(COP), SHIP, turned(SHIP), person(0, False), person(1, False), person(0, True), person(1, True),
    [(0, 7, 4, 2, "scales"), (3, 6, 8, 4, "scales"), (10, 6, 6, 1, "scales"), (10, 9, 6, 1, "scales"), (10, 7, 4, 2, "scales"),
        (11, 6, 1, 1, "star"), (4, 5, 2, 1, "moss"), (8, 5, 2, 1, "moss"), (4, 10, 2, 1, "moss"), (8, 10, 2, 1, "moss")],
    helicopter((0, 6, 16, 1, "window")), helicopter((7, 0, 2, 13, "window")),
    [(5, 1, 6, 14, "amber"), (1, 5, 14, 6, "amber"), (3, 3, 10, 10, "amber"), (5, 4, 6, 8, "star"), (4, 5, 8, 6, "star"),
        (6, 6, 4, 4, "white")],
    [(3, 6, 3, 4, "skin"), (2, 6, 2, 4, "hair"), (6, 5, 5, 6, "paint"), (11, 6, 4, 2, "jeans"), (11, 9, 4, 2, "jeans")],
    [(7, 3, 2, 2, "star"), (6, 5, 4, 2, "star"), (3, 6, 10, 2, "star"), (5, 8, 6, 2, "star"), (4, 10, 3, 2, "star"),
        (9, 10, 3, 2, "star")],
    [(7, 3, 2, 2, "dim"), (6, 5, 4, 2, "dim"), (3, 6, 10, 2, "dim"), (5, 8, 6, 2, "dim"), (4, 10, 3, 2, "dim"), (9, 10, 3, 2, "dim")],
    [(5, 1, 6, 8, "hot"), (4, 2, 8, 6, "hot"), (6, 9, 4, 2, "hot"), (7, 11, 2, 3, "hot"), (6, 3, 4, 4, "white")],
]

# The letters of HALTED and REJECTED
H, V = (3, 1, 11, 3), (3, 1, 3, 14)
LETTERS = dict(
    H=[V, (11, 1, 3, 14), (3, 7, 11, 3)], A=[V, (11, 1, 3, 14), H, (3, 7, 11, 3)], L=[V, (3, 12, 11, 3)], T=[H, (7, 1, 3, 14)],
    E=[V, H, (3, 7, 9, 2), (3, 12, 11, 3)], D=[V, (3, 1, 9, 3), (3, 12, 9, 3), (11, 3, 3, 10)], R=[V, H, (11, 1, 3, 8), (3, 7, 9, 3),
    (10, 9, 3, 6)],
    J=[(11, 1, 3, 14), (3, 12, 11, 3), (3, 9, 3, 4)], C=[V, H, (3, 12, 11, 3)])
SPRITES += [[(x - 1, y + 1, w, h, "dark") for x, y, w, h in letter] + [(*box, "paint") for box in letter] for letter in LETTERS.values()]


def words(values, width=10):
    lines = [", ".join(values[i:i + width]) for i in range(0, len(values), width)]
    return "    " + ",\n    ".join(lines)


def table():
    def colours(names):
        return [f"0x{(int(v[:2], 16) >> 3) << 11 | (int(v[2:4], 16) >> 2) << 5 | int(v[4:], 16) >> 3:04x}" for v in names.values()]
    data = [str(len(BLOCKS + SPRITES))]
    for picture in BLOCKS + SPRITES:
        data.append(str(len(picture)))
        for x, y, w, h, colour in picture:
            assert 0 <= x and 0 <= y and w > 0 and h > 0 and x + w <= 64 and y + h <= 64, (x, y, w, h, colour)
            c = COLOUR[colour]
            data += [f"0x{x + 64 * y + 4096 * (c & 15):04x}", f"0x{w - 1 + 64 * (h - 1) + 4096 * (c >> 4):04x}"]
    return (f"const GROUND = {len(GROUND)}; const COLOURS = {len(NAMES) - 1}; const DRAWN = {len(data)};\n"
            f"word palette[] = {{\n{words(colours(GROUND) + colours(BRIGHT))}}};\nword pictures[] = {{\n{words(data, 16)}}};\n")


def main():
    text = PROGRAM.read_text(encoding="utf-8")
    text = re.sub(r"(?<=// ---- drawn by scripts/draw_city.py ----\n).*?(?=// ---- up to here ----)", lambda _: table(), text, flags=re.S)
    PROGRAM.write_text(text, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
