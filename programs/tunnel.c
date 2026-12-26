// Tunnel Rush. Race down a twisting tunnel, and go round its walls to the gap in each gate.
// Input: 1 left, 2 right. 0 flies on, 32 starts again.
// Each frame is 40 x 30 RGB565 pixels, row by row.
// After them: score, best, shield, level, event, over. Events: 1 through a gate, 2 a crash.
// A gate has twelve blocks round the wall: 0 to 3 along the top, 4 and 5 down the right side,
// 6 to 9 along the floor from the right, 10 and 11 up the left side. The ship is always at one of them.
#width 16
// The ones used most come first, because the RAM head has to walk between them.
word n, c, x, end, from, ship, k, p;
word lefts[12], rights[12];                                // the rings on the picture: columns, with colours
word inner, shade, to, paint, fromB, toB, deep, last, phase, y, line, next, odd, u, v, t, l, w, j, stop, band, shipX, shipY;
word up[7], down[7];                                       // the rings on the picture: rows
word i, m, r, base, frac, swayX, swayY, wantX, wantY, gate, ring;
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

void random() { seed = seed*25173 + 13849; r = seed >> 7; }

// Print up to column stop in the colour j, with the ship in front
void strip() {
    if (stop > ship) {
        for (n = ship - x; n; n--) out(j);
        if (line == 0) { out(j); out(j); out(0xffff); out(j); out(j); }
        else if (line == 1) { out(j); out(0xfdc3); out(0xffd4); out(0xfdc3); out(j); }
        else if (line == 2) { out(0xfdc3); out(0xfdc3); out(0xfdc3); out(0xfdc3); out(0xfdc3); }
        else { out(j); out(0xfb08); out(j); out(0xfb08); out(j); }
        x = ship + 5; ship = 99; if (end < x) end = x;
    }
    if (stop > x) { for (n = stop - x; n; n--) out(j); x = stop; }
}

// The gate begins in this run of wall
void gates() {
    while (end > from) {
        if (ship == 99) {
            if (x < from) { for (n = from - x; n; n--) out(c); x = from; }
            if (x < to) {
                for (n = to - x; n > 3; n -= 4) { out(paint); out(paint); out(paint); out(paint); }
                for (; n; n--) out(paint);
                x = to;
            }
        } else {
            stop = from; j = c; strip();
            stop = to; j = paint; strip();
        }
        from = fromB; to = toB; fromB = 99;
    }
    if (end < x) end = x;
}

// The next quarter of the gate: where are its blocks? The middle of it is always open.
void quarter() {
    if (band == 5) { next = 99; u = 99; t = 99; return; }
    if (band == 1) m = gate;
    else if (band == 4) m = (gate >> 9 & 1) + (gate >> 7 & 2) + (gate >> 5 & 4) + (gate >> 3 & 8);
    else if (band == 2) m = 6 + (gate >> 11 & 1) + (gate >> 1 & 8);
    else m = 6 + (gate >> 10 & 1) + (gate >> 2 & 8);
    m = m & 15;
    n = 0; while (n < 4 && !(m & 1)) { m = m >> 1; n++; }
    k = n; while (m & 1) { m = m >> 1; k++; }
    t = 99; u = 99;
    if (n) { u = l; v = l + (n*w >> 2); }
    if (k < 4) { m = l + (k*w >> 2); if (n) t = m; else { u = m; v = l + w; } }
    n = up[ring]; next = n + ((down[ring] - n)*band >> 2);
    band++;
}

