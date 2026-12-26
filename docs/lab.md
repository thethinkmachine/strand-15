# STRAND-15 program lab

Open [site/lab.html](../site/lab.html) in a browser. Pick a program or press **surprise me**. Each starts with a working example. **Swap example** loads another, **Bonus challenge** gives you something to try, and **Run** starts a fresh machine. In a live session use the buttons, keyboard or command line to continue. The slider reviews previous frames. New input always continues from the latest machine state.

Try **Falling sand** first. Press **Pour**, change to **Water**, then drop sand into the pool. For a shorter tape experiment, start with **The world's most expensive addition** and watch the carry bits when you swap 2 + 2 for 255 + 1.

## What runs where

The browser assembles the same STRAND-15 instructions for both engines. **Fast CPU** is the default JavaScript instruction emulator. **15-tape machine** runs the machine's transition table, one transition at a time. You can pause long runs. Switching engines restarts the program with the current input.

The programs compute the game state, pixels, decisions, proofs, compiler output and file contents. The browser translates controls into input words, decodes output and draws the symbols in colour. **Show raw output** reveals the characters behind the board or picture. A form feed separates frames. The browser keeps a replay buffer and limits sessions to about 80 million instructions or eight million encoded output symbols. The machine's abstract tape can grow indefinitely, subject to host resources.

## A field guide

- **Mandelbrot explorer** calculates 64 × 32 samples using 32-bit arithmetic with 12 fractional bits, up to 48 iterations each. Pan with WASD and zoom with Z and X. **Falling sand** uses a 32 × 12 grid with water displacement. **Hare & fox** simulates food, reproduction and starvation over up to 200 days. Try seed 91 for 50 days.
- **Drift Circuit** advances a turn per key. Look ahead before accelerating. **Lantern Deep** has three floors, pursuing goblins, potions and gold. **Pocket chess** accepts clicks or moves such as `e2e4`. Use `?` for a one-ply computer move. It handles check, mate, stalemate, castling, en passant, promotion and an automatic fifty-move draw. Repetition and insufficient material are not adjudicated.
- **Learning XOR** trains three threshold neurons from zero weights, with explicit OR and NAND targets for the two hidden units. **The learning maze** uses tabular Q-learning with a learning rate of 1 and discount of 7/8. Compare four episodes with 90 on seed 42, then replay the greedy route.
- **The mechanical poet** samples continuations of character pairs from up to 1,024 characters. **ELIZA** is an original rule-based conversation program. Try a line beginning with `I want` and watch the pronouns change.
- **Polynomial workshop** adds, subtracts, multiplies, differentiates and evaluates. Enter each degree followed by coefficients in ascending order, then the evaluation point. Signed results wrap at 16 bits. **SAT solver** uses unit propagation and backtracking for up to 15 variables and 128 clauses. **Theorem prover** uses signed tableaux to prove a propositional formula or exhibit a counterexample. **The world's most expensive addition** sends two bytes through eight full adders built from 72 simulated NAND gates.
- **A debugger inside a machine** accepts two-symbol machines with up to 20 states. For each state give the write bit, direction (0 left, 1 right) and next state for each input bit. State 0 halts. Use `3 2` to break at state 2. Run advances up to 500 steps and undo remembers 512. A manual edit clears history.
- **STRAND inside STRAND** accepts a machine word from the assembler. The guest supports the public instruction set, including emitted code. It allows 1–16 bit words, 1,024 instructions, 256 inputs, 512 distinct RAM addresses, 512 stack entries, 4,096 emitted symbols and 20,000 guest steps.
- **Instruction hunter** searches sequences up to seven operations long for an affine function modulo 65,536. It checks both coefficients before emitting and running its winner. **Brainfuck JIT** compiles all eight operations into native STRAND-15 code and executes it. Use `!` between program and input. The compiler accepts 512 commands and uses 1,024 circular byte cells.

## Run a tiny operating system

**Spindle OS** runs a shell, a round-robin scheduler, a tape-backed file store and four isolated user processes. Each process runs a snapshot of a bytecode file of up to 127 bytes with a private 16-word page. Scheduling is explicit. Each tick of `run` dispatches one user instruction. This is a small single-user teaching OS with a bytecode interface for user programs.

```text
write m hello
write a @m3[.-]
write b 5[.-]
spawn a
spawn b
run 6
ps
kill 1
run 50
ls
```

Digits set the current word. Use `+` and `-` for arithmetic, `<` and `>` to move, brackets to loop, `.` to print a number, `!` for a character, `@m` to display file m and `:m` to write one byte. The shell also supports `cat a`, `rm a`, `help` and `exit`.

