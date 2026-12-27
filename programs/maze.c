// Gem Maze. Find three gems, then the exit. Every level is a new maze.
// It draws on the screen and reads the keyboard of docs/screen.md. Left and right turn, up and down walk, and N is a new maze.
// The picture is 40 x 32: the floor and the ceiling, and then a box for each run of equal columns.
// Events: 1 blocked, 2 took a gem, 3 the exit is locked, 4 escaped.
#width 16
word x, y, rx, ry, d, id, last, wall, i, h, c, col, back, open, fx, fy, cell;
word px, py, ang, dx, dy, sx, sy, hx, hy;
word key, gems, event, level, seed, at, n, r, tries, tell, wide, tint, half;
const CEILING = 0x18e8; const DARK = 0x10a5; const DIM = 0x28e3; const GROUND = 0x4186;
// Positions have 4 bits of cell and 12 of fraction. There are 16 headings.
word cosine[] = {1024, 946, 724, 392, 0, -392, -724, -946, -1024, -946, -724, -392, 0, 392, 724, 946};
word across[] = {451, 416, 319, 172, 0, -172, -319, -416, -451, -416, -319, -172, 0, 172, 319, 416};  // one column's turn
// Colours for the two faces of a wall, a gem, the locked exit and the open one.
word paint[] = {0xd3c7, 0x9285, 0xff2a, 0xe5a3, 0xb8c9, 0x8886, 0x4f33, 0x2dcd};
// Half the wall's height by distance in sixteenths of a cell.
word tall[] = {16,16,16,16,16,16,16,16,16,16,16,16,16,16,16,16,16,16,16,15,15,14,13,13,12,12,11,11,10,10,10,9,
               9,9,9,8,8,8,8,7,7,7,7,7,7,6,6,6,6,6,6,6,6,5,5,5,5,5,5,5,5,5,5,5};
word way[] = {1, 16, -1, -16};
word map[256];    // 1 wall, 2 gem, 3 exit

// A colour is named by its own RGB565 value. The screen wants its parts from 0 to 255.
void mix(word c) { out(3); out(c); out(((c >> 11)*527 + 23) >> 6); out(((c >> 5 & 63)*259 + 33) >> 6); out(((c & 31)*527 + 23) >> 6); }
// A colour, and the same one far away
void mixes(word c) { mix(c); mix(((c >> 1) & 0x7bef) + ((c >> 2) & 0x39e7)); }

// Letters go in pieces, each with its length in front
void status() {
    out(15); out(7); out(12); say("Level ");
    if (level > 99) { out(15); out(1); out('0' + level/100 % 10); }
    if (level > 9) { out(15); out(1); out('0' + level/10 % 10); }
    out(15); out(1); out('0' + level % 10);
    out(15); out(10); say("  Gems "); out('0' + gems); say("/3");
    if (event == 1) { out(15); out(8); say("\nBlocked"); }
    if (event == 2) { out(15); out(11); say("\nTook a gem"); }
    if (event == 3) { out(15); out(23); say("\nLocked: find every gem"); }
    if (event == 4) { out(15); out(41); say("\nEscaped! Press any key for the next maze"); }
    if (gems == 3 && event < 3) { out(15); out(17); say("\nThe exit is open"); }
    tell = event;
}

void random() { seed = seed*25173 + 13849; r = seed >> 8; }

// Carve a maze by walking at random and backing out of dead ends. Cells are at odd places.
// Until then each one remembers the way in, plus 8.
void build() {
    for (i = 0; i < 256; i++) map[i] = 1;
    for (i = 15; i < 256; i += 16) map[i] = 9;    // stops the walk at the side
    map[221] = 9;                                 // the exit's corner stays out of it
    at = 17; map[17] = 8;
    while (1) {
        random();
        for (tries = 4; tries; tries--) {
            r = (r+1) & 3;
            n = at + 2*way[r];
            if (n < 240 && map[n] == 1) break;
        }
        if (tries) {
            map[at + way[r]] = 0;
            map[n] = 8 + r;
            at = n;
        } else {
            n = at;
            if (at != 17) at -= 2*way[map[n] - 8];
            map[n] = 0;
            if (n == 17) break;
        }
    }
    // A few extra openings make loops.
    for (i = 0; i < 4; i++) { random(); map[50 + 2*(r&3) + 32*((r>>2)&3) + 16*(i&1) - (i&1)] = 0; }
    random();
    map[29] = 2; map[209] = 2; map[85 + 2*(r&3) + 32*((r>>2)&3)] = 2;
    map[221] = 3; map[220] = 0;
    px = 0x1800; py = 0x1800; gems = 0;
    ang = map[18] ? 4 : 0; tell = 1;
}

