// Tunnel Rush. Race down a twisting tunnel, and go round its walls to the gap in each gate.
// It draws on the screen and reads the keyboard of docs/screen.md. Left and right steer, and Enter starts again.
// The picture is 40 x 30: rings, each inside the one before, then the nearest gate and the ship.
// A gate has twelve blocks round the wall: 0 to 3 along the top, 4 and 5 down the right side,
// 6 to 9 along the floor from the right, 10 and 11 up the left side. The ship is always at one of them.
#width 16
// The ones used most come first, because the RAM head has to walk between them.
word i, w, t, m, u, x, n, k, l, ring, gate, odd, p, y, end, h, j, band, tell, zeros;
word left[6], right[6], up[6], down[6];                    // the rings on the picture
word r, base, frac, swayX, swayY, wantX, wantY;
word at, wait, speed, safe, event, over, shield, level, score, best, key, seed;
word gap[8];                  // the gates ahead, by ring: a bit for each open block, or 0 for no gate
word size[] = {0, 25, 23, 20, 19, 17, 16, 15, 14, 13, 12, 12, 11, 10, 10, 10, 9, 9, 8, 8, 8, 8, 7, 7, 7, 7, 6, 6, 6, 6, 6, 6, 5, 5, 5, 5, 5, 5, 5, 5, 5, 4, 4, 4, 4, 4, 4, 4, 4};    // half the width of a ring, by its distance
// Two colours in turn, by ring and darker further in
word leftWall[] = {0x3aba, 0x4b3b, 0x29d2, 0x31f1, 0x190b, 0x10c7, 0x53df, 0x3236, 0x3a96, 0x216f, 0x214c, 0x1087};
word rightWall[] = {0x7197, 0x79d8, 0x5110, 0x4930, 0x28aa, 0x2087, 0x923c, 0x6154, 0x6194, 0x38cd, 0x38cb, 0x1866};
word floor[] = {0x24b7, 0x3537, 0x1b30, 0x232f, 0x11aa, 0x1127, 0x3e5b, 0x1bf4, 0x2c33, 0x126d, 0x1a2b, 0x08e6};
word roof[] = {0x310d, 0x392e, 0x20a9, 0x28c9, 0x1866, 0x1065, 0x4170, 0x28cb, 0x30eb, 0x1888, 0x1887, 0x1045};
word red[] = {0xfa0a, 0xd9c9, 0xb988, 0xa147, 0x8106, 0x60c6, 0x40a5};
word shipAtX[] = {9, 15, 21, 27, 30, 30, 27, 21, 15, 9, 5, 5};
word shipAtY[] = {3, 3, 3, 3, 9, 17, 23, 23, 23, 23, 17, 9};

const END = 0x0823; const BODY = 0xfdc3; const NOSE = 0xffd4; const FLAME = 0xfb08; const WHITE = 0xffff;

// A colour is named by its own RGB565 value. The screen wants its parts from 0 to 255.
void mix(word c) { out(3); out(c); out(((c >> 11)*527 + 23) >> 6); out(((c >> 5 & 63)*259 + 33) >> 6); out(((c & 31)*527 + 23) >> 6); }

// Letters go in pieces, each with its length in front. n is the number: an argument would be far away in RAM.
void digit() {
    m = '0'; while (n >= j) { n -= j; m++; }
    if (m > '0') zeros = 1;
    if (zeros) { out(15); out(1); out(m); }
}
void number() {
    zeros = 0;
    if (n > 99) { j = 10000; digit(); j = 1000; digit(); j = 100; digit(); }
    j = 10; digit();
    out(15); out(1); out('0' + n);
}

void random() { seed = seed*25173 + 13849; r = seed >> 7; }

void status() {
    out(15); out(7); out(12); say("Score "); n = score; number();
    out(15); out(7); say("  Best "); n = best; number();
    out(15); out(9); say("  Shield "); n = shield; number();
    out(15); out(8); say("  Level "); n = level; number();
    if (event == 1) { out(15); out(9); say("\nThrough!"); }
    if (event == 2 && !over) { out(15); out(7); say("\nCrash!"); }
    if (over) { out(15); out(35); say("\nGame over. Enter starts a new run."); }
    tell = 0;
}
// A pace of 0 waits for a key, so the game rests when it is over
void pace() { out(16); out(1); out(over ? 0 : 50); }

// A row of the gate, from y to end. m has a bit for each of its four blocks that is open, and the middle of it always is.
void quarter() {
    n = 0; while (n < 4 && !(m & 1)) { m = m >> 1; n++; }
    k = n; while (m & 1) { m = m >> 1; k++; }
    if (n) { out(6); out(l); out(y); out(n*w >> 2); out(end - y); }
    if (k < 4) { k = k*w >> 2; out(6); out(l + k); out(y); out(w - k); out(end - y); }
}

