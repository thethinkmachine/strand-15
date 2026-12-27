// Night Rally. Drive a winding, hilly road in the dark, past the traffic, and reach each checkpoint in time.
// It draws on the screen and reads the keyboard of docs/screen.md. Left and right steer, up is faster, down brakes, and Enter starts again.
// The picture is 40 x 30: the sky and the town, a few boxes for each line of road, and then the cars.
#width 16
const SKY = 0x10a8; const CITY = 0x0843; const LAMP = 0xfe87; const STAR = 0x6b6f; const WHITE = 0xffff;
const GRASS = 0x0a02; const FIELD = 0x1243; const TAR = 0x3186; const DUSK = 0x2945; const CHALK = 0xef5d; const RED = 0xc0a5;
const BLACK = 1; const TYRE = 0x2104; const PAINT = 0xfdc3; const GLASS = 0x2a0d; const TAIL = 0xf8a3; const TRIM = 0xc3a1;
const BLUE = 0x2d15; const VIOLET = 0x7a7a; const WINDOW = 0x18e8;
// The ones used most come first, because the RAM head has to walk between them.
word n, r, x, y, middle, half, road, kerb, id, k, d, j, m, body, tell, zeros;
word horizon, hill, curve, px, pos, speed, lean, turned;
word score, best, time, level, event, over, key, seed, q, tick, goal, want, slope;
word where[2], lane[2];       // the two cars ahead: how far, and in which lane
word far[] = {0, 80, 57, 44, 36, 31, 27, 24, 21, 19, 17, 16, 15, 14, 13, 12, 11, 11, 10, 10, 9, 9, 9, 8};    // how far away each line of road is
word bend[] = {0, 81, 74, 67, 60, 54, 48, 43, 38, 33, 28, 24, 20, 17, 14, 11, 8, 6, 4, 3, 2, 1, 0, 0};    // how far a curve moves it
word size[] = {23, 23, 23, 23, 23, 18, 15, 13, 11, 10, 8, 8, 7, 6, 6, 5, 5, 4, 4, 4, 4, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1};    // the line of road for a car, by half its distance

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

void status() {
    out(15); out(7); out(12); say("Score "); n = score; number();
    out(15); out(7); say("  Best "); n = best; number();
    out(15); out(7); say("  Time "); n = time; number();
    out(15); out(8); say("  Level "); n = level; number();
    out(15); out(1); out(10); n = speed << 2; number(); out(15); out(5); say(" km/h");
    if (event == 1) { out(15); out(22); say("\nCheckpoint! More time"); }
    if (event == 2 && !over) { out(15); out(7); say("\nCrash!"); }
    if (over) { out(15); out(36); say("\nGame over. Enter starts a new race."); }
    tell = 0;
}
// A pace of 0 waits for a key, so the game rests when it is over
void pace() { out(16); out(1); out(over ? 0 : 50); }

// Car k, on the line of road for its distance
void car() {
    d = where[k];
    if (d > 79) return;
    r = size[d >> 1];
    x = (64*128 + bend[r]*curve - px*r + (lane[k]*r*3 << 2)) >> 5;
    half = (r >> 2) + 1; y = r + horizon;                // y is the line under it
    x -= half;
    n = half; if (r < half) n = r;
    if (n > 1) { out(2); out(body); out(6); out(x); out(y - n + 1); out(half + half); out(n - 1); }
    out(2); out(WINDOW); out(6); out(x); out(y - n); out(half + half); out(1);
    if (n > 1) {
        out(2); out(TAIL);
        if (half < 3) { out(6); out(x); out(y - 1); out(half + half); out(1); }
        else { out(6); out(x); out(y - 1); out(2); out(1); out(6); out(x + half + half - 2); out(y - 1); out(2); out(1); }
    }
}

void draw() {
    horizon = 8 + hill;
    out(2); out(SKY); out(6); out(0); out(0); out(40); out(horizon - 2);
    out(2); out(WHITE); for (y = 1; y < horizon - 1; y += 2) { out(5); out((y*13 + 4) & 31); out(horizon - 2 - y); }
    out(2); out(STAR); for (y = 2; y < horizon - 1; y += 2) { out(5); out((y*13 + 4) & 31); out(horizon - 2 - y); }
    // The lights of a town that turns with the road. The view lets it, and the road, begin left of the picture.
    out(13); out(16); out(0);
    for (x = turned; x < 56; x += 16) { out(12); out(1); out(x); out(horizon - 2); out(0); }
    out(2); out(GRASS); out(6); out(16); out(horizon); out(40); out(30 - horizon);
    out(13); out(236); out(0);
    for (r = 1; r + horizon < 31; r++) {
        // In 32nds of a pixel, and 236 pixels too high
        middle = (64*128 + bend[r]*curve - px*r) >> 5;
        half = r - (r >> 3) + 1;
        n = r >> 4; y = r + horizon - 1;
        id = (pos + far[r]) >> 2;
        kerb = WHITE; road = TAR;
        if (id & 2) { out(2); out(FIELD); out(6); out(236); out(y); out(40); out(1); kerb = RED; road = DUSK; }
        k = goal - id < 3; if (k) { road = CHALK; if (id & 1) road = TAR; }
        out(2); out(kerb); out(6); out(middle - half); out(y); out(half + half + 1); out(1);
        out(2); out(road); out(6); out(middle - half + n + 1); out(y); out(half + half - n - n - 1); out(1);
        if (!k && !(id & 2)) { out(2); out(LAMP); out(6); out(middle - n); out(y); out(n + 1); out(1); }
    }
    // The cars ahead, the nearer one last
    k = where[0] <= where[1]; body = VIOLET; car();
    k = 1 - k; body = BLUE; car();
    out(13); out(0); out(0);
    out(12); out(2); out(16 + lean); out(23); out(0);
}

