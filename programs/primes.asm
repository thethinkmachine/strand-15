; The primes below 50, with a sieve.
;   strand15 run programs/primes.asm
.width 8
.equ LIMIT 50
.var p
.array composite 50
        LDA #2
        STA p
loop:   ADD #composite
        TAX
        LDA *X
        CMP #0
        BNE next
        LDA p
        OUT
        ADD p           ; cross out 2p, 3p, ...
mark:   CMP #LIMIT
        BGE next
        PUSH
        ADD #composite
        TAX
        LDA #1
        STA *X
        POP
        ADD p
        JMP mark
next:   LDA p
        ADD #1
        STA p
        CMP #LIMIT
        BLT loop
        HLT
