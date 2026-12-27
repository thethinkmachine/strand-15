// Star Trench. Dive along a trench on a dark moon, past towers and beams, and shoot the turrets.
// A level ends at a golden port. Shoot that too.
// It draws on the screen and reads the keyboard of docs/screen.md. The arrows steer, Space fires and Enter starts again.
// The picture is 40 x 30. It is drawn from far to near, so that near things cover the far ones.
#width 16
const SKY = 0x0864; const FLOOR = 0x2988;
const BEAM = 0x6b6d; const TURRET = 0xc8a5; const PORT = 0xfdc3; const FIRE = 0xfc60; const WHITE = 0xffff;
const WING = 0xb5b8; const TIP = 0xf8a3; const SHOT = 0x47e9;
const HAZE = 0x0841;          // each slice further away takes this from a colour
// The ones used most come first, because the RAM head has to walk between them.
word k, s, t, b, n, d, j, u, v, w, y, m, kind, frac, base, px, eye, lean, tell, zeros;
word what[16];                // what is in the way, by slice
word speed, beam, safe, event, over, shield, level, score, best, seed, key, r;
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

// One more slice of the trench, nine ahead
void grow() {
    j = (base + 9) & 15;
    what[j] = 0;
    if (base & 1 || base < 4) return;
    random();
    if ((base & 63) == 60) { what[j] = 5; ox[j] = 1000; oy[j] = 12; return; }
    if ((base & 63) > 54) return;
    if (base & 2) { what[j] = 4; ox[j] = 984 + (r & 31); random(); oy[j] = 10 + (r & 31); }     // a turret
    else if (r & 1) { what[j] = 1; ox[j] = 984 + (r >> 2 & 31); }                               // a tower
    else what[j] = 2 + (r >> 1 & 1);                                                            // a low beam, or a high one
}
void status() {
    out(15); out(7); out(12); say("Score "); n = score; number();
    out(15); out(7); say("  Best "); n = best; number();
    out(15); out(9); say("  Shield "); n = shield; number();
    out(15); out(8); say("  Level "); n = level; number();
    if (event == 1) { out(15); out(11); say("\nA hit! +10"); }
    if (event == 2 && !over) { out(15); out(7); say("\nCrash!"); }
    if (event == 3) { out(15); out(22); say("\nThe port is gone! +50"); }
    if (over) { out(15); out(35); say("\nGame over. Enter starts a new run."); }
    tell = 0;
}
// A pace of 0 waits for a key, so the game rests when it is over
void pace() { out(16); out(1); out(over ? 0 : 50); }

// The picture. Farther than the last slice there is only sky and floor.
void draw() {
    out(2); out(SKY); out(6); out(0); out(0); out(40); out(12);
    out(2); out(FLOOR); out(6); out(0); out(12); out(40); out(18);
    for (k = 9; k; k--) {
        s = scale[8*k - frac];
        t = ((60 - eye)*s) >> 6; if (t < 12) t = 12 - t; else t = 0;
        b = 12 + ((eye*s) >> 6); if (b > 30) b = 30;
        m = (base + k) & 1;
        j = (base + k) & 15;
        d = 1000 - px;
        // The canyon goes from u to v. Columns are 336 too high here, to stay above 0.
        u = ((d - 26)*s + 0x5900) >> 6; if (u > 336) { out(2); out((m ? 0x9517 : 0x8494) - k*HAZE); out(6); out(0); out(t); out(u - 336); out(b - t); }
        v = ((d + 26)*s + 0x5900) >> 6; if (v < 376) { out(2); out((m ? 0x63d1 : 0x5b4f) - k*HAZE); out(6); out(v - 336); out(t); out(376 - v); out(b - t); }
        if (k == 9) continue;
        kind = what[j];
        if (!kind) continue;
        if (kind == 1) {
            d = ox[j] - px;
            u = ((d - 5)*s + 0x5900) >> 6; if (u < 336) u = 336;
            v = ((d + 5)*s + 0x5900) >> 6; if (v < 336) v = 336;
            w = v - u;
            if (w) { out(2); out(0xa2ec - k*HAZE); out(6); out(u - 336); out(t); out(w); out(b - t); }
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
            u = ((d - 7)*s + 0x5900) >> 6; if (u < 336) u = 336;
            v = ((d + 7)*s + 0x5900) >> 6; if (v < 336) v = 336;
            w = v - u;
            // A turret is 14 wide and high, around oy. Rows are 256 too high here.
            d = eye - oy[j];
            y = ((d - 7)*s + 0x4300) >> 6; if (y < 256) y = 256;
            m = ((d + 7)*s + 0x4300) >> 6; if (m < 256) m = 256;
            if (w) {
                n = 1; if (s > 20) n = 2; if (s > 40) n = 3;
                m += n; u -= 336; y -= 256; m -= 256;
                out(2); out(kind == 4 ? TURRET : kind == 5 ? PORT : FIRE);
                if (kind < 6) {
                    // A white eye
                    out(6); out(u); out(y); out(w); out(m - y);
                    if (w > n + n && m > y + n + n) { out(2); out(WHITE); out(6); out(u + n); out(y + n); out(w - n - n); out(m - y - n - n); }
                }
                else if (w <= n + n) { out(6); out(u); out(y); out(w); out(m - y); }
                else {
                    out(6); out(u); out(y); out(w); out(n);
                    out(6); out(u); out(m - n); out(w); out(n);
                    out(6); out(u); out(y); out(n); out(m - y);
                    out(6); out(u + w - n); out(y); out(n); out(m - y);
                }
            }
        }
    }
    out(12); out(1); out(lean + 16); out(12); out(0);
    if (beam > 2) { out(12); out(2); out(lean + 16); out(12); out(0); }
}

