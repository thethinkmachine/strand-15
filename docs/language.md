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

## How it is compiled

It is compiled in one pass, and only constants are worked out in advance. Local variables are in RAM from the Y register up, and unfinished values wait on the stack. Division is a routine of 26 instructions, included if a program divides. Dividing by 0 gives the largest number.

Global variables are in RAM in the order they are declared, and local ones come after them. RAM is slow to cross, so a program runs faster if its big arrays are declared last, and are no bigger than they need to be.
