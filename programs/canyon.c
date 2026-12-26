// Canyon Run. Fly low through a canyon, past the pillars, over and under the bridges and through the rings.
// Input: 1 left, 2 right, 4 up, 8 down, added together. 0 flies on, 32 starts again.
// Each frame is 40 x 30 RGB565 pixels, column by column from the left, each from the top down.
// After them: score, best, shield, level, event, over. Events: 1 a ring, 2 a crash.
#width 16
const SKY = 0xfd8f; const RIVER = 0x2c11;
const HAZE = 0x0841;          // each slice further away adds this to a colour
// The ones used most come first, because the RAM head has to walk between them.
word n, m, c, y, end, t, b, wall, x, stop, edge, low, high, near, k, u, v, w;
word gc, g0, g1, gx, oc, o0, o1, p0, p1;
word nearA, fromA, toA, topA, footA, wallA;                 // the nearest pillar, and the next one
word nearB, fromB, toB, topB, footB, wallB;
word nearC, fromC, toC, y0C, y1C, y2C, y3C, ringC;          // the nearest bridge or ring, and the next one
word nearD, fromD, toD, y0D, y1D, y2D, y3D, ringD;
word s, d, right, pack, kind, frac, base, px, eye, lean, j;
word rights[11];              // the right wall by slice: column + 64*top + 2048*bottom
word cen[16], what[16];       // the canyon ahead, by slice: its middle, and what is in the way
word speed, boost, safe, event, over, shield, level, score, best, seed, key, center, turn, bend, r;
word scale[] = {0, 64, 59, 55, 51, 48, 45, 43, 40, 38, 37, 35, 33, 32, 31, 30, 28, 27, 26, 26, 25, 24,
             23, 23, 22, 21, 21, 20, 20, 19, 19, 18, 18, 17, 17, 17, 16, 16, 16, 15, 15, 15, 14, 14,
             14, 14, 13, 13, 13, 13, 13, 12, 12, 12, 12, 12, 11, 11, 11, 11, 11, 11, 11, 10, 10, 10,
             10, 10, 10, 10, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 8, 8, 8, 8, 8, 8, 8, 8,
             8};    // 64ths of a pixel, by eighths of a slice
word ox[16], oy[16];

void random() { seed = seed*25173 + 13849; r = seed >> 7; }

// One more slice of canyon, nine ahead
void grow() {
    j = (base + 9) & 15;
    if (!turn) { random(); turn = 4 + (r & 7); bend = ((r >> 3) & 7) - 3; if (bend == 4) bend = -4; }
    turn--;
    center += bend;
    cen[j] = center; what[j] = 0;
    if (base & 1 || base < 4) return;
    random();
    if (base & 2) { what[j] = 1; ox[j] = center + (r & 31) - 16; }      // a pillar
    else {
        kind = r & 3;
        if (kind > 1) { what[j] = 4; random(); ox[j] = center + (r & 15) - 8; oy[j] = 14 + ((r >> 4) & 15); }
        else what[j] = 2 + kind;                                         // a low bridge, or a high one
    }
}


// What is in the way at slice k
void thing() {
    if (kind == 1) {
        if (!nearB) {
            d = ox[j] - px;
            u = ((d - 5)*s + 0x5900) >> 6; if (u < 336) u = 336; u -= 336;
            v = ((d + 5)*s + 0x5900) >> 6; if (v < 336) v = 336; v -= 336;
            if (nearA) { nearB = k; fromB = u; toB = v; topB = t; footB = b; wallB = k*HAZE + 0x5128; }
            else { nearA = k; fromA = u; toA = v; topA = t; footA = b; wallA = k*HAZE + 0x5128; }
        }
    } else if (!nearD) {
        if (kind == 4) {
            d = ox[j] - px;
            u = ((d - 9)*s + 0x5900) >> 6; if (u < 336) u = 336; u -= 336;
            v = ((d + 9)*s + 0x5900) >> 6; if (v < 336) v = 336; v -= 336;
            // A ring is 18 high, around oy
            d = eye - oy[j];
            w = ((d - 9)*s + 0x4300) >> 6; if (w < 256) w = 256; w -= 256;
            m = ((d + 9)*s + 0x4300) >> 6; if (m < 256) m = 256; m -= 256;
            y = 1; if (s > 24) y = 2;
            if (nearC) { nearD = k; fromD = u; toD = v; y0D = w; y1D = w + y; y2D = m; y3D = m + y; ringD = y; }
            else { nearC = k; fromC = u; toC = v; y0C = w; y1C = w + y; y2C = m; y3C = m + y; ringC = y; }
        } else {
            u = edge; v = right;
            w = (((eye - 26)*s + 0x4300) >> 6) - 256;
            if (kind == 2) { m = b; }
            else { m = w - (6*s >> 6); w = t; }
            if (nearC) { nearD = k; fromD = edge; toD = right; y0D = w; y1D = m; y2D = 30; y3D = 30; ringD = 0; }
            else { nearC = k; fromC = edge; toC = right; y0C = w; y1C = m; y2C = 30; y3C = 30; ringC = 0; }
        }
    }
}

