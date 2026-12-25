; Sort the input numbers, smallest first (bubble sort).
;   strand15 run programs/sort.asm --input "9 3 7 1 250 42"
.width 8
.var n i swapped t
.array list 40
        LDA #list
        TAX
read:   IN
        BCS go
        STA *X
        INX
        LDA n
        ADD #1
        STA n
        JMP read
go:     LDA n
        CMP #2
        BLT show
pass:   LDA #0
        STA swapped
        LDA #1
        STA i
        LDA #list
        TAX
step:   LDA *X          ; a = list[i-1], b = list[i]
        INX
        CMP *X
        BLT next
        BEQ next
        STA t           ; out of order: swap them
        LDA *X
        DEX
        STA *X
        INX
        LDA t
        STA *X
        LDA #1
        STA swapped
next:   LDA i
        ADD #1
        STA i
        CMP n
        BLT step
        LDA swapped
        CMP #0
        BNE pass
show:   LDA #list
        TAX
print:  LDA n
        CMP #0
        BEQ done
        SUB #1
        STA n
        LDA *X
        OUT
        INX
        JMP print
done:   HLT
