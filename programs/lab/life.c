// Conway's Life on a 32 x 24 board whose edges wrap around.
// Each row is one word, so a step works on 32 cells at a time.
// 0 advances, 1 clears, 2 scatters cells, 3 glider, 4 pulsar, 5 spaceship, 6 advances ten.
// Input 16 + y*32 + x toggles one cell. Output is RGB565, generation, population.
#width 32
const TOP = 0x80000000;
word x, l, r, s, c, upS, upC, midS, midC, lowS, lowC, k;
word i, n, v, w, age, pop, key, seed, a, b, temp;
word one[24], two[24];
word shapes[] = {0x00100000, 0x00080000, 0x00380000, 0,
    0x0001c700, 0, 0x00042840, 0x00042840, 0x00042840, 0x0001c700, 0,
    0x0001c700, 0x00042840, 0x00042840, 0x00042840, 0, 0x0001c700, 0,
    0x12000000, 0x01000000, 0x11000000, 0x0f000000};

// Add the three cells around each place in row x: s is the low bit of the sum, c the high bit.
// Leaves the sum without the middle cell in l and r.
void across() {
    l = x << 1; if (x >= TOP) l++;
    r = x >> 1; if (x & 1) r += TOP;
    s = l ^ r; c = l & r;
    l = s; r = c;
    c = c | (s & x); s = s ^ x;
}

void step() {
    x = a[23]; across(); upS = s; upC = c;
    x = a[0]; across(); midS = l; midC = r; lowS = s; lowC = c;
    for (i = 0; i < 24; i++) {
        v = a[i];
        temp = lowS; w = lowC;          // the full sums of this row are the next one's upper sums
        x = a[i == 23 ? 0 : i+1]; across(); lowS = s; lowC = c;
        // s: is the count odd? k, upC, midC, lowC: the twos. Life needs exactly one two.
        s = upS ^ midS;
        k = (upS & midS) | (s & lowS);
        s = s ^ lowS;
        c = (upC ^ midC ^ lowC ^ k) & ~((upC & midC) | (lowC & k));
        b[i] = c & (s | v);
        upS = temp; upC = w; midS = l; midC = r;
    }
    temp = a; a = b; b = temp;
    age++;
}

void shape(word row, word from, word to) {
    while (from < to) { a[row] = shapes[from]; row++; from++; }
}

void draw() {
    pop = 0;
    for (i = 0; i < 24; i++) {
        v = a[i]; w = b[i];
        // Eight cells at a time. Most of a board is empty, and that needs no tests.
        for (k = 4; k; k--) {
            if ((v | w) < 0x01000000) {
                out(0x2107); out(0x2107); out(0x2107); out(0x2107); out(0x2107); out(0x2107); out(0x2107); out(0x2107);
                v = v << 8; w = w << 8;
            } else for (n = 8; n; n--) {
                if (v >= TOP) { pop++; if (w >= TOP) out(0xfdc3); else out(0xffd4); }   // alive, or just born
                else if (w >= TOP) out(0x51ab); else out(0x2107);                      // just died, or empty
                v = v << 1; w = w << 1;
            }
        }
    }
    out(age); out(pop);
}

void main() {
    a = one; b = two; seed = 15;
    shape(1, 0, 3); shape(6, 4, 17); shape(19, 18, 22);
    key = 1;
    while (key != EOF) {
        // The other board holds the last generation, which draw() uses for colour.
        for (i = 0; i < 24; i++) b[i] = a[i];
        draw();
        key = in();
        while (key == 0 || key == 6) {
            step();
            if (key) for (n = 9; n; n--) step();
            draw();
            key = in();
        }
        if (key && key < 6) {
            age = 0;
            for (i = 0; i < 24; i++) {
                a[i] = 0;
                if (key == 2) {
                    seed = seed*1664525 + 1013904223; a[i] = seed >> 16;
                    seed = seed*1664525 + 1013904223; a[i] = a[i] | (seed & 0xffff0000);
                }
            }
            if (key == 3) shape(1, 0, 3);
            if (key == 4) shape(5, 4, 17);
            if (key == 5) shape(10, 18, 22);
        } else if (key >= 16 && key < 784) {
            key -= 16; v = TOP >> (key & 31); i = key >> 5;
            a[i] = a[i] ^ v;
        }
    }
}
