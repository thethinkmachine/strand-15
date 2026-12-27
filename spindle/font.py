"""Four by six bitmap font. Each hexadecimal digit is one scan line."""

import re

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


def art(src):
    def label(m):
        code = ""
        for ch in m[1]:
            v = FONT[ch]
            code += f"out({0x9000 + (v >> 16)});out({v & 65535});"
        return code

    src = re.sub(r'LABEL\("([^"]*)"\)', label, src)
    src += "\nvoid glyph(word v){if(v>=97 && v<=122)v-=32;\n"
    for ch, n in FONT.items():
        src += f"if(v=={ord(ch)}){{out({0x9000 + (n >> 16)});out({n & 65535});return;}}\n"
    return src + "out(36864);out(0);}\n"
