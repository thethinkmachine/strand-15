"""Spindle's 16-bit layout pass. Every transformation emits ordinary STRAND-15 assembly."""

import re

# RAM keeps its last head position. Surround the base of the call frames with the
# data touched by input, redraw and shell loops. Leave all 384 frame words intact.
NEAR = """
    arena arg nm hist buf record par tab length flag owner stamp link labels names
    aliases studio card windows vars grid opened cursor
    kind extent pendingmail outcome task pc ptr used user blocked job parent priority wake mail raw
"""
HOT = """
    zorder px py ci ce hpos hsel oldlen cmd scan a b tail jlen err highwater quota file
    host live running residents uid count session cur cwd tick fault
    editorlen contactlen compiled notelen pen slider tg tx ty
    gui focus zcount zmin drawn stale wet arrow held mx my typing was step
    dragging dx dy nx ny noteslot notetop noteused noteinit notereset
"""
# CALL and RET both go via ROM zero. Keep high-frequency routines there, including
# routines that make calls in loops. The cold label dictionary stays at the end.
EARLY = """
    main frame notekey letter pointer tempo steer event patch click raiseapp dismiss cyclewin
    digits window calculate put num number hash skip setargs newline
    initdisk mount lookup create path readable writable commit store readfile
    space takechar token ins expression tinycc header loadapp
    dispatch execute fscmd mathcmd tool copyline recall
    desktop begin background openapp redraw title notesview appinit panel
    schedule quantum launch finish control jobs appbase slice3 appinput formula required
"""


def layout(asm):
    asm = asm.replace(".var FRAMES\n", ".array FRAMES 384\n")
    fields = {}

    def collect(m):
        fields[m[1]] = m[0]
        return ""

    asm = re.sub(r"^\.(?:var|array) (g_\w+|FRAMES)\b.*\n", collect, asm, flags=re.M)
    # Scalars in the expression parser belong with the other globals too.
    order = ["g_" + f for f in HOT.split()] + ["FRAMES"] + ["g_" + f for f in NEAR.split()]
    order = ["g_line", "g_noteoffset", "g_notes"] + order
    order = [k for k, v in fields.items() if v.startswith(".var") and k not in order] + order
    order = ["g_image", "g_page", "g_history", "g_pixels", "g_csource", "g_occupied", "g_dotbits"] + order
    prefix = "".join(fields.pop(f) for f in order)
    scratch = ".var T S\n.var DIVN DIVD DIVR DIVI\n"
    assert asm.count(scratch) == 1
    asm = asm.replace(scratch, prefix.replace(".array FRAMES", scratch + ".array FRAMES") + "".join(fields.values()))
    parts = re.split(r"^(?=f_\w+:)", asm, flags=re.M)
    functions = {s[2 : s.index(":")]: s for s in parts[1:]}
    assert all(s.rstrip().endswith("RET") for s in functions.values())
    # A function with a single static call site can only return to that
    # site. Use relative branches in both directions instead of walking
    # back to ROM zero to push and recover the absolute instruction index.
    calls = re.findall(r"^        CALL f_(\w+)$", asm, re.M)
    direct = {name for name in functions if name != "main" and calls.count(name) == 1}
    for name in direct:
        functions[name] = functions[name].replace("        RET\n", f"        JMP resume_{name}\n")

    def branch(m):
        return f"        JMP f_{m[1]}\nresume_{m[1]}:" if m[1] in direct else m[0]

    asm = parts[0] + "".join(functions.pop(k) for k in EARLY.split()) + "".join(functions.values())

    asm = re.sub(r"^        CALL f_(\w+)$", branch, asm, flags=re.M)

    # STA leaves the value in ACC. OUT does too. Labels interrupt both patterns.
    asm = re.sub(r"^(        STA ([\w+]+)\n)        LDA \2\n", r"\1", asm, flags=re.M)
    asm = re.sub(
        r"^(        LDA (#\d+)\n        OUT\n)(?:        LDA \2\n        OUT\n)+",
        lambda m: m[1] + "        OUT\n" * (m[0].count("OUT") - 1),
        asm,
        flags=re.M,
    )
    return asm
