"""Build the AutomataStudio 4.1 download after building the site and Spindle."""

import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from cpu.assembler import assemble
from cpu.image import text

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "spindle/out"
GUIDE = """STRAND-15 on AutomataStudio 4.1

Extract this ZIP first. Use a build with Play and .word support.

1. Open strand15.automasm in AutomataStudio. Check for 179 states and 2,044 transitions.
2. With STRAND-15 still active, use Open again and choose Spindle3.word.
   The run box should have {size} characters for the included build.
3. Choose Play in the Run panel. Wait for the desktop and the prompt for a key
   or the mouse. Click Notes and type. Esc closes a window. The mouse or arrow
   keys and Space work as a pointer. Files on this machine last for the run.
4. To switch programs, open a .word from Arcade on the same machine, then
   choose Play. Switching ends the previous run. Try maze.word or snake.word.

The .automasm file is the computer. The .word is its single-line program.
Use the extracted files unchanged. Opening the .word in a document editor,
or loading it on a different machine, will not start Spindle.

The website adds graphical views to the text output of chess, race and rogue.
AutomataStudio shows their text. Sunrift uses the small 25 x 15 setting and
can take many more steps than the other games.
"""


def build(target):
    machine = text(screen=True)
    rom = (OUT / "kernel.word").read_text()
    arcade = (ROOT / "site/arcade-data.js").read_text()
    games = json.loads(arcade.split("const ARCADE = ", 1)[1].strip().removesuffix(";"))
    with ZipFile(target, "w", ZIP_DEFLATED) as archive:
        archive.writestr("START-HERE.txt", GUIDE.format(size=f"{len(rom):,}"))
        archive.writestr("strand15.automasm", machine)
        archive.writestr("Spindle3.word", rom)
        for file, data in games.items():
            inputs = [36, 0, 1] if file == "sunrift.c" else []
            archive.writestr(f"Arcade/{Path(file).stem}.word", assemble(data["assembly"]).word(inputs))
        for name in ("LICENSE", "NOTICE"):
            archive.write(ROOT / name, name)


if __name__ == "__main__":
    build(OUT / "STRAND-15-AS41.zip")