void draw() {
    up[0] = 0; down[0] = 30; odd = (base & 1)*6; gate = 0;
    lefts[0] = 0; rights[0] = 40;
    for (i = 1; i < 6; i++) {
        // Coordinates are 64 too high here, to stay above 0. Each ring is inside the one before.
        w = size[(i << 3) - frac]; k = i*i;
        m = ((swayX*k + 0x4000) >> 4) - 940; t = ((swayY*k + 0x4000) >> 4) - 945;
        p = lefts + 2*i;
        x = m - w; n = 64 + p[-2]; if (x < n) x = n; *p = x - 64; p[-1] = leftWall[odd + i - 1];
        p = rights + 2*i;
        u = m + w; n = 64 + p[-2]; if (u > n) u = n; if (u <= x) u = x + 1; *p = u - 64; p[-1] = rightWall[odd + i - 1];
        x = t - w; n = 64 + up[i - 1]; if (x < n) x = n; up[i] = x - 64;
        u = t + w; n = 64 + down[i - 1]; if (u > n) u = n; if (u <= x) u = x + 1; down[i] = u - 64;
        if (!gate) if (gate = gap[(base + i) & 7]) { ring = i; paint = red[i]; }
    }
    shipX = shipAtX[at]; shipY = shipAtY[at];
    up[6] = 99; next = 99; u = 99; t = 99;
    if (gate) { l = lefts[2*ring]; w = rights[2*ring] - l; next = up[ring]; band = 1; }
    deep = 0; phase = 0; last = 99;
    for (y = 0; y < 30; y++) {
        // deep: the furthest ring that this row still goes through
        if (!phase) while (y >= up[deep + 1]) deep++;
        while (y >= down[deep]) { deep--; phase = 1; }
        if (deep != last) {
            last = deep; inner = rights[2*deep];
            if (deep == 5) shade = 0x0823; else if (phase) shade = floor[odd + deep]; else shade = roof[odd + deep];
        }
        while (y == next) quarter();
        ship = 99; line = y - shipY; if (line < 4) ship = shipX;
        from = u; to = v; fromB = t; toB = l + w;
        // Left walls inwards, the roof or the floor or the far end, then right walls outwards
        x = 0; p = lefts + 1;
        for (k = deep; k; k--) {
            c = *p; p++; end = *p; p++;
            if (end > x) {
                if (end > from) gates();
                if (end > ship) { stop = end; j = c; strip(); }
                n = end - x; x = end;
                for (; n > 3; n -= 4) { out(c); out(c); out(c); out(c); }
                for (; n; n--) out(c);
            }
        }
        end = inner; c = shade;
        if (end > x) {
            if (end > from) gates();
            if (end > ship) { stop = end; j = c; strip(); }
            n = end - x; x = end;
            for (; n > 3; n -= 4) { out(c); out(c); out(c); out(c); }
            for (; n; n--) out(c);
        }
        p = rights + 2*deep - 1;
        for (k = deep; k; k--) {
            c = *p; p--; end = *p; p--;
            if (end > x) {
                if (end > from) gates();
                if (end > ship) { stop = end; j = c; strip(); }
                n = end - x; x = end;
                for (; n > 3; n -= 4) { out(c); out(c); out(c); out(c); }
                for (; n; n--) out(c);
            }
        }
    }
    out(score); out(best); out(shield); out(level); out(event); out(over);
}

void start() {
    base = 0; frac = 0; at = 7; swayX = 0; swayY = 0; wantX = 0; wantY = 0; wait = 0;
    score = 0; shield = 4; level = 1; speed = 2; safe = 0; event = 0; over = 0;
    for (i = 0; i < 8; i++) gap[i] = 0;
}

void fly() {
    event = 0;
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
            if (n >> at & 1) { event = 1; score += level; }
            else if (!safe) { event = 2; safe = 12; shield--; if (!shield) over = 1; }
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
        if (!(base & 63)) { level++; if (speed < 4) speed++; if (shield < 4) shield++; }
        if (swayX != wantX) { if (swayX - wantX & 0x8000) swayX++; else swayX--; }
        if (swayY != wantY) { if (swayY - wantY & 0x8000) swayY++; else swayY--; }
    }
    if (score > best) best = score;
}

void main() {
    seed = 3;
    start();
    while (1) {
        draw();
        key = in();
        if (key == EOF) return;
        if (key & 32) start();
        else if (!over) fly();
    }
}