void start() {
    base = 0; frac = 0; px = 1000; eye = 30;
    score = 0; shield = 4; level = 1; speed = 2; beam = 0; safe = 0; over = 0; event = 0;
    for (k = 0; k < 16; k++) what[k] = 0;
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
    if (beam) beam--;
    else if (key & 16) {
        beam = 4;
        for (k = 1; k < 9; k++) {
            j = (base + k) & 15; kind = what[j];
            if (kind == 1 && px - ox[j] + 4 < 9) break;                // a tower stops the shot
            if (kind == 4 || kind == 5) if (px - ox[j] + 11 < 23 && eye - 8 - oy[j] + 11 < 23) {
                what[j] = 6; event = 1; score += 10; tell = 1;
                if (kind == 5) { event = 3; score += 40; shield = 4; }
                break;
            }
        }
    }
    frac += speed;
    if (frac > 7) {
        frac -= 8;
        base++; grow();
        score++; tell = 1;
        if (!(base & 63)) { level++; if (speed < 5) speed++; }
        j = (base + 1) & 15;
        // The ship flies 8 below the eye.
        kind = what[j]; d = px - ox[j];
        if (kind == 1) { if (d + 8 < 17) hit(); }
        else if (kind == 2) { if (eye < 32) hit(); }
        else if (kind == 3) { if (eye > 29) hit(); }
        else if (kind == 4) { if (d + 8 < 17 && eye - 8 - oy[j] + 8 < 17) hit(); }
    }
    d = px - 1000;
    if (d + 20 > 40) { if (d & 0x8000) px = 980; else px = 1020; }
    if (score > best) best = score;
}

void main() {
    out(1); out(40); out(30);
    mix(SKY); mix(FLOOR); mix(BEAM); mix(TURRET); mix(PORT); mix(FIRE); mix(WHITE); mix(WING); mix(TIP); mix(SHOT);
    for (k = 1; k < 10; k++) { n = k*HAZE; mix(0x8494 - n); mix(0x9517 - n); mix(0x5b4f - n); mix(0x63d1 - n); mix(0xa2ec - n); }
    // The ship: a white body between two wings with red tips. A shot is two green lines.
    out(10); out(1); out(9); out(8);
    out(2); out(WING); out(6); out(2); out(5); out(5); out(1); out(6); out(1); out(6); out(7); out(1);
    out(6); out(1); out(7); out(1); out(1); out(6); out(7); out(7); out(1); out(1);
    out(2); out(TIP); out(6); out(0); out(4); out(1); out(4); out(6); out(8); out(4); out(1); out(4);
    out(2); out(WHITE); out(6); out(4); out(4); out(1); out(4);
    out(11);
    out(10); out(2); out(9); out(8);
    out(2); out(SHOT); out(6); out(1); out(0); out(1); out(8); out(6); out(7); out(0); out(1); out(8);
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
