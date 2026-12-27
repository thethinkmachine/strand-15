"""Build the lab's interpreter as a virtual 16-bit console computer."""

from pathlib import Path

from cpu.assembler import assemble
from cpu.compiler import compile_source


def nested(base: Path):
    src = (base.parent / "programs/lab/interpreter.c").read_text()
    src = src.replace("OUT displays decimal.", "OUT writes to the console device.")
    src = src.replace("code[1024], value[1024], mode[1024]", "code[65536], value[65536], mode[65536]")
    src = src.replace("size>=1024", "size>=65536")
    src = src.replace("addresses[512], ram[512], count", "ram[65536], count")
    src = src[: src.index("word memory(")] + "word memory(word a){return a&65535;}\n" + src[src.index("void push(") :]
    src = src[: src.index("    c=get();\n    while(c!=EOF")] + src[src.index("    while(pc<size)") :]
    src = src.replace("steps++>=20000", "steps++>=500000")
    src = src.replace("carry=ri==ni;if(!carry)acc=input[ri++];", "w=in();carry=w==EOF;if(!carry)acc=w&mask;")
    src = src.replace("num(acc);out(' ');", "out(acc);")
    (base / "out/guest.c").write_text(src)
    return assemble(compile_source(src)).word()
