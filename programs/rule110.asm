; Rule 110, a cellular automaton that can compute anything, drawn as text.
;   strand15 run programs/rule110.asm
.width 7
.equ W 32
.equ ROWS 16
.var row old
.array c 34             ; c[0] and c[33] stay 0
        LDA #1
        STA 34          ; c[W]
line:   LDA #c
        ADD #1
        TAX
draw:   LDA *X
        CMP #0
        BEQ off
        PRINT %
        JMP drawn
off:    PRINT .
drawn:  INX
        TXA
        CMP #35
        BLT draw
        PRINT /
        LDA row
        ADD #1
        STA row
        CMP #ROWS
        BGE done
        LDA #0          ; old = the left neighbour before it changed
        STA old
        LDA #c
        ADD #1
        TAX
next:   LDA old         ; ACC = left*4 + self*2 + right
        SHL
        ADD *X
        SHL
        INX
        ADD *X
        DEX
        PUSH
        LDA *X
        STA old
        POP
        CMP #0          ; 111, 100 and 000 give 0, everything else 1
        BEQ zero
        CMP #4
        BEQ zero
        CMP #7
        BEQ zero
        LDA #1
        JMP put
zero:   LDA #0
put:    STA *X
        INX
        TXA
        CMP #35
        BLT next
        JMP line
done:   HLT
