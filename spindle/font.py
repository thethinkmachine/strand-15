"""Four by six bitmap font. Each hexadecimal digit is one scan line."""

CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:./-+!?<>=*_|(),#[]%"
ROWS = """
699F99 E9E99E 788887 E9999E F8E88F F8E888 789997 99F999 E4444E 311196
9ACCA9 88888F 9FF999 9DBB99 699996 E99E88 6999B7 E99EA9 78611E F66666
999996 999966 999FF9 996699 996666 F1248F
69BD96 4C444E E1168F E1611E 99F111 F8E11E 68E996 F12244 696996 699711
040040 000040 112488 000E00 04E400 444404 691204 248842 842248 0F0F00
0A4A00 00000F 444444 244442 422224 000044 5F5FA0 E8888E E2222E 912489
""".split()
FONT = dict(zip(CHARS, [int(r, 16) for r in ROWS], strict=True))
FONT[" "] = 0
# After the others, because a letter is found by looking through them in order
FONT.update(
    zip(
        "{};&'\"@$^~`\\",
        [int(r, 16) for r in "64C446 623226 040048 4A4AA5 440000 AA0000 69BB87 7A65E4 4A0000 005A00 840000 884211".split()],
        strict=True,
    )
)


LABELS = 200  # the shape of the first label. The kernel uses those before it.
# The colours of ink 0 to 15
PALETTE = """231537 fff2d3 ffbc22 5ee1be ea4058 2981da ffa7b7 ead1b9
3f3580 8850ab e97987 ffaf62 54397d 64464b 769ba9 ffffff""".split()


def outs(*values):
    return "".join(f"out({v});" for v in values)


def boxes(mask):
    """A letter as few boxes, each as wide and then as high as it can be."""
    left = {(i % 4, i // 4) for i in range(24) if mask >> (23 - i) & 1}
    while left:
        x, y = min(left, key=lambda p: (p[1], p[0]))
        found = []
        for w in range(1, 5):
            for h in range(1, 7):
                area = {(x + i, y + j) for i in range(w) for j in range(h)}
                if area <= left:
                    found.append((len(area), w, h, area))
        _, w, h, area = max(found, key=lambda f: f[0])
        left -= area
        yield x, y, w, h


def shapes(labels):
    """The kernel's letters(): the colours, and a shape for every letter and every label."""
    code = ""
    for i, c in enumerate(PALETTE):
        code += outs(3, i + 1, int(c[:2], 16), int(c[2:4], 16), int(c[4:], 16))
    for ch, mask in FONT.items():
        if mask:
            code += outs(10, ord(ch), 4, 6)
            for x, y, w, h in boxes(mask):
                code += outs(5, x, y) if w == h == 1 else outs(6, x, y, w, h)
            code += outs(11)
    for text, which in labels.items():
        code += outs(10, which, 5 * len(text), 6)
        for i, ch in enumerate(text):
            if ch != " ":
                code += outs(12, ord(ch), 5 * i, 0, 0)
        code += outs(11)
    return "void letters(){\n" + code + "\n}\n"
