"""The machine as shipped: its name, its description and the tests it carries."""
import json

from . import automasm
from .assembler import assemble
from .blocks import build
from .compiler import compile_source
from .isa import INSTRUCTIONS

ABOUT = """\
A CPU built as a Turing machine with 15 tapes. Any word size: the seed's length sets it.

Tapes: 1 program, 2 ACC, 3 flags, 4 operand, 5 RAM, 6 counter, 7 X, 8 stack, 9 input, 10 output, 11 the number of the RAM word under the head (low bit first), 12 scratch, 13 Y, 14 code being written, 15 the data tape, which has no end.

A program is ^ flag # seed # then instructions, ending in !, then input words with semicolons between. flag is f or g, seed is the starting ACC. An instruction is OP # operand # with the trailing #, numbered from 0. Numbers are binary; short ones are filled with zeros. RAM, X and Y start at 0.

A value v is a constant, @n for RAM[n], x for X, * for RAM[X] or yn for RAM[Y + n]. An address is n, * or yn.
I v: ACC = v. T a: store ACC. A S N O X m C v: add, subtract, and, or, xor, multiply, compare. a s v: add and subtract with carry.
< > shift. U V: ACC to X, X to ACC. t u: ACC to Y, Y to ACC. i d: X up, down. y v: Y = Y + v. p q: push, pop.
P B Q G H Y n: jump always, if equal, not equal, at least, below, carry. n can also be +n, skip n, or -n, go back n. W: jump to X. K n: call. R: return. Z: halt.
? read a word, with the carry set when there is none. . write ACC. & s: print the symbol s; / is a new line.
e s: write s on the code tape. w s: write s and #. b: write ACC and #. l n: put the code tape in the program from instruction n on, and go there.
r v: read, write the data tape's cell. ] [ move its head right, left, with the carry set at the left end.
An operation without an operand is written with a 0. L D E M J are short forms from earlier versions: load, load and store at X, skip d, and skip d if at least."""


def checked(source, want, inputs=(), width=8):
    """A word that is accepted only if the program ends with `want` in ACC."""
    check = f"\nCMP #{want}\nBEQ right\nPOP\nright: HLT"  # popping an empty stack gets the machine stuck
    return assemble(f".width {width}\n{source}{check}").word(inputs)


def compiled(source, want):
    assembly = compile_source("#width 8\n" + source)
    return assemble(assembly.replace("        HLT", f"        CMP #{want}\n        BEQ right\n        POP\nright: HLT", 1)).word()


