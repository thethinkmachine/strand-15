; Towers of Hanoi: every move, as from peg and to peg. The input is the number of discs.
;   strand15 run programs/hanoi.asm --input 3
.width 6
.var n from to via t
        LDA #1
        STA from
        LDA #3
        STA to
        LDA #2
        STA via
        IN
        STA n
        CALL move
        HLT
move:   LDA n           ; move n discs, from -> to
        CMP #0
        BEQ back
        SUB #1
        STA n
        CALL swapt      ; the n-1 above go to the spare peg
        CALL move
        CALL swapt
        LDA from
        OUT
        LDA to
        OUT
        PRINT /
        CALL swapf      ; and then on top of this one
        CALL move
        CALL swapf
        LDA n
        ADD #1
        STA n
back:   RET
swapt:  LDA to
        STA t
        LDA via
        STA to
        LDA t
        STA via
        RET
swapf:  LDA from
        STA t
        LDA via
        STA from
        LDA t
        STA via
        RET