void draw() {
    odd = (base & 1)*6; gate = 0;
    left[0] = 0; right[0] = 40; up[0] = 0; down[0] = 30;
    for (i = 1; i < 6; i++) {
        // Coordinates are 64 too high here, to stay above 0. Each ring is inside the one before.
        w = size[(i << 3) - frac]; k = i*i;
        m = ((swayX*k + 0x4000) >> 4) - 940; t = ((swayY*k + 0x4000) >> 4) - 945;
        x = m - w; n = 64 + left[i - 1]; if (x < n) x = n; left[i] = x - 64;
        u = m + w; n = 64 + right[i - 1]; if (u > n) u = n; if (u <= x) u = x + 1; right[i] = u - 64;
        x = t - w; n = 64 + up[i - 1]; if (x < n) x = n; up[i] = x - 64;
        u = t + w; n = 64 + down[i - 1]; if (u > n) u = n; if (u <= x) u = x + 1; down[i] = u - 64;
        if (!gate) if (gate = gap[(base + i) & 7]) ring = i;
        // The wall between the two rings: roof, floor, left and right
        l = left[i - 1]; w = right[i - 1] - l; y = up[i - 1]; end = down[i - 1];
        t = up[i]; h = down[i] - t; j = odd + i - 1;
        if (t > y) { out(2); out(roof[j]); out(6); out(l); out(y); out(w); out(t - y); }
        if (end > u - 64) { out(2); out(floor[j]); out(6); out(l); out(u - 64); out(w); out(end - u + 64); }
        if (left[i] > l) { out(2); out(leftWall[j]); out(6); out(l); out(t); out(left[i] - l); out(h); }
        n = right[i];
        if (l + w > n) { out(2); out(rightWall[j]); out(6); out(n); out(t); out(l + w - n); out(h); }
    }
    out(2); out(END); out(6); out(left[5]); out(t); out(n - left[5]); out(h);
    if (gate) {
        l = left[ring]; w = right[ring] - l; t = up[ring]; h = down[ring] - t;
        out(2); out(red[ring]);
        y = t; end = t + (h >> 2); m = gate & 15; quarter();
        y = end; end = t + (h >> 1); m = 6 + (gate >> 11 & 1) + (gate >> 1 & 8); quarter();
        y = end; end = t + (h*3 >> 2); m = 6 + (gate >> 10 & 1) + (gate >> 2 & 8); quarter();
        y = end; end = t + h; m = (gate >> 9 & 1) + (gate >> 7 & 2) + (gate >> 5 & 4) + (gate >> 3 & 8); quarter();
    }
    out(12); out(1); out(shipAtX[at]); out(shipAtY[at]); out(0);
}

void start() {
    base = 0; frac = 0; at = 7; swayX = 0; swayY = 0; wantX = 0; wantY = 0; wait = 0;
    score = 0; shield = 4; level = 1; speed = 2; safe = 0; event = 0; over = 0;
    for (i = 0; i < 8; i++) gap[i] = 0;
    tell = 1; pace();
}

void fly() {
    if (event) { event = 0; tell = 1; }
    if (wait) wait--;
    else if (key & 3) {
        // Right goes to the right on the floor, and on round
        wait = 1;
        if (key & 2) { if (at) at--; else at = 11; } else { at++; if (at == 12) at = 0; }
    }
    if (safe) safe--;
    frac += speed;
    if (frac > 7) {
        frac -= 8; base++;
        // Ring 1 has just reached the ship
        i = (base + 1) & 7;
        if (n = gap[i]) {
            if (n >> at & 1) { event = 1; score += level; tell = 1; }
            else if (!safe) { event = 2; safe = 12; shield--; tell = 1; if (!shield) { over = 1; pace(); } }
        }
        i = (base + 5) & 7; gap[i] = 0;
        if (base % 6 == 0) {
            random();
            // Three blocks in a row are open, four at first
            n = 7; if (level < 3) n = 15;
            for (k = r % 12; k; k--) { n = n << 1; if (n & 0x1000) n = (n & 0xfff) + 1; }
            gap[i] = n;
            wantX = (r >> 4 & 3) - 1; wantY = (r >> 6 & 3) - 1;
            if (wantX == 2) wantX = 0; if (wantY == 2) wantY = 0;
        }
        if (!(base & 63)) { level++; tell = 1; if (speed < 4) speed++; if (shield < 4) shield++; }
        if (swayX != wantX) { if (swayX - wantX & 0x8000) swayX++; else swayX--; }
        if (swayY != wantY) { if (swayY - wantY & 0x8000) swayY++; else swayY--; }
    }
    if (score > best) best = score;
}

void main() {
    out(1); out(40); out(30);
    for (i = 0; i < 12; i++) { mix(leftWall[i]); mix(rightWall[i]); mix(floor[i]); mix(roof[i]); }
    for (i = 0; i < 7; i++) mix(red[i]);
    mix(END); mix(BODY); mix(NOSE); mix(FLAME); mix(WHITE);
    out(10); out(1); out(5); out(4);
    out(2); out(BODY); out(6); out(1); out(1); out(3); out(1); out(6); out(0); out(2); out(5); out(1);
    out(2); out(WHITE); out(5); out(2); out(0); out(2); out(NOSE); out(5); out(2); out(1);
    out(2); out(FLAME); out(5); out(1); out(3); out(5); out(3); out(3);
    out(11);
    seed = 3;
    start();
    while (1) {
        draw();
        if (tell) status();
        out(0);
        key = in();
        if (key == EOF) return;
        if (key == 32) start();
        else if (!over) fly();
    }
}
