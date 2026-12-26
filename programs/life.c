// Conway's Life. A dead border surrounds the 16 x 12 board.
// 0 advances, 1 clears, 2 seeds the board, 3 loads a glider.
// Input 16 + y*16 + x toggles one cell. Output is RGB565, generation, population.
#width 16
word x, y, i, live, age, key, sum, pop, a, b, temp;
word grid[504];   // two 18 x 14 boards, including borders

void main() {
    a = grid; b = grid + 252;
    key = 2;
    while (key != EOF) {
        if (key >= 1 && key <= 3) {
            age = 0;
            for (i = 0; i < 252; i++) a[i] = 0;
            if (key != 1) { a[40] = 1; a[59] = 1; a[75] = 1; a[76] = 1; a[77] = 1; }
            if (key == 2) {
                a[65] = 1; a[66] = 1; a[67] = 1;
                a[117] = 1; a[118] = 1; a[134] = 1; a[135] = 1; a[153] = 1;
                a[174] = 1; a[175] = 1; a[192] = 1; a[193] = 1;
                a[148] = 1; a[149] = 1; a[150] = 1;
            }
        } else if (key == 0) {
            for (y = 1; y <= 12; y++) {
                for (x = 1; x <= 16; x++) {
                    i = 18*y + x;
                    sum = a[i-19] + a[i-18] + a[i-17] + a[i-1] + a[i+1] + a[i+17] + a[i+18] + a[i+19];
                    b[i] = sum == 3 || (sum == 2 && a[i]);
                }
            }
            temp = a; a = b; b = temp;
            age++;
        } else if (key >= 16 && key < 208) {
            i = (key >> 4)*18 + (key & 15) + 1;
            a[i] = 1-a[i];
        }
        pop = 0;
        for (y = 1; y <= 12; y++) {
            for (x = 1; x <= 16; x++) {
                live = a[18*y+x];
                pop += live;
                out(live ? 0xfdc3 : 0x2107);
            }
        }
        out(age); out(pop);
        key = in();
    }
}
