"""The strand15 command."""
import argparse
import sys
import time
from pathlib import Path

from . import image
from .assembler import AssemblyError, assemble
from .blocks import build
from .compiler import CompileError, compile_source
from .decompiler import DecompileError, decompile, disassemble
from .emulator import emulate, readable
from .fuzz import difference, words
from .turing import runner


def load(path):
    """An assembled program, from assembly or C-like source."""
    source = Path(path).read_text()
    return assemble(compile_source(source) if path.endswith(".c") else source)


def inputs(args):
    text = Path(args.text_file).read_text() if args.text_file else args.text_input
    keys = {" ": 16, "\n": 32} if args.typed else {}  # as a keyboard sends them, docs/screen.md
    return [int(n, 0) for n in args.input.split()] + [keys.get(c, ord(c)) for c in text]


def command_run(args):
    word = load(args.program).word(inputs(args))
    began = time.time()
    if args.machine:
        result = runner(build()).run(word, args.max or 10**10)
        note = f"{result.status} after {result.steps:,} moves of the machine"
        if result.status == "stuck":
            note += f", in {result.state!r}"
    else:
        result = emulate(word, args.max or 10**8)
        note = f"{result.status} after {result.instructions:,} instructions"
    print(readable(result.output, args.text).rstrip("\n"))
    print(f"[{note}, {time.time() - began:.1f} s]", file=sys.stderr)
    return result.status != "halted"


def command_word(args):
    print(load(args.program).word(inputs(args)))


def command_asm(args):
    print(compile_source(Path(args.program).read_text()), end="")


def command_back(args):
    """from a machine word, assembly or C, to assembly or C"""
    source = Path(args.program).read_text()
    if args.program.endswith(".c"):
        source = compile_source(source)
    if args.back is disassemble and not source.lstrip().startswith("^"):
        source = assemble(source)
    print(args.back(source), end="")


def command_image(args):
    Path(args.output).write_text(image.text(args.screen))
    states, rules = build().size()
    print(f"{args.output}: {states} states, {rules:,} transitions")


def command_fuzz(args):
    machine, end = runner(build()), time.time() + args.seconds
    tried = skipped = 0
    for word in words(args.seed):
        if time.time() > end:
            break
        problem = difference(machine, word)
        if problem == "skipped":
            skipped += 1
            continue
        tried += 1
        if problem:
            print(f"{word}\n{problem}")
            return 1
    print(f"{tried:,} programs, no differences ({skipped:,} skipped: they never end)")
    return 0


def main(argv=None):
    parser = argparse.ArgumentParser(prog="strand15", description="A CPU built as a Turing machine.")
    commands = parser.add_subparsers(required=True, metavar="command")

    def command(name, function, summary, program=True, data=False):
        sub = commands.add_parser(name, help=summary, description=summary)
        sub.set_defaults(function=function)
        if program:
            sub.add_argument("program", help="a .asm or .c file" + ("" if function is not command_back else ", or one with a machine word"))
        if data:
            sub.add_argument("--input", default="", metavar="NUMBERS", help='input words, like "3 1 2"')
            sub.add_argument("--text-input", default="", metavar="TEXT", help="input letters")
            sub.add_argument("--text-file", metavar="FILE", help="input letters from a file")
            sub.add_argument("--typed", action="store_true", help="the letters as keys, for a program that is typed into")
        return sub

    run = command("run", command_run, "run a program", data=True)
    run.add_argument("--machine", action="store_true", help="on the Turing machine itself, not the emulator")
    run.add_argument("--text", action="store_true", help="show output words as letters")
    run.add_argument("--max", type=int, metavar="N", help="give up after N instructions, or moves with --machine")
    command("word", command_word, "print what to put on the machine's first tape", data=True)
    command("asm", command_asm, "compile C-like source to assembly")
    sub = command("disassemble", command_back, "turn a machine word back into assembly")
    sub.set_defaults(back=disassemble)
    sub = command("decompile", command_back, "turn a compiled program back into C-like source")
    sub.set_defaults(back=decompile)
    sub = command("image", command_image, "write the machine as an .automasm file", program=False)
    sub.add_argument("-o", "--output", default="machine/strand15.automasm")
    sub.add_argument("--screen", action="store_true", help="with the screen and the keys, for AutomataStudio 4.1")
    fuzz = command("fuzz", command_fuzz, "compare the machine with the emulator on random programs", program=False)
    fuzz.add_argument("--seconds", type=float, default=30)
    fuzz.add_argument("--seed", type=int, default=1)

    args = parser.parse_args(argv)
    try:
        return int(args.function(args) or 0)
    except (AssemblyError, CompileError, DecompileError, ValueError, OSError) as error:
        print(f"strand15: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