def tests():
    """(label, word) pairs the machine has to accept."""
    return [
        ("add", checked("LDA #5\nADD #6", 11)),
        ("add wraps", checked("LDA #200\nADD #100", 44)),
        ("subtract wraps", checked("LDA #3\nSUB #5", 254)),
        ("and", checked("LDA #12\nAND #10", 8)),
        ("or", checked("LDA #12\nOR #3", 15)),
        ("xor", checked("LDA #12\nXOR #10", 6)),
        ("multiply", checked("LDA #13\nMUL #11", 143)),
        ("multiply keeps the low bits", checked("LDA #200\nMUL #3", 88)),
        ("shifts", checked("LDA #5\nSHL\nSHL\nSHR", 10)),
        ("16-bit add", checked("LDA #40000\nADD #12345", 52345, width=16)),
        ("carry into a second word", checked("LDA #200\nADD #100\nLDA #1\nADC #2", 4)),
        ("borrow from a second word", checked("LDA #1\nSUB #2\nLDA #9\nSBC #3", 5)),
        ("store and load", checked("LDA #7\nSTA 3\nLDA #0\nLDA 3", 7)),
        ("an unused word is 0", checked("LDA #9\nLDA 7", 0)),
        ("RAM head goes ahead and back", checked("LDA #1\nSTA 9\nLDA #2\nSTA 3\nLDA #4\nSTA 12\nLDA 3\nADD 9\nADD 12", 7)),
        ("RAM at X", checked("LDA #2\nTAX\nLDA #30\nSTA *X\nLDA X\nADD *X", 32)),
        ("RAM from Y", checked("LDA #20\nTAY\nLDA #7\nSTA Y+3\nADY #2\nLDA Y+1\nADD 23", 14)),
        ("X down past 0", checked("DEX\nTXA", 255)),
        ("Y goes down", checked("ADY #9\nADY #-4\nTYA", 5)),
        ("push and pop", checked("LDA #7\nPUSH\nLDA #1\nPUSH\nPOP\nPOP", 7)),
        ("loop back 10 times", checked("again: INX\nTXA\nCMP #10\nBNE again", 10)),
        ("call and return", checked("JMP go\ntwice: ADD X\nRET\ngo: LDA #4\nTAX\nCALL twice\nCALL twice", 12)),
        ("sum the input until it ends", checked(".var sum\nnext: IN\nBCS done\nADD sum\nSTA sum\nJMP next\ndone: LDA sum", 60, (10, 20, 30))),
        ("write an instruction, then run it", assemble(
            ".width 8\nLDA #40\nCALL go\nCMP #80\nBEQ right\nPOP\nright: HLT\n"
            "go: EMITOP A\nEMITW\nEMITOP R\nEMITOP 0\nLOAD END").word()),
        ("the data tape remembers", checked("TRIGHT\nTRIGHT\nLDA #1\nTPUT\nTLEFT\nTGET\nSTA 0\nTRIGHT\nTGET\nADD 0", 1)),
        ("the data tape's left end sets the carry", checked("TRIGHT\nTLEFT\nTLEFT\nLDA #0\nADC #0", 1)),
        ("compiled: recursive factorial of 5", compiled(
            "word f(word n) { if (n < 2) return 1; return n * f(n - 1); } word main() { return f(5); }", 120)),
        ("compiled: divide and remainder", compiled("word main() { word a = 200; return a / 7 + a % 7; }", 32)),
        ("legacy skips and indirect stores", "^f#00011#U#0#E#0#N#0#D#0#C#11#J#1#q#0#M#1#q#0#L#11#C#11#B#+1#q#0#!"),
    ]


def rejected():
    """Words that have to get the machine stuck: the tests above depend on it."""
    return [("a wrong answer is caught", checked("LDA #5\nADD #6", 12)), ("pop with nothing pushed", "^f#0000#q#0#!")]


def studio_lines():
    """For AutomataStudio 4.1: what each tape means, the screen and the keys. Version 4.0 cannot open a file with them."""
    yield 'show tape 1 as "Program", list split by "#", 2 to a row, skip 2, numbers in binary'
    ops = [f'{json.dumps(i.symbol)} as {json.dumps(i.name or i.does)}' for i in INSTRUCTIONS]
    for offset in range(0, len(ops), 8):
        yield "show tape 1 " + ", ".join(ops[offset:offset + 8])
    yield 'show tape 2 as "ACC", number'
    yield 'show tape 3 as "Flags", text'
    yield 'show tape 4 as "Operand", number'
    yield 'show tape 5 as "RAM", words split by ",", 8 to a row'
    yield 'show tape 7 as "X", number'
    yield 'show tape 10 as "Screen", a drawing, numbers end ";"'
    yield 'show tape 13 as "Y", number'
    yield 'step to "Fetch and Decode/fetch" as "Next instruction"'
    keys = dict(up=4, down=8, left=1, right=2, space=16, enter=32, backspace=127, escape=128, tab=129, mouse=130, nothing=0)
    keys.update((json.dumps(chr(i)), i) for i in range(33, 127) if not chr(i).isupper())
    yield 'keys to tape 9 at "Input and Output/read", ' + ", ".join(f'{name} as "{value:b};"' for name, value in keys.items())


def text(screen=False):
    source = automasm.write(build(), "STRAND-15", ABOUT, tests(), rejected())
    return source.replace("tapes 15\n", "\n".join(["tapes 15", *studio_lines(), ""]), 1) if screen else source