// The picture is in runs of equal columns. Left walls come from near to far, then what is
// between the walls, then the right walls from far to near.
void draw() {
    x = 0; edge = 0; right = 40; k = 0; pack = 0; rights[0] = 40;
    nearA = 0; nearB = 0; nearC = 0; nearD = 0;
    gx = lean + 16; low = gx; high = gx + 9;
    while (x < 40) {
        while (x >= edge) {
            if (pack) {                         // a right wall, one slice nearer
                near = k; t = (pack >> 6) & 31; b = pack >> 11;
                wall = k*HAZE + 0x6145; if ((base + k) & 1) wall += 0x80;
                k--; pack = rights[k]; edge = pack & 63;
                continue;
            }
            k++;
            if (k == 10 || edge == right) {     // the far end
                k--; near = 99; t = 12; b = 12; edge = right; pack = rights[k];
                continue;
            }
            near = k;
            s = scale[8*k - frac];
            t = ((60 - eye)*s) >> 6; if (t < 12) t = 12 - t; else t = 0;
            b = 12 + ((eye*s) >> 6); if (b > 30) b = 30;
            wall = k*HAZE + 0xa285; if ((base + k) & 1) wall += 0xa1;
            j = (base + k) & 15;
            d = cen[j] - px;
            // Columns are 336 too high here, to stay above 0
            u = ((d - 26)*s + 0x5900) >> 6; if (u < 336) u = 336; if ((u -= 336) > right) u = right;
            v = ((d + 26)*s + 0x5900) >> 6; if (v < 336 + u) v = 336 + u; if ((v -= 336) < right) right = v;
            edge = u;
            rights[k] = right + (t << 6) + (b << 11);
            if (kind = what[j]) {
                thing();
                if (u < low) low = u;
                if (v > high) high = v;
            }
        }
        stop = edge;
        if (x < low) { if (stop > low) stop = low; }
        if (x < low || x >= high) {
            // Nothing in the way here: sky, wall and river
            m = stop - x; x = stop;
            for (; m; m--) {
                for (n = t; n > 3; n -= 4) { out(SKY); out(SKY); out(SKY); out(SKY); }
                for (; n; n--) out(SKY);
                c = wall;
                for (n = b - t; n > 3; n -= 4) { out(c); out(c); out(c); out(c); }
                for (; n; n--) out(c);
                for (n = 30 - b; n > 3; n -= 4) { out(RIVER); out(RIVER); out(RIVER); out(RIVER); }
                for (; n; n--) out(RIVER);
            }
            continue;
        }
        // How far are the columns the same? Farther things first, so that nearer ones cover them.
        m = 0;
        if (nearB) if (near >= nearB) {
            if (x < fromB) { if (stop > fromB) stop = fromB; }
            else if (x < toB) { m = nearB; if (stop > toB) stop = toB; }
        }
        if (nearA) if (near >= nearA) {
            if (x < fromA) { if (stop > fromA) stop = fromA; }
            else if (x < toA) { m = nearA; if (stop > toA) stop = toA; }
        }
        u = t; v = b; w = wall; c = near;
        if (m) { c = m; if (m == nearA) { t = topA; b = footA; wall = wallA; } else { t = topB; b = footB; wall = wallB; } }
        oc = 0;
        if (nearD) if (c >= nearD) {
            if (x < fromD) { if (stop > fromD) stop = fromD; }
            else if (x < toD) {
                if (stop > toD) stop = toD;
                o0 = y0D; o1 = y1D; p0 = y2D; p1 = y3D; oc = 0x7a28;
                if (ringD) {
                    oc = 0xffe0;
                    if (x < fromD + ringD) { o1 = p1; if (stop > fromD + ringD) stop = fromD + ringD; }
                    else if (x + ringD >= toD) o1 = p1;
                    else if (stop + ringD > toD) stop = toD - ringD;
                }
            }
        }
        if (nearC) if (c >= nearC) {
            if (x < fromC) { if (stop > fromC) stop = fromC; }
            else if (x < toC) {
                if (stop > toC) stop = toC;
                o0 = y0C; o1 = y1C; p0 = y2C; p1 = y3C; oc = 0x7a28;
                if (ringC) {
                    oc = 0xffe0;
                    if (x < fromC + ringC) { o1 = p1; if (stop > fromC + ringC) stop = fromC + ringC; }
                    else if (x + ringC >= toC) o1 = p1;
                    else if (stop + ringC > toC) stop = toC - ringC;
                }
            }
        }
        gc = 0;
        if (x < gx) { if (stop > gx) stop = gx; }
        else if (x < gx + 9) {
            // The glider: a white body between two red wings that hang down at the tips
            gc = 0xc0a5; y = x - gx; if (y > 4) y = 8 - y;
            if (y == 4) { gc = 0xffff; g0 = 16; g1 = 20; stop = x + 1; }
            else {
                g0 = 18 - (y >> 1); g1 = g0 + 2;
                stop = x + 1;
            }
        }
        m = stop - x; x = stop;
        for (; m; m--) {
            y = 0;
            while (y < 30) {
                if (y < t) { c = SKY; end = t; }
                else if (y < b) { c = wall; end = b; }
                else { c = RIVER; end = 30; }
                if (oc) {
                    if (y < o0) { if (end > o0) end = o0; }
                    else if (y < o1) { c = oc; end = o1; }
                    else if (y < p0) { if (end > p0) end = p0; }
                    else if (y < p1) { c = oc; end = p1; }
                }
                if (gc) {
                    if (y < g0) { if (end > g0) end = g0; }
                    else if (y < g1) { c = gc; end = g1; }
                }
                if (end > 30) end = 30;
                n = end - y; y = end;
                for (; n > 3; n -= 4) { out(c); out(c); out(c); out(c); }
                for (; n; n--) out(c);
            }
        }
        t = u; b = v; wall = w;
    }
    out(score); out(best); out(shield); out(level); out(event); out(over);
}