void start() {
    pos = 0; px = 0; speed = 0; curve = 0; hill = 2; want = 0; slope = 2; tick = 0; turned = 0;
    score = 0; time = 28; level = 1; goal = 200; event = 0; over = 0; lean = 0;
    tell = 1; pace();
    where[0] = 60; lane[0] = 2; where[1] = 130; lane[1] = 0 - 2;
}

void drive() {
    if (event) { event = 0; tell = 1; }
    lean = 0; tick++;
    if (!(tick & 7)) tell = 1;                  // the speed changes all the time
    if (key & 8) { if (speed > 2) speed -= 3; else speed = 0; }
    else if (speed < 40 || key & 4 && speed < 56) speed++;
    else if (speed > 40) speed--;
    if (speed) {
        n = 5; if (speed < 12) n = 2;
        if (key & 1) { px -= n; lean--; }
        if (key & 2) { px += n; lean++; }
    }
    // A bend pushes the car to the outside. curve is signed.
    if (speed > 15) px -= curve;
    if (speed > 40 && tick & 1) px -= curve;
    // Off the road it is slow going. px is signed, and the kerbs are at 32.
    if (px + 30 > 60) { if (speed > 16) speed -= 4; if (px + 60 > 120) { if (px & 0x8000) px = 0 - 60; else px = 60; } }

    k = pos;
    pos += speed >> 3;
    if ((k ^ pos) & 0xff80) {
        // Now and then the road takes another turn
        random(); want = (q & 7) - 3; if (want == 4) want = 3;
        slope = (q >> 4) & 3; if (q & 64) slope = 2;
        score++; tell = 1;
    }
    if (!(tick & 3)) {
        if (curve != want) { if (curve - want & 0x8000) curve++; else curve--; }
        if (hill < slope) hill++; else if (hill > slope) hill--;
    }
    if (curve && !(tick & 3)) { if (curve & 0x8000) turned++; else turned--; turned = turned & 15; }

    for (k = 0; k < 2; k++) {
        d = where[k] + 3 - (speed >> 3);
        if (d < 12 || d & 0x8000) {
            // Level with me. Did we touch?
            n = px - lane[k]*12 + 16;
            if (n < 33 && !(d & 0x8000)) { if (speed > 24) { event = 2; speed = 8; d = 20; tell = 1; } }
            else {
                random(); d = 90 + (q & 63); lane[k] = (q >> 6) % 3*2 - 2;
                if (speed > 24) { score++; tell = 1; }
            }
        }
        if (d < 0x7000 && d > 200) d = 200;
        where[k] = d;
    }
    if (pos >> 2 >= goal && pos >> 2 < goal + 64) {
        goal = goal + 240 & 0x3fff; level++; event = 1; score += 10; tell = 1;
        time += 15; if (level > 4) time -= 2; if (level > 8) time -= 2;
        if (time > 40) time = 40;
    }
    if (!(tick & 15)) { time--; if (!time) { over = 1; pace(); } }
    if (score > best) best = score;
}

void main() {
    out(1); out(40); out(30);
    mix(SKY); mix(CITY); mix(LAMP); mix(STAR); mix(WHITE); mix(GRASS); mix(FIELD); mix(TAR); mix(DUSK); mix(CHALK); mix(RED);
    mix(TYRE); mix(PAINT); mix(GLASS); mix(TAIL); mix(TRIM); mix(BLUE); mix(VIOLET); mix(WINDOW);
    out(3); out(BLACK); out(0); out(0); out(0);
    // The town: 16 columns that go round, and lights in some of the windows of the lower line
    out(10); out(1); out(16); out(2);
    out(2); out(SKY); out(6); out(0); out(0); out(16); out(1);
    out(2); out(LAMP); out(6); out(0); out(1); out(16); out(1);
    out(2); out(CITY);
    n = 0x6cb7; m = n ^ 0x2410;
    for (x = 0; x < 16; x++) {
        if (n & 0x8000) { out(5); out(x); out(0); } if (m & 0x8000) { out(5); out(x); out(1); }
        n = n << 1; m = m << 1;
    }
    out(11);
    // My car
    out(10); out(2); out(9); out(5);
    out(2); out(PAINT); out(6); out(2); out(0); out(5); out(1); out(6); out(0); out(1); out(9); out(2);
    out(2); out(GLASS); out(6); out(2); out(1); out(5); out(1);
    out(2); out(TAIL); out(6); out(0); out(3); out(9); out(1);
    out(2); out(TRIM); out(6); out(2); out(3); out(5); out(1);
    out(2); out(BLACK); out(6); out(0); out(4); out(9); out(1);
    out(2); out(TYRE); out(6); out(2); out(4); out(5); out(1);
    out(11);
    seed = 5;
    start();
    while (1) {
        draw();
        if (tell) status();
        out(0);
        key = in();
        if (key == EOF) return;
        if (key == 32) start();
        else if (!over) drive();
    }
}
