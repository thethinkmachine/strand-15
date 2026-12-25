# How it works

The CPU is one deterministic Turing machine with 15 tapes, 179 states and 2,044 transitions. Its first tape holds a program; the transitions are the hardware.

## The tapes

| | Holds | Rests on |
| --- | --- | --- |
| 1 | the program | the opcode to run next |
| 2 | ACC | the left end |
| 3 | the last comparison, and the carry | the left end |
| 4 | the operand | the left end |
| 5 | RAM: words with commas between | the comma before the word used last |
| 6 | a counter, for jumps and addresses | the left end |
| 7 | X | the left end |
| 8 | the stack | the blank above its top |
| 9 | the input | the semicolon before the next word |
| 10 | the output | the blank after its end |
| 11 | the number of the RAM word under the head | the left end |
| 12 | scratch, for distances and products | the left end |
| 13 | Y | the left end |
| 14 | instructions being written | the blank after their end |
| 15 | the data tape: 0s and 1s with commas between | the comma before its cell |

## Three ideas keep it small

**Every head has a place to rest, and always rests on the same symbol.** A transition reads all 15 tapes at once. If an idle head could be on a 0 or a 1, every rule would be needed twice; with ten idle heads, a thousand times. So each idle head waits on a marker, and a rule only has to say something about the tapes it uses.

**Lengths are marked, not counted.** No state knows how wide a word is or how much RAM there is. Words end at a marker, so the same machine runs 1-bit and 64-bit programs. Memory grows when an address is used for the first time, by copying the width of ACC.

**A saved opcode replaces copied states.** All instructions share one unit that fetches operands. While it works, the opcode waits on top of the stack, so the unit does not have to remember, in its state, whom it is working for.

## An instruction, step by step

`ADD total`, with `total` at address 3:

1. **Fetch** reads `A`, pushes it on the stack, and hands over to the operand unit.
2. The **operand unit** sees `@`, so an address follows. The **memory unit** copies it to the counter.
3. The RAM head is still on the word used last. The unit subtracts that word's number from 3, and walks that many words ahead or back.
4. It copies the word to the operand tape. As the RAM head goes back over the word, the ACC head goes to its low bit.
5. The opcode is popped. The **ALU** adds bit by bit, moving left on both tapes, with the carry in its state.
6. The carry is written to the flags, and fetch reads the next opcode.

## Jumps

One unit does them all. A jump puts a number on the counter tape, and the unit steps over that many instructions, taking one off each time. A jump to a nearby label counts from where it is, ahead or back. An absolute jump goes back to the start first.

A call has to know its own instruction's number, to return. No tape has it, so the unit walks back to the start and counts, with the count growing on the stack.

## Loading code

`LOAD n` uses the same unit, with a mark left under the counter: when the count runs out, it finds the mark, and goes on to the loader instead of to fetch. The loader wipes the program from there on, copies the code tape in, and runs it.

## Is it Turing complete?

A program's RAM is limited by its word size, as in any computer. The data tape is not: it is as long as it needs to be. `programs/universal.c` simulates a two-symbol Turing machine on it, with the rules in RAM, and never counts how far it has gone except for the totals it prints. So a program can do whatever a Turing machine can, and the CPU is Turing complete without the usual "given enough memory".

## What it costs

Heads walk. Printing a symbol takes 4 moves, and loading a distant word takes thousands. These are from the example programs:

| Program | Instructions run | Moves | Moves for each |
| --- | --- | --- | --- |
| `sort.asm` | 391 | 29,725 | 76 |
| `primes.asm` | 1,158 | 125,443 | 108 |
| `hanoi.asm` | 378 | 51,911 | 137 |
| `rule110.asm` | 14,122 | 996,964 | 71 |
| `tour.c` | 25,563 | 5,197,296 | 203 |
| `universal.c` | 7,435 | 1,592,593 | 214 |
| `maze3d.asm` | 21,344 | 5,062,523 | 237 |
| `os.c` | 18,232 | 18,781,759 | 1,030 |

Distance in RAM is what costs most. In `os.c`, loads are 61% of all moves and stores another 15%: its variables are on both sides of a 400-word array, and the RAM head goes back and forth across it. A single call or return is dearer, at about 3,700 moves, because the unit walks to the start of the program and counts, but together they are only 8%.

## How it is tested

An emulator (`cpu/emulator.py`) says what each instruction should do. The tests run random programs, with every instruction and operand and seven word sizes, on both, and compare registers, flags, memory, output and tapes. Arithmetic is checked for every pair of 1-bit and 4-bit numbers, and the compiler with random expressions against Python's own arithmetic. The machine file also has tests of its own, which AutomataStudio can run.

This is testing, not proof. Nobody has proved the machine correct.
