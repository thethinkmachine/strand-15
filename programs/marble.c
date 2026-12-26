// Marble Drop. Roll along tiles that float over nothing, and jump the gaps.
// Input: 1 left, 2 right, 4 or 16 jump, added together. 0 rolls on, 32 starts again.
// Each frame is 40 x 30 RGB565 pixels, row by row.
// After them: score, best, marbles, level, event, over. Events: 1 a golden tile, 2 a fall.
#width 16
const VOID = 0x1887; const NIGHT = 0x10a8;
// The ones used most come first, because the RAM head has to walk between them.
word n, c, x, end, e, p, wide, first, ball, from, to, side, r, id, last;
word shown[8];                // the colours of lanes 1 to 5, and what is beside them
word tiles, gold, odd, before, lane;
word top, shade, high, rise, px, pos, speed, fall, safe, y;
word score, best, marbles, level, event, over, key, seed, path, solid, gap, k, q;
word row[16], rich[16];       // the tiles ahead, by row: a bit for each lane, 1 to 5
word far[] = {0, 75, 50, 38, 30, 25, 21, 19, 17, 15, 14, 12, 12, 11, 10, 9, 9, 8, 8, 8, 7, 7, 7};    // how far away each line of the picture is, in eighths of a tile

void random() { seed = seed*25173 + 13849; q = seed >> 7; }

// Put a row of tiles 15 ahead. There is always a way through.
void lay() {
    k = ((pos >> 3) + 15) & 15;
    rich[k] = 0;
    if (gap) { gap--; row[k] = 0; return; }
    random();
    solid++;
    if (solid > 5 && (q & 3) == 0) {
        solid = 0; row[k] = 0;
        if (level > 1) gap = (q >> 2) & 1;
        return;
    }
    n = 1 << path;
    if (solid > 1 && q & 4) {
        if (q & 8) { if (path < 5) path++; } else if (path > 1) path--;
    }
    n = n | (1 << path);
    if (level < 3 || q & 16) n = n | (n << 1);
    if (q & 32) n = n | (n >> 1);
    if (q & 64) n = n | 2 | 32;
    row[k] = n & 62;
    if ((q & 0x180) == 0) rich[k] = 1 << path;
}

// The colours of the lanes in this row
void paint() {
    for (lane = 1; lane < 6; lane++) {
        tiles = tiles >> 1; gold = gold >> 1; before = before >> 1;
        if (tiles & 1) {
            c = 0x3b9a; if ((lane ^ odd) & 1) c = 0x6d7f;
            if (gold & 1) c = 0xfe87;
        } else { c = VOID; if (before & 1) c = 0x2211; }
        shown[lane] = c;
    }
    tiles = row[id & 15]; gold = rich[id & 15];
}

// The marble, or its shadow, comes in this run
void marble() {
    for (n = from - x; n; n--) out(c);
    if (ball == 2) { out(0x2124); out(0x2124); out(0x2124); out(0x2124); }
    else if (to == 21) { out(0xffd4); out(0xfdc3); }
    else { out(0xffff); out(0xffd4); out(0xfdc3); out(0xc3a1); }
    x = to; ball = 0;
    if (end < to) end = to;
}

void draw() {
    // The marble is 4 wide. Its shadow stays on the tiles.
    top = 21 - (high >> 2);
    if (fall) top = 22 + fall;
    for (y = 0; y < 8; y++) {
        if (y >= top && y < top + 4) {
            for (n = 19; n; n--) out(NIGHT);
            out(0xffd4); out(0xfdc3);
            for (n = 19; n; n--) out(NIGHT);
        } else {
            for (n = 5; n; n--) { out(NIGHT); out(NIGHT); out(NIGHT); out(NIGHT); }
            if (y == 2) out(0xffff); else out(NIGHT);
            for (n = 4; n; n--) { out(NIGHT); out(NIGHT); out(NIGHT); out(NIGHT); }
            if (y == 5) out(0xc67f); else out(NIGHT);
            out(NIGHT); out(NIGHT);
        }
    }
    // first: where lane 1 begins, in 32nds of a pixel and 64 pixels too high. wide: the width of a lane.
    first = 84*32; wide = 0; last = 99; tiles = 0; side = 0; shown[0] = VOID; shown[6] = VOID;
    for (r = 1; r < 23; r++) {
        first += 16 - px; wide += 16;
        id = (pos + far[r]) >> 3;
        if (side) { side--; if (!side) { before = 0; paint(); } }
        if (id != last) {
            // A tile with nothing in front of it shows its front edge for a line or two.
            last = id; before = tiles;
            tiles = row[id & 15]; gold = rich[id & 15];
            before = before & ~tiles;
            if (before) { side = 1; if (r > 9) side = 2; }
            odd = id & 1;
            paint();
        }
        ball = 0; n = r + 7 - top;
        if (n < 4) {
            ball = 1; from = 18; to = 22;
            if (n == 0 || n == 3) { from = 19; to = 21; }
        } else if (r == 18 && high) if (tiles >> (px >> 4) & 1) { ball = 2; from = 18; to = 22; }
        x = 0; e = first; p = shown;
        while (x < 40) {
            if (p == shown + 6) end = 40;
            else {
                end = 0; if (e > 2048) end = (e >> 5) - 64;
                if (end > 40) end = 40;
                e += wide;
            }
            if (end > x) {
                c = *p;
                if (ball) if (end > from) marble();
                n = end - x; x = end;
                for (; n > 3; n -= 4) { out(c); out(c); out(c); out(c); }
                for (; n; n--) out(c);
            }
            p++;
        }
    }
    out(score); out(best); out(marbles); out(level); out(event); out(over);
}

void start() {
    score = 0; marbles = 3; level = 1; speed = 2; over = 0; event = 0; pos = 0; px = 56;
    high = 0; rise = 0; fall = 0; safe = 0; path = 3; solid = 0; gap = 0;
    for (k = 0; k < 16; k++) { row[k] = 62; rich[k] = 0; }
}

void roll() {
    event = 0;
    if (fall) {
        fall++;
        if (fall < 9) return;
        // Another marble, dropped on the way through
        fall = 0; high = 40; rise = 16; safe = 1;
        px = (path << 4) + 8;
        for (k = 0; k < 16; k++) row[k] = row[k] | (1 << path);
    }
    if (key & 1) if (px > 6) px -= 4;
    if (key & 2) if (px < 106) px += 4;
    if (high) {
        // rise is 16 too high, to stay above 0
        high += rise; rise -= 2;
        if (high < 17) { high = 0; } else high -= 16;
    } else if (key & 20) { high = 10; rise = 26; }
    k = pos >> 3;
    pos += speed;
    if (pos >> 3 != k) {
        lay(); score++;
        if (score % 50 == 0) { level++; if (speed < 4) speed++; }
    }
    if (!high) {
        safe = 0;
        k = ((pos + 9) >> 3) & 15; n = 1 << (px >> 4);
        if (row[k] & n) {
            if (rich[k] & n) { rich[k] = 0; score += 5; event = 1; }
        } else {
            fall = 1; event = 2; marbles--;
            if (!marbles) over = 1;
        }
    }
    if (score > best) best = score;
}

void main() {
    seed = 11;
    start();
    while (1) {
        draw();
        key = in();
        if (key == EOF) return;
        if (key & 32) start();
        else if (!over) roll();
        else if (fall && fall < 9) fall++;
    }
}