**Endless tape drive** is a separate streaming filesystem. Write with `Wa hello`, read with `Ra`, list with `L` and delete with `Da`. Names are one byte. Records carry continuation bits so file size and offsets need no fixed-width counters. Replacing a file marks its old record inactive. Both systems keep their files on the current machine's tape. Restarting clears them.

## Teach Loom to compile itself

**Loom** is a 16-bit postfix language. Its [compiler](../programs/lab/loom.loom) is written in Loom. The [bootstrap script](../scripts/bootstrap_loom.py) makes the first assembly image. **Self-host** runs that compiler on its own source and compares the resulting assembly byte for byte. The regression test also assembles the resulting compiler and runs it again. The assembler is a host tool.

```text
@P "GO " ;
@M #5; :x { P x #1;- :x x } "LIFT OFF|" $
```

Choose **Compile**, then **Run assembly**. Change the count or define a new procedure.

- `@M` defines the entry point. Uppercase letters call procedures, `;` returns and `$` halts. Balance the stack in procedures because return addresses use the same stack.
- `#5;` pushes a number. Lowercase letters load globals and `:x` stores into x. Arithmetic uses `+`, `-`, `*`, bitwise `&` and a one-bit logical right shift `>`.
- `?` reads a word with zero at end of input. `.` prints a character. Quoted strings print directly with `|` for newline. `^` reads an index from the stack and loads a buffer word. `%` takes a value followed by an index and stores it. Keep indices in 0–255.
- `[ ... ]` runs when the popped value is zero. `{ ... }` repeats while the value popped at the end is nonzero. Error checking is basic.

## Reproduce the runs

Run these commands from the repository root after installing the project. Node is needed for the browser engine checks.

```sh
python scripts/build_site.py
node scripts/check_lab.cjs
node scripts/check_lab.cjs --tapes
python -m cpu run programs/lab/expensive.c --input "2 2" --text --machine
python -m cpu run programs/lab/interpreter.c --text --text-input "$(python -m cpu word programs/sort.asm --input '9 3 7 1')"
```

The first Node check executes both examples of each program on Fast CPU. The second also runs the opening examples through the transition table and compares complete output, instruction counts and halt or input-wait status. At a live input boundary, the tape engine has entered one additional IN instruction. The table reports completed CPU instructions and actual tape transitions up to that boundary. Loom's row covers the example countdown. Use `node scripts/check_lab.cjs --tapes expensive` for a quick check.

| Program | Instructions | TM transitions |
| --- | ---: | ---: |
| [Mandelbrot explorer](../programs/lab/mandel.c) | 2,928,578 | 693,991,648 |
| [Falling sand](../programs/lab/sand.c) | 641,934 | 790,661,542 |
| [Hare & fox](../programs/lab/ecosystem.c) | 2,130,405 | 1,451,411,775 |
| [Drift Circuit](../programs/lab/race.c) | 91,320 | 13,488,190 |
| [Lantern Deep](../programs/lab/rogue.c) | 170,058 | 30,805,161 |
| [Pocket chess](../programs/lab/chess.c) | 375,691 | 373,068,901 |
| [Learning XOR](../programs/lab/neural.c) | 15,929 | 3,835,762 |
| [The learning maze](../programs/lab/rlmaze.c) | 686,301 | 519,535,720 |
| [The mechanical poet](../programs/lab/markov.c) | 533,189 | 985,386,368 |
| [ELIZA](../programs/lab/eliza.c) | 7,803 | 5,775,817 |
| [Polynomial workshop](../programs/lab/poly.c) | 8,516 | 1,526,213 |
| [SAT solver](../programs/lab/sat.c) | 3,041 | 1,181,283 |
| [Theorem prover](../programs/lab/prove.c) | 1,580 | 1,388,805 |
| [The world’s most expensive addition](../programs/lab/expensive.c) | 4,796 | 978,788 |
| [Spindle OS](../programs/lab/kernel.c) | 31,834 | 78,293,450 |
| [Endless tape drive](../programs/lab/tapefs.c) | 39,377 | 5,006,411 |
| [A debugger inside a machine](../programs/lab/tmdebug.c) | 9,522 | 4,055,414 |
| [STRAND inside STRAND](../programs/lab/interpreter.c) | 3,456 | 13,613,984 |
| [Loom compiler](../programs/lab/loom.loom) | 9,477 | 1,197,267 |
| [Instruction hunter](../programs/lab/discover.c) | 32,167 | 7,364,813 |
| [Brainfuck JIT](../programs/lab/bfjit.c) | 2,255 | 9,007,360 |
