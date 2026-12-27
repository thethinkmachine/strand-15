// Conway's Life on a 32 x 24 board whose edges wrap around.
// Each row is one word, so a step works on 32 cells at a time.
// Enter starts and stops. 0 advances one step and 6 ten. 1 clears, 2 scatters cells,
// 3 glider, 4 pulsar, 5 spaceship. Draw with a mouse, or with the arrows and Space.
// The picture and the keys are those of docs/screen.md.
#width 32
const TOP = 0x80000000;
word x, l, r, s, c, upS, upC, midS, midC, lowS, lowC, k;
word i, n, v, w, age, pop, key, seed, a, b, temp;
word x1, y1, toX, toY, down, ink, going, cross;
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

void number(word m) {
    if (m > 9) number(m / 10);
    out(15); out(1); out('0' + m % 10);
}

// The count, and then everything is shown
void show() {
    out(15); out(12); out(12); say("Generation ");
    number(age);
    out(15); out(10); say("\nAlive    ");
    number(pop);
    out(0);
}

// One cell, or the cross that the arrows move
void cell(word marked) {
    v = (a[y1] >> (31 - x1)) & 1;
    out(2); out(marked ? 8 : v ? 1 : 2);
    out(5); out(x1); out(y1);
}

void draw() {
    pop = 0;
    out(14); out(773); out(0); out(0); out(32); out(24); out(0);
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
    if (cross) cell(1);
    show();
}

// The cell at x1, y1 becomes `ink`
void set() {
    v = TOP >> x1;
    if (((a[y1] & v) != 0) != ink) { a[y1] = a[y1] ^ v; if (ink) pop++; else pop--; }
}

void main() {
    a = one; b = two; seed = 15; x1 = 16; y1 = 12;
    out(1); out(32); out(24);
    out(3); out(1); out(255); out(251); out(164);       // alive
    out(3); out(2); out(33); out(33); out(57);          // empty
    out(17); out(1); out(1);                            // a mouse, if there is one
    shape(1, 0, 3); shape(6, 4, 17); shape(19, 18, 22);
    key = 1;
    while (key != EOF) {
        // The other board holds the last generation, which draw() uses for colour.
        for (i = 0; i < 24; i++) b[i] = a[i];
        draw();
        while (1) {
            key = in();
            if (key == EOF) return;
            if (!key || key == '0' || key == '6') {
                step();
                if (key == '6') for (n = 9; n; n--) step();
                draw();
            } else if (key == 32) {
                going = 1 - going;
                out(16); out(1); out(going ? 60 : 0);
                if (going) { step(); draw(); } else out(0);
            } else if (key == 130) {
                // A line from where the mouse was. The first cell says whether it draws or rubs out.
                toX = in(); toY = in(); key = in();
                if (toX > 31 || toY > 23) continue;
                if (cross) { cell(0); cross = 0; }
                if (key && !down) { x1 = toX; y1 = toY; ink = 1 - ((a[y1] >> (31 - x1)) & 1); }
                if (key || down) while (1) {
                    set(); cell(0);
                    if (x1 == toX && y1 == toY) break;
                    if (x1 < toX) x1++; else if (x1 > toX) x1--;
                    if (y1 < toY) y1++; else if (y1 > toY) y1--;
                }
                down = key; show();
            } else if (key < 32) {
                cell(0);
                if (key & 1) x1 = (x1 - 1) & 31;
                if (key & 2) x1 = (x1 + 1) & 31;
                if (key & 4) y1 = y1 ? y1 - 1 : 23;
                if (key & 8) y1 = y1 == 23 ? 0 : y1 + 1;
                if (key & 16) { ink = 1 - ((a[y1] >> (31 - x1)) & 1); set(); }
                cross = 1; cell(1); show();
            } else if (key > '0' && key < '6') break;
        }
        age = 0;
        for (i = 0; i < 24; i++) {
            a[i] = 0;
            if (key == '2') {
                seed = seed*1664525 + 1013904223; a[i] = seed >> 16;
                seed = seed*1664525 + 1013904223; a[i] = a[i] | (seed & 0xffff0000);
            }
        }
        if (key == '3') shape(1, 0, 3);
        if (key == '4') shape(5, 4, 17);
        if (key == '5') shape(10, 18, 22);
    }
}
