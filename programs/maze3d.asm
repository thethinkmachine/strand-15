; Walk through a 3D maze, drawn as text by casting a ray for each column.
;   strand15 run programs/maze3d.asm --input "3 3 3 3 1 1 1"
; Keys: 1 forward, 2 turn left, 3 turn right. It draws the view first, and again after each key.
; Positions are fixed point: 4 bits of cell, 12 bits of fraction. There are 16 directions.
.width 16
.equ COLS 32
.var rx ry sx sy n col row h half px py ang dx dy t keep
.array heights 32
.array map 256
.array cosine 16
.array tall 64

; the map: 1 is a wall
.input 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
.input 1 0 0 0 1 0 0 0 0 0 1 0 0 0 0 1
.input 1 0 1 0 1 0 1 1 1 0 1 0 1 1 0 1
.input 1 0 1 0 0 0 1 0 1 0 0 0 1 0 0 1
.input 1 0 1 1 1 1 1 0 1 1 1 1 1 0 1 1
.input 1 0 1 0 0 0 0 0 0 0 0 0 0 0 1 1
.input 1 0 1 0 1 0 1 1 0 1 1 0 1 0 0 1
.input 1 0 0 0 1 0 1 0 0 0 1 0 1 1 0 1
.input 1 1 1 0 1 0 0 0 1 0 0 0 1 0 0 1
.input 1 0 0 0 1 0 1 0 0 0 1 0 1 0 1 1
.input 1 0 1 1 1 0 1 1 0 1 1 0 1 0 0 1
.input 1 0 1 0 0 0 0 0 0 0 0 0 1 1 0 1
.input 1 0 1 0 1 1 1 0 1 1 1 0 1 0 0 1
.input 1 0 1 0 1 0 0 0 0 0 1 0 1 0 1 1
.input 1 0 0 0 1 0 0 0 0 0 1 0 0 0 0 1
.input 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
; cosines of the 16 directions, times 1024
.input 1024 946 724 392 0 65144 64812 64590 64512 64590 64812 65144 0 392 724 946
; wall height, in half rows, by distance in quarter cells
.input 16 16 16 16 14 12 10 8 7 6 6 5 5 4 4 4
.input 4 3 3 3 3 3 3 3 2 2 2 2 2 2 2 2
.input 2 2 2 2 2 2 2 1 1 1 1 1 1 1 1 1
.input 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1

        LDA #map            ; the map, the cosines and the wall heights arrive as input
        TAX
load:   IN
        STA *X
        INX
        TXA
        CMP #384
        BLT load
        LDA #0x1800         ; start in the first room, facing east
        STA px
        STA py

frame:  LDA ang             ; dx, dy = the way we face, a quarter of a cell long
        ADD #cosine
        TAX
        LDA *X
        STA dx
        LDA ang
        ADD #12
        AND #15
        ADD #cosine
        TAX
        LDA *X
        STA dy
        ; the screen's edge is at right angles to that, about 0.55 as long: s = (dir * 9/16) / 16
        ; so sx = -dy*9/256 and sy = dx*9/256 for each column, and the first ray is dir - 16 s
        LDA dy
        CALL part
        STA t
        LDA #0
        SUB t
        STA sx
        LDA dx
        CALL part
        STA sy
        LDA sx
        CALL by16
        STA t
        LDA dx
        SUB t
        STA rx
        LDA sy
        CALL by16
        STA t
        LDA dy
        SUB t
        STA ry
        LDA #0
        STA col

ray:    LDA px              ; walk along the ray until it is in a wall
        STA h
        LDA py
        STA half
        LDA #0
        STA n
walk:   LDA n
        ADD #1
        STA n
        LDA h
        ADD rx
        STA h
        LDA half
        ADD ry
        STA half
        CALL cell
        CMP #0
        BEQ walk
        LDA h               ; which side of the block? step back along x and look again
        SUB rx
        STA h
        CALL cell
        STA keep            ; 1: still in the wall, so we came in through its north or south face
        LDA n
        CMP #63
        BLT near
        LDA #63
near:   ADD #tall
        TAX
        LDA *X
        SHL
        ADD keep            ; keep height * 2 + face
        STA t
        LDA col
        ADD #heights
        TAX
        LDA t
        STA *X
        LDA rx
        ADD sx
        STA rx
        LDA ry
        ADD sy
        STA ry
        LDA col
        ADD #1
        STA col
        CMP #COLS
        BLT ray

        LDA #30             ; draw 16 rows; row is twice the distance from the middle, in half rows
        STA row
        LDA #0
        STA keep            ; 0 above the middle, 1 below
line:   LDA #heights
        TAX
dot:    LDA *X
        CMP row
        BLT open
        SHR                 ; the carry is the face
        BCS shade
        CMP #7
        BGE lit
        PRINT =
        JMP drawn
lit:    PRINT %
        JMP drawn
shade:  CMP #7
        BGE dark
        PRINT -
        JMP drawn
dark:   PRINT +
        JMP drawn
open:   LDA keep
        CMP #0
        BEQ sky
        PRINT :
        JMP drawn
sky:    PRINT .
drawn:  INX
        TXA
        CMP #48
        BLT dot
        PRINT /
        LDA keep
        CMP #0
        BNE below
        LDA row
        CMP #2
        BEQ turn
        SUB #4
        STA row
        JMP line
turn:   LDA #1
        STA keep
        JMP line
below:  LDA row
        ADD #4
        STA row
        CMP #32
        BLT line
        PRINT /

key:    IN
        BCS quit
        CMP #1
        BEQ go
        CMP #2
        BEQ left
        LDA ang
        ADD #1
        JMP face
left:   LDA ang
        SUB #1
face:   AND #15
        STA ang
        JMP frame
go:     LDA dx              ; two quarter steps, unless a wall is there
        SHL
        ADD px
        STA h
        LDA dy
        SHL
        ADD py
        STA half
        CALL cell
        CMP #0
        BNE frame
        LDA h
        STA px
        LDA half
        STA py
        JMP frame
quit:   HLT

; ACC = the map at (h, half): cell = (half >> 12) * 16 + (h >> 12)
cell:   LDA half
        SHR
        SHR
        SHR
        SHR
        SHR
        SHR
        SHR
        SHR
        AND #0xF0
        STA t
        LDA h
        SHR
        SHR
        SHR
        SHR
        SHR
        SHR
        SHR
        SHR
        SHR
        SHR
        SHR
        SHR
        ADD t
        ADD #map
        TAX
        LDA *X
        RET
; ACC = ACC * 9/256, signed
part:   STA t
        CALL half4
        CALL half1
        PUSH
        LDA t
        CALL half4
        CALL half4
        STA t
        POP
        ADD t
        RET
half4:  CALL half1
        CALL half1
        CALL half1
half1:  CMP #0x8000         ; halve, keeping the sign
        SHR
        BLT plus
        OR #0x8000
plus:   RET
by16:   SHL
        SHL
        SHL
        SHL
        RET