void start() {
    base = 0; frac = 0; px = 1000; center = 1000; eye = 30; turn = 9; bend = 0;
    score = 0; shield = 4; level = 1; speed = 2; boost = 0; safe = 0; over = 0; event = 0;
    for (k = 0; k < 16; k++) { cen[k] = 1000; what[k] = 0; }
}

void hit() {
    if (safe) return;
    safe = 20; event = 2; shield--;
    if (!shield) over = 1;
}

void fly() {
    event = 0; lean = 0;
    if (key & 1) { px -= 3; lean--; }
    if (key & 2) { px += 3; lean++; }
    if (key & 4 && eye < 46) eye += 2;
    if (key & 8 && eye > 14) eye -= 2;
    if (safe) safe--;
    frac += speed;
    if (boost) { boost--; frac++; }
    if (frac > 7) {
        frac -= 8;
        base++; grow();
        score++;
        if (base % 48 == 0) { level++; if (speed < 5) speed++; }
        j = (base + 1) & 15;
        // The glider flies 8 below the eye.
        kind = what[j]; d = px - ox[j];
        if (kind == 1) { if (d + 8 < 17) hit(); }
        else if (kind == 2) { if (eye < 32) hit(); }
        else if (kind == 3) { if (eye > 29) hit(); }
        else if (kind == 4) {
            if (d + 10 < 21 && eye - 8 - oy[j] + 10 < 21) {
                event = 1; score += 10; boost = 16; if (shield < 4) shield++;
            }
        }
    }
    d = px - cen[(base + 1) & 15];
    if (d + 22 > 44) {
        if (d & 0x8000) px += 4; else px -= 4;
        hit();
    }
    if (score > best) best = score;
}

void main() {
    seed = 7;
    start();
    while (1) {
        draw();
        key = in();
        if (key == EOF) return;
        if (key & 32) start();
        else if (!over) fly();
    }
}
