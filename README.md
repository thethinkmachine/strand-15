# STRAND-15: A Self-Modifying, Variable-Word-Size Computer Implemented as a Multitape Turing Machine

*Computation, woven from first principles.*

By [Shreyan Chaubey](https://github.com/thethinkmachine)

A CPU built as a multi-tape Turing machine. It has registers, RAM, a stack, multiplication, input and output, and it is nothing but states, tapes and 2,044 transitions.

![A walk through a 3D maze, drawn as text](docs/media/maze.gif)

*Each of these 103 frames was drawn by the Turing machine, in about 6 million moves. The colours and the map were added.*

- **A real instruction set.** 43 instructions, much like a MOS 6502's, with any word size.
- **An assembler and a small C-like language**, with functions, recursion, arrays and pointers.
- **It can write its own programs.** `programs/os.c` reads assembly as text, assembles it on the CPU and runs it.
- **It is Turing complete**, without the usual "given enough memory": one of its tapes has no end.
- **Tested against an emulator** with random programs. It has not been proved correct.

## Try it

[The website](https://thethinkmachine.github.io/strand-15/) runs the machine in your browser, with twelve games, from an open city to chess, and [a lab](docs/lab.md) of 19 programs, including a learning maze, a tape filesystem and a compiler that compiles itself. You can also [write your own program there](https://thethinkmachine.github.io/strand-15/#write), watch it compile, and turn machine code back into C.

It also boots an operating system. [Spindle 3](docs/spindle.md) has [a desktop and a shell](https://thethinkmachine.github.io/strand-15/#os), and builds into a disk image for a virtual PC.

It needs Python 3.10 or later, and nothing else. With a C compiler installed, the Turing machine runs much faster.

```sh
git clone https://github.com/thethinkmachine/strand-15
cd strand-15
pip install .

strand15 run programs/sort.asm --input "9 3 7 1"
strand15 run programs/maze3d.asm --input "3 3 3 3 1 1 1"      # 1 forward, 2 left, 3 right
strand15 run programs/os.c --text --typed --text-file programs/os-example.txt
```

`strand15 run` uses the emulator. Add `--machine` to run the Turing machine itself, move by move.

## Write a program

```asm
; the sum of the input
.width 16
.var total
next:   IN              ; the carry is set when there is no more
        BCS done
        ADD total
        STA total
        JMP next
done:   LDA total
        OUT
```

```c
word factorial(word n) { if (n < 2) return 1; return n * factorial(n - 1); }
void main() { out(factorial(in())); }
```

```sh
strand15 run sum.asm --input "10 20 30" --machine
strand15 run factorial.c --input 8 --machine
```

## The programs

| | |
| --- | --- |
| `maze3d.asm` | a 3D maze to walk through |
| `sunrift.c` | fly, mine and build on a 3D island |
| `city.c` | Grand Tape Auto VI, a parody: an open city with cars, boats, robberies and six wanted stars |
| `canyon.c` | fly a glider through a 3D canyon |
| `trench.c` | shoot turrets along a trench in space |
| `rally.c` | race a car against the clock at night |
| `tunnel.c` | spin round a tunnel to get through its gates |
| `marble.c` | roll and jump a marble over floating tiles |
| `maze.c` | find the gems and the exit in random 3D mazes |
| `snake.c` | steer the snake, eat fruit and avoid its tail and the rocks |
| `race.c` | hold the bends of a race track, one turn per key |
| `rogue.c` | three floors of goblins, potions and gold |
| `chess.c` | play chess against the machine or a friend |
| `os.c` | reads, assembles and runs programs, one after another |
| `universal.c` | simulates any two-symbol Turing machine whose rules fit in RAM, on a tape with no end |
| `tour.c` | the language in one page: quicksort, recursion, pointers |
| `sort.asm`, `primes.asm`, `hanoi.asm`, `rule110.asm` | the classics |

## The machine

[`machine/strand15.automasm`](machine/strand15.automasm) is the whole CPU as text. [AutomataStudio](https://github.com/thethinkmachine/AutomataStudio) 4 opens it, and its command line runs it:

```sh
automata test machine/strand15.automasm
automata run machine/strand15.automasm "$(strand15 word programs/sort.asm --input '9 3 7')"
```

Long programs need `--max-steps`, which is 100,000 if it is left out.

| | |
| --- | --- |
| Tapes | 15 |
| States | 179, in 13 blocks |
| Transitions | 2,044, deterministic |
| Word size | any: the program says |

The file is generated. The source is [`cpu/blocks/`](cpu/blocks), one module for each part of the CPU, and `strand15 image` writes it again.

## History

This started as a side effect. I was adding Turing machine support to [AutomataStudio](https://github.com/thethinkmachine/AutomataStudio) when a thought stopped me: if a Turing machine can compute anything, why not build a CPU out of one?

My first CPU was a stored-program computer on a single tape. It worked, and it was painfully slow. It pushed AutomataStudio's simulator to its limits, which turned out to be a gift. Chasing that slowness led me to optimise the execution engine, and the whole application became significantly faster.

The CPU itself still spent most of its time walking up and down one tape. I realised that with several tapes side by side, each with its own head, there would be far less distance to travel. I tried it, and it did run faster.

That became MTM-5, and then MTM-8, which had 8 tapes, 19 opcodes, 614 states and 19,191 transitions. It was surprisingly capable. It could run simple programs with calculations, loops, jumps, and reads and writes to a tape. It was also so large that I could no longer comprehend it.

A few months later came MTM-15. A redesign of the architecture brought it down to 179 states and 2,044 transitions, about a ninth as many transitions as MTM-8. Despite being considerably smaller, it could do far more. It had 15 tapes, 43 instructions, arbitrary word sizes, RAM, a stack, multiplication, and the ability to write and execute its own programs.

By then it had outgrown a version number for a name, so I now call it STRAND-15.

There is still room for improvement, and I probably won't stop until it can run Doom one day, lol.

## Read more

- [How it works](docs/design.md): the tapes, what keeps it small, and what it costs
- [The instruction set](docs/instructions.md)
- [The language](docs/language.md)
- [The screen and the keyboard](docs/screen.md): how a program draws, and what it is given when a key is pressed
- [Spindle 3](docs/spindle.md): the operating system, its limits, and how to build it

## Work on it

```sh
pip install -e ".[dev]"
pytest
ruff check .
strand15 fuzz --seconds 60        # random programs, on the machine and on the emulator
```

After a change to the machine, run `strand15 image`: a test fails if the file and the source disagree.

## The website

[`site/`](site) is one static page that runs the machine in the browser, with [an arcade](docs/arcade.md) of twelve games and [a lab](docs/lab.md) of 19 programs. Open `site/index.html`: it needs no server, except for the compiler (`python -m http.server --directory site`), which runs the Python in `cpu/` with Pyodide and downloads that on first use. The games and programs run on the 15-tape machine, or on Fast CPU, which runs the instructions directly. Both engines use the same assembled program.

After changing the machine or programs, run `python scripts/build_site.py` with the project installed. It writes `site/data.js`, `site/arcade-data.js` and `site/lab-data.js`. Tests check all three. With Node installed, `node scripts/check_arcade.cjs` compares both engines on all twelve games.

## AI Disclosure

I conceived STRAND-15 and directed its development, from the initial single-tape prototype to the present 15-tape architecture.

Implementing a general-purpose computer as a Turing machine involves managing a large number of interdependent transition rules. An earlier iteration, MTM-8, had 19,191 such rules. Even a small error in a single transition can lead to unexpected behaviour thousands of steps later, making debugging particularly challenging.

Throughout development, I used Opus 5, Opus 5.6 and Astra 6.3 to assist with debugging and correcting transition rules, devising the machine code encoding scheme, writing the compiler, optimising the architecture, testing, developing programs and games, and preparing documentation.

## License

Copyright 2026 Shreyan Chaubey. Released under the [Apache License 2.0](LICENSE): you may use, change and share it, but copies and derived works must keep the copyright and the credit in [NOTICE](NOTICE). To cite it, use [CITATION.cff](CITATION.cff).