void draw() {
    dx = cosine[ang]; dy = cosine[(ang+12) & 15];
    sy = across[ang]; sx = -across[(ang+12) & 15];
    rx = 16*dx - 20*sx; ry = 16*dy - 20*sy;
    fx = px << 4; fy = py << 4;
    cell = ((py >> 8) & 240) + (px >> 12);
    open = gems == 3; wide = 0; tint = 0; half = 0;
    out(2); out(CEILING); out(6); out(0); out(0); out(40); out(7);
    out(2); out(DARK); out(6); out(0); out(7); out(40); out(9);
    out(2); out(DIM); out(6); out(0); out(16); out(40); out(9);
    out(2); out(GROUND); out(6); out(0); out(25); out(40); out(7);
    for (col = 40; col; col--) {
        // x and y are fractions of a cell that fill the word, so the carry says when a ray
        // enters the next cell. Going backwards it is the missing carry, which back allows for.
        x = fx; y = fy; d = 0; id = cell; last = cell; back = 0; c = 0;
        if (rx & 0x8000) back--;
        if (ry & 0x8000) back -= 16;
        // Quarter-cell steps. The map is far away in RAM, so look only on entering a new cell.
        while (1) {
            d += 4;
            if ((x += rx) < rx) id++;
            if ((y += ry) < ry) id += 16;
            if ((id += back) != last) {
                wall = map[id];
                if (wall) break;
                last = id;
            }
        }
        // Which face? If the step crossed a corner, see what is beside it.
        i = (id ^ last) & 15;
        if (i && ((id ^ last) & 240) && !map[(last & 240) + (id & 15)]) i = 0;
        // h: how far past the surface, hx: the step. Halve the step twice to go back to it.
        if (i) { h = x; hx = rx; hy = ry; i = y; } else { h = y; hx = ry; hy = rx; i = x; c = 1; }
        if (hx & 0x8000) { h = -h; hx = -hx; }
        hx = hx >> 1; hy = (hy >> 1) | (hy & 0x8000);
        if (h >= hx) { h -= hx; i -= hy; d -= 2; }
        if (h >= hx >> 1) { i -= (hy >> 1) | (hy & 0x8000); d--; }

        c += 2*wall - 2;
        if (wall == 3 && open) c += 2;
        c = paint[c];
        if (wall == 1 && (i & 0x4000)) c -= 0x1082;
        if (d < 64) h = tall[d]; else h = d < 84 ? 4 : d < 117 ? 3 : 2;
        if (d >= 40) c = ((c >> 1) & 0x7bef) + ((c >> 2) & 0x39e7);

        if (c != tint || h != half) {
            if (wide) { out(2); out(tint); out(6); out(40 - col - wide); out(16 - half); out(wide); out(half + half); }
            tint = c; half = h; wide = 0;
        }
        wide++;
        rx += sx; ry += sy;
    }
    out(2); out(tint); out(6); out(40 - wide); out(16 - half); out(wide); out(half + half);
}

// Look three quarter steps ahead at (x, y). Is the way clear?
word clear() {
    id = ((y >> 8) & 240) + (x >> 12);
    wall = map[id];
    if (wall == 2) { map[id] = 0; gems++; event = 2; return 1; }
    if (wall == 3) event = gems == 3 ? 4 : 3;
    return !wall;
}

void walk() {
    if (key & 8) { dx = -dx; dy = -dy; }
    // One axis at a time, to slide along walls.
    x = px + 3*dx; y = py; i = 0;
    if (clear()) { if (dx) i = 1; px += 2*dx; }
    x = px; y = py + 3*dy;
    if (clear()) { if (dy) i = 1; py += 2*dy; }
    if (!i && !event) event = 1;
}

void main() {
    out(1); out(40); out(32);
    mix(CEILING); mix(DARK); mix(DIM); mix(GROUND);
    for (i = 0; i < 8; i++) mixes(paint[i]);
    mixes(paint[0] - 0x1082); mixes(paint[1] - 0x1082);
    level = 1;
    build();
    while (1) {
        draw();
        if (tell || event) status();
        out(0);
        key = in();
        if (key == EOF) return;
        if (event == 4 || key == 'n') {
            if (event == 4) level++;
            event = 0;
            build();
        } else {
            event = 0;
            if (key > 31) continue;
            if (key & 1) ang = (ang + 15) & 15;
            else if (key & 2) ang = (ang + 1) & 15;
            else if (key & 12) walk();
        }
    }
}
