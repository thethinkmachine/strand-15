// Canyon Run. Fly low through a canyon, past the pillars, over and under the bridges and through the rings.
// It draws on the screen and reads the keyboard of docs/screen.md. The arrows steer, and Enter starts again.
// The picture is 40 x 30. It is drawn from far to near, so that near things cover the far ones.
#width 16
const SKY = 0xfd8f; const RIVER = 0x2c11;
const BEAM = 0x7a28; const RING = 0xffe0; const WING = 0xc0a5; const WHITE = 0xffff;
const HAZE = 0x0841;          // each slice further away adds this to a colour
// The ones used most come first, because the RAM head has to walk between them.
word k, s, t, b, n, d, j, u, v, w, y, m, kind, frac, base, px, eye, lean, tell, zeros;
word cen[16], what[16];       // the canyon ahead, by slice: its middle, and what is in the way
word speed, boost, safe, event, over, shield, level, score, best, seed, key, center, turn, bend, r;
word scale[] = {0, 64, 59, 55, 51, 48, 45, 43, 40, 38, 37, 35, 33, 32, 31, 30, 28, 27, 26, 26, 25, 24,
             23, 23, 22, 21, 21, 20, 20, 19, 19, 18, 18, 17, 17, 17, 16, 16, 16, 15, 15, 15, 14, 14,
             14, 14, 13, 13, 13, 13, 13, 12, 12, 12, 12, 12, 11, 11, 11, 11, 11, 11, 11, 10, 10, 10,
             10, 10, 10, 10, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 8, 8, 8, 8, 8, 8, 8, 8,
             8};    // 64ths of a pixel, by eighths of a slice
word ox[16], oy[16];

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

void status() {
    out(15); out(7); out(12); say("Score "); n = score; number();
    out(15); out(7); say("  Best "); n = best; number();
    out(15); out(9); say("  Shield "); n = shield; number();
    out(15); out(8); say("  Level "); n = level; number();
    if (event == 1) { out(15); out(22); say("\nThrough the ring! +10"); }
    if (event == 2 && !over) { out(15); out(7); say("\nCrash!"); }
    if (over) { out(15); out(35); say("\nGame over. Enter starts a new run."); }
    tell = 0;
}
// A pace of 0 waits for a key, so the game rests when it is over
void pace() { out(16); out(1); out(over ? 0 : 50); }

// The picture. Farther than the last slice there is only sky and river.
void draw() {
    out(2); out(SKY); out(6); out(0); out(0); out(40); out(12);
    out(2); out(RIVER); out(6); out(0); out(12); out(40); out(18);
    for (k = 9; k; k--) {
        s = scale[8*k - frac];
        t = ((60 - eye)*s) >> 6; if (t < 12) t = 12 - t; else t = 0;
        b = 12 + ((eye*s) >> 6); if (b > 30) b = 30;
        m = (base + k) & 1;
        j = (base + k) & 15;
        d = cen[j] - px;
        // The canyon goes from u to v. Columns are 336 too high here, to stay above 0.
        u = ((d - 26)*s + 0x5900) >> 6; if (u > 336) { out(2); out(k*HAZE + (m ? 0xa326 : 0xa285)); out(6); out(0); out(t); out(u - 336); out(b - t); }
        v = ((d + 26)*s + 0x5900) >> 6; if (v < 376) { out(2); out(k*HAZE + (m ? 0x61c5 : 0x6145)); out(6); out(v - 336); out(t); out(376 - v); out(b - t); }
        if (k == 9) continue;
        kind = what[j];
        if (!kind) continue;
        if (kind == 1) {
            d = ox[j] - px;
            u = ((d - 5)*s + 0x5900) >> 6; if (u < 336) u = 336;
            v = ((d + 5)*s + 0x5900) >> 6; if (v < 336) v = 336;
            w = v - u;
            if (w) { out(2); out(k*HAZE + 0x5128); out(6); out(u - 336); out(t); out(w); out(b - t); }
        }
        else if (kind < 4) {
            // A bridge from wall to wall, from the floor up or the top down
            if (u < 336) u = 336;
            y = (((eye - 26)*s + 0x4300) >> 6) - 256; m = b;
            if (kind == 3) { m = 6*s >> 6; if (m > y) m = 0; else m = y - m; y = t; }
            if (m > y) { out(2); out(BEAM); out(6); out(u - 336); out(y); out(v - u); out(m - y); }
        }
        else {
            d = ox[j] - px;
            u = ((d - 9)*s + 0x5900) >> 6; if (u < 336) u = 336;
            v = ((d + 9)*s + 0x5900) >> 6; if (v < 336) v = 336;
            w = v - u;
            // A ring is 18 high, around oy. Rows are 256 too high here.
            d = eye - oy[j];
            y = ((d - 9)*s + 0x4300) >> 6; if (y < 256) y = 256;
            m = ((d + 9)*s + 0x4300) >> 6; if (m < 256) m = 256;
            if (w) {
                n = 1; if (s > 24) n = 2;
                m += n; u -= 336; y -= 256; m -= 256;
                out(2); out(RING);
                if (w <= n + n) { out(6); out(u); out(y); out(w); out(m - y); }
                else {
                    out(6); out(u); out(y); out(w); out(n);
                    out(6); out(u); out(m - n); out(w); out(n);
                    out(6); out(u); out(y); out(n); out(m - y);
                    out(6); out(u + w - n); out(y); out(n); out(m - y);
                }
            }
        }
    }
    out(12); out(1); out(lean + 16); out(16); out(0);
}

void start() {
    base = 0; frac = 0; px = 1000; center = 1000; eye = 30; turn = 9; bend = 0;
    score = 0; shield = 4; level = 1; speed = 2; boost = 0; safe = 0; over = 0; event = 0;
    for (k = 0; k < 16; k++) { cen[k] = 1000; what[k] = 0; }
    lean = 0; tell = 1; pace();
}

void hit() {
    if (safe) return;
    safe = 20; event = 2; shield--; tell = 1;
    if (!shield) { over = 1; pace(); }
}

void fly() {
    if (event) { event = 0; tell = 1; }
    lean = 0;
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
        score++; tell = 1;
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
    out(1); out(40); out(30);
    mix(SKY); mix(RIVER); mix(BEAM); mix(RING); mix(WING); mix(WHITE);
    for (k = 1; k < 10; k++) { n = k*HAZE; mix(n + 0xa285); mix(n + 0xa326); mix(n + 0x6145); mix(n + 0x61c5); mix(n + 0x5128); }
    // The glider: a white body between two red wings that hang down at the tips
    out(10); out(1); out(9); out(4);
    out(2); out(WING); out(6); out(2); out(1); out(5); out(1); out(6); out(0); out(2); out(9); out(1);
    out(6); out(0); out(3); out(2); out(1); out(6); out(7); out(3); out(2); out(1);
    out(2); out(WHITE); out(6); out(4); out(0); out(1); out(4);
    out(11);
    seed = 7;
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
