# The instruction set

`cpu/isa.py` is the source of this table, and a test keeps the two the same.

| Name | Symbol | Operand | Does |
| --- | --- | --- | --- |
| `LDA` | `I` | value | ACC = v |
| `STA` | `T` | address | RAM[a] = ACC |
| `ADD` | `A` | value | ACC = ACC + v; sets the carry |
| `SUB` | `S` | value | ACC = ACC - v; sets the carry if it borrowed |
| `ADC` | `a` | value | ACC = ACC + v + carry |
| `SBC` | `s` | value | ACC = ACC - v - carry |
| `MUL` | `m` | value | ACC = ACC * v, the low bits |
| `AND` | `N` | value | ACC = ACC and v |
| `OR` | `O` | value | ACC = ACC or v |
| `XOR` | `X` | value | ACC = ACC xor v |
| `CMP` | `C` | value | compare ACC with v, for the branches |
| `SHL` | `<` |  | shift left; the bit that falls out is the carry |
| `SHR` | `>` |  | shift right; the bit that falls out is the carry |
| `TAX` | `U` |  | X = ACC |
| `TXA` | `V` |  | ACC = X |
| `INX` | `i` |  | X = X + 1 |
| `DEX` | `d` |  | X = X - 1 |
| `TAY` | `t` |  | Y = ACC |
| `TYA` | `u` |  | ACC = Y |
| `ADY` | `y` | value | Y = Y + v |
| `PUSH` | `p` |  | push ACC |
| `POP` | `q` |  | pop into ACC; popping nothing is an error |
| `JMP` | `P` | target | jump |
| `BEQ` | `B` | target | jump if ACC was equal |
| `BNE` | `Q` | target | jump if ACC was not equal |
| `BGE` | `G` | target | jump if ACC was at least v |
| `BLT` | `H` | target | jump if ACC was below v |
| `BCS` | `Y` | target | jump if the carry is set |
| `JMPX` | `W` |  | jump to instruction X |
| `CALL` | `K` | absolute | push the return address and jump |
| `RET` | `R` |  | return; with nothing to return to, halt |
| `HLT` | `Z` |  | halt |
| `IN` | `?` |  | ACC = the next input word; the carry says there was none |
| `OUT` | `.` |  | write ACC to the output |
| `PRINT` | `&` | symbol | write one symbol to the output; / is a new line |
| `TGET` | `r` |  | ACC = the data tape's cell, 0 or 1 |
| `TPUT` | `v` |  | the data tape's cell = the low bit of ACC |
| `TRIGHT` | `]` |  | move the data tape's head right |
| `TLEFT` | `[` |  | move it left; the carry says it was already at the end |
| `EMIT` | `e` | symbol | write a symbol on the code tape |
| `EMITOP` | `w` | symbol | write a symbol and # on the code tape |
| `EMITW` | `b` |  | write ACC and # on the code tape |
| `LOAD` | `l` | absolute | replace the program from there on with the code tape, and go there |
| (short form) | `L` | address | ACC = RAM[a] |
| (short form) | `D` |  | ACC = RAM[X] |
| (short form) | `E` |  | RAM[X] = ACC |
| (short form) | `M` | digit | skip d instructions |
| (short form) | `J` | digit | skip d instructions if ACC was at least v |

In assembly these operands are written:

| Kind | Written as |
| --- | --- |
| value | `#5` a constant, `total` or `12` a RAM word, `X` the register, `*X` RAM at X, `Y+3` RAM at Y + 3 |
| address | `total` or `12`, `*X`, `Y+3` |
| target, absolute | a label |
| symbol | one symbol, with or without quotes |

Numbers can be decimal, `0x1F` or a letter in quotes, `'A'`. `#name` is the address of a variable.

## Registers and flags

ACC, X and Y are as wide as a word. Comparisons are of unsigned numbers and only `CMP` sets what the branches look at. The carry is set by `ADD`, `SUB`, `ADC`, `SBC`, `SHL`, `SHR`, `IN` and `TLEFT`.

## Directives

| Directive | Does |
| --- | --- |
| `.width 16` | the word size, 8 if it is left out |
| `.seed 5` | ACC at the start |
| `.equ SIZE 10` | names a number |
| `.var a b` | gives each name the next free RAM word |
| `.array list 10` | gives a name ten words in a row |
| `.input 1 2 3` | input that comes with the program, before what is given when it runs |

`END` is a label after the last instruction.

## Programs that write programs

`EMIT`, `EMITOP` and `EMITW` write on the code tape. `LOAD END` moves what is there to the end of the program and jumps to it. Loading again at the same place replaces it. `EMITW` writes the operand and `EMITOP` the opcode of an instruction in the machine's own symbols, so this adds 40 to ACC and returns:

```
go:     LDA #40
        EMITOP A
        EMITW
        EMITOP R
        EMITOP 0
        LOAD END
```

## On the tape

A program is `^f#`, the seed, `#`, the instructions, `!`, then the input words with `;` between them. An instruction is its symbol, `#`, its operand, `#`. So `LDA #5` and `ADD #6` at 8 bits is

```
^f#00000000#I#101#A#110#!
```

`strand15 word program.asm` prints this. The seed's length is the word size, for the whole run.
