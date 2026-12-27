# The language

A small C-like language, for programs that would be long in assembly. `strand15 run program.c` compiles and runs one; `strand15 asm program.c` shows the assembly.

```c
#width 16
word factorial(word n) { if (n < 2) return 1; return n * factorial(n - 1); }
void main() { out(factorial(8)); }
```

**There is one type, the word:** an unsigned number, as wide as `#width` says (16 if it is left out). `int` is another name for `word`. Arithmetic wraps around, so `-1` is the largest number and `-1 < 1` is false.

It has:

- global and local variables, and arrays of a fixed size: `word a[10];`, `word a[] = {1, 2, 3};`, `word s[] = "text";` (only global arrays can have values)
- constants: `const SIZE = 10;`
- functions with recursion, in any order
- pointers: `*p`, `&x`, `a[i]`. An array given to a function is its address
- `if`, `else`, `while`, `for`, `break`, `continue`, `return`
- C's operators, but no comma operator

It does not have types, structures, `switch`, `do`, `goto`, a preprocessor or separate files.

## Built in

| Function | Does |
| --- | --- |
| `in()` | the next input word, or `EOF`, the largest number |
| `out(x)` | writes a word |
| `say("Hello\n")` | writes letters, as words: run the program with `--text` |
| `print("AB/")` | prints symbols straight on the output tape: capitals, digits and `.:-+*%=@/x`, where `/` is a new line |
| `halt()` | stops |
| `tape_get()` `tape_put(x)` | read and write the cell of the data tape, 0 or 1 |
| `tape_right()` `tape_left()` | move along it. `tape_left()` is 1 if it was already at the left end |
| `emit('x')` `emitop('A')` `emitw(x)` | write instructions on the code tape, as in [the instruction set](instructions.md#programs-that-write-programs) |
| `run()` | loads them after the program, calls them, and returns their ACC. `CODE` is where they land. They have to end by returning, and to leave Y alone |

## In the browser

[The website](https://thethinkmachine.github.io/strand-15/#write) has an editor for it. It runs this compiler itself, with [Pyodide](https://pyodide.org), Python built for WebAssembly. Compiling happens in Python in the browser; the compiled program is what runs on the machine.

Output is shown in the way that fits it: numbers, text, or a board of coloured tiles for a program that prints one. To draw a picture, print one number per pixel, row by row, and give the size in a comment:

```c
// picture 64 x 64
```

More than one picture makes an animation, with a slider to look through it. `// picture 16 x 12 + 7` means that seven more numbers follow each picture, such as a score; they are shown under it. If every number is below 16, they are colours from a palette of 16. If every number is below 256, they are shades of grey. Otherwise they are 16-bit colours, with 5 bits of red, 6 of green and 5 of blue.

A program can also draw with boxes, shapes and text, and say how fast it goes: see [the screen and the keyboard](screen.md). Its output is recognised, and needs no comment.

A program can also be played. Set **When input runs out** to **Wait for keys**, and the arrow keys and letters go to the program as it reads them.

## And back

`strand15 disassemble` turns a machine word into assembly, for any program that starts with the flag `f`. `strand15 decompile` turns one that this compiler wrote back into C-like source. It reads a machine word, assembly or C.

Names and comments are not in a machine word, so they come back as `g1`, `table2` and `f3`. From the compiler's own assembly, the names of functions and global variables are kept. A loop or a condition can come back written another way that compiles to the same thing: `if (a) continue;` may be an `if` around the rest of the loop.

The decompiler compiles what it found and compares. It gives a program with exactly the same instructions, or says that it cannot. It cannot read assembly written by hand, and a few odd compiled programs are refused as well.

## How it is compiled

It is compiled in one pass, and only constants are worked out in advance. Local variables are in RAM from the Y register up, and unfinished values wait on the stack. Division is a routine of 26 instructions, included if a program divides. Dividing by 0 gives the largest number.

Global variables are in RAM in the order they are declared, and local ones come after them. RAM is slow to cross, so a program runs faster if its big arrays are declared last, and are no bigger than they need to be.
