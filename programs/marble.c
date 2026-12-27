// Marble Drop. Roll along tiles that float over nothing, and jump the gaps.
// It draws on the screen and reads the keyboard of docs/screen.md. Left and right steer, up or Space jumps, and Enter starts again.
// The picture is 40 x 30: the night, a box for each tile on each line, and the marble with its shadow.
#width 16
const VOID = 0x1887; const NIGHT = 0x10a8;
// The ones used most come first, because the RAM head has to walk between them.
word n, c, x, end, e, p, wide, first, side, r, id, last;
word shown[6];                // the colours of lanes 1 to 5
word tiles, gold, odd, before, lane;
word top, high, rise, px, pos, speed, fall, safe, tell, zeros, j, m;
word score, best, marbles, level, event, over, key, seed, path, solid, gap, k, q;
word row[16], rich[16];       // the tiles ahead, by row: a bit for each lane, 1 to 5
word far[] = {0, 75, 50, 38, 30, 25, 21, 19, 17, 15, 14, 12, 12, 11, 10, 9, 9, 8, 8, 8, 7, 7, 7};    // how far away each line of the picture is, in eighths of a tile

const BLUE = 0x3b9a; const PALE = 0x6d7f; const GOLD = 0xfe87; const EDGE = 0x2211; const SHADE = 0x2124; const STAR = 0xc67f;
const WHITE = 0xffff; const LIGHT = 0xffd4; const BODY = 0xfdc3; const DARK = 0xc3a1;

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
            c = BLUE; if ((lane ^ odd) & 1) c = PALE;
            if (gold & 1) c = GOLD;
        } else { c = VOID; if (before & 1) c = EDGE; }
        shown[lane] = c;
    }
    tiles = row[id & 15]; gold = rich[id & 15];
}

void status() {
    out(15); out(7); out(12); say("Score "); n = score; number();
    out(15); out(7); say("  Best "); n = best; number();
    out(15); out(10); say("  Marbles "); n = marbles; number();
    out(15); out(8); say("  Level "); n = level; number();
    if (event == 1) { out(15); out(9); say("\nGold! +5"); }
    if (event == 2 && !over) { out(15); out(15); say("\nOver the edge!"); }
    if (over) { out(15); out(36); say("\nGame over. Enter starts a new game."); }
    tell = 0;
}
// A pace of 0 waits for a key, so the game rests when the last marble is gone
void pace() { out(16); out(1); out(over && fall > 8 ? 0 : 50); }

void draw() {
    out(2); out(NIGHT); out(6); out(0); out(0); out(40); out(8);
    out(2); out(WHITE); out(5); out(20); out(2);
    out(2); out(STAR); out(5); out(37); out(5);
    out(2); out(VOID); out(6); out(0); out(8); out(40); out(22);
    // first: where lane 1 begins, in 32nds of a pixel and 64 pixels too high. wide: the width of a lane.
    first = 84*32; wide = 0; last = 99; tiles = 0; side = 0;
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
        e = first; x = 0; if (e > 2048) x = (e >> 5) - 64;
        for (p = shown + 1; p < shown + 6; p++) {
            e += wide;
            end = 0; if (e > 2048) end = (e >> 5) - 64;
            c = *p;
            if (c != VOID) if (end > x) { out(2); out(c); out(6); out(x); out(r + 7); out(end - x); out(1); }
            x = end;
        }
    }
    // The marble is 4 wide. Its shadow stays on the tiles.
    top = 21 - (high >> 2);
    if (fall) top = 22 + fall;
    if (high) if (25 - top > 3) if (row[(pos + far[18]) >> 3 & 15] >> (px >> 4) & 1) { out(2); out(SHADE); out(6); out(18); out(25); out(4); out(1); }
    out(12); out(1); out(18); out(top); out(0);
}

void start() {
    score = 0; marbles = 3; level = 1; speed = 2; over = 0; event = 0; pos = 0; px = 56;
    high = 0; rise = 0; fall = 0; safe = 0; path = 3; solid = 0; gap = 0;
    for (k = 0; k < 16; k++) { row[k] = 62; rich[k] = 0; }
    tell = 1; pace();
}

void roll() {
    if (event) { event = 0; tell = 1; }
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
        lay(); score++; tell = 1;
        if (score % 50 == 0) { level++; if (speed < 4) speed++; }
    }
    if (!high) {
        safe = 0;
        k = ((pos + 9) >> 3) & 15; n = 1 << (px >> 4);
        if (row[k] & n) {
            if (rich[k] & n) { rich[k] = 0; score += 5; event = 1; tell = 1; }
        } else {
            fall = 1; event = 2; marbles--; tell = 1;
            if (!marbles) over = 1;
        }
    }
    if (score > best) best = score;
}

void main() {
    out(1); out(40); out(30);
    mix(VOID); mix(NIGHT); mix(BLUE); mix(PALE); mix(GOLD); mix(EDGE); mix(SHADE); mix(STAR); mix(WHITE); mix(LIGHT); mix(BODY); mix(DARK);
    out(10); out(1); out(4); out(4);
    out(2); out(LIGHT); out(6); out(1); out(0); out(1); out(4);
    out(2); out(BODY); out(6); out(2); out(0); out(1); out(4);
    out(2); out(WHITE); out(6); out(0); out(1); out(1); out(2);
    out(2); out(DARK); out(6); out(3); out(1); out(1); out(2);
    out(11);
    seed = 11;
    start();
    while (1) {
        draw();
        if (tell) status();
        out(0);
        key = in();
        if (key == EOF) return;
        if (key == 32) start();
        else if (!over) roll();
        else if (fall < 9) { fall++; if (fall == 9) pace(); }
    }
}
