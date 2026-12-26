// Night Rally. Drive a winding, hilly road in the dark, past the traffic, and reach each checkpoint in time.
// Input: 1 left, 2 right, 4 faster, 8 brake, added together. 0 drives on, 32 starts again.
// Each frame is 40 x 30 RGB565 pixels, row by row.
// After them: score, best, time, level, event, over, speed. Events: 1 a checkpoint, 2 a crash.
#width 16
const SKY = 0x10a8; const CITY = 0x0843;
// The ones used most come first, because the RAM head has to walk between them.
word n, c, x, end, from, part, middle, half, road, grass, kerb, line, r, id;
word to, body, lamp, fromB, toB, bodyB, lampB, mine;
word carTop, carEnd, carFrom, carTo, vanTop, vanEnd, vanFrom, vanTo;
word horizon, y, hill, curve, px, pos, speed, lean, skyline;
word score, best, time, level, event, over, key, seed, q, tick, goal, want, slope, k, d;
word where[2], lane[2];       // the two cars ahead: how far, and in which lane
word far[] = {0, 80, 57, 44, 36, 31, 27, 24, 21, 19, 17, 16, 15, 14, 13, 12, 11, 11, 10, 10, 9, 9, 9, 8};    // how far away each line of road is
word bend[] = {0, 81, 74, 67, 60, 54, 48, 43, 38, 33, 28, 24, 20, 17, 14, 11, 8, 6, 4, 3, 2, 1, 0, 0};    // how far a curve moves it
word size[] = {23, 23, 23, 23, 23, 18, 15, 13, 11, 10, 8, 8, 7, 6, 6, 5, 5, 4, 4, 4, 4, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1};    // the line of road for a car, by half its distance

void random() { seed = seed*25173 + 13849; q = seed >> 7; }

// A car comes in this run. Draw its line, and go on with the next car.
void car() {
    for (n = from - x; n; n--) out(c);
    if (mine < 5) {
        if (mine == 2) { for (n = 9; n; n--) out(0xfdc3); }
        else if (mine == 1) { out(0xfdc3); out(0xfdc3); out(0x2a0d); out(0x2a0d); out(0x2a0d); out(0x2a0d); out(0x2a0d); out(0xfdc3); out(0xfdc3); }
        else if (mine == 3) { out(0xf8a3); out(0xf8a3); out(0xc3a1); out(0xc3a1); out(0xc3a1); out(0xc3a1); out(0xc3a1); out(0xf8a3); out(0xf8a3); }
        else if (mine) { out(0); out(0); out(0x2104); out(0x2104); out(0x2104); out(0x2104); out(0x2104); out(0); out(0); }
        else { out(0xfdc3); out(0xfdc3); out(0xfdc3); out(0xfdc3); out(0xfdc3); }
    } else {
        n = to - from;
        if (lamp) {
            if (n > 5) { out(lamp); out(lamp); for (n -= 4; n; n--) out(body); out(lamp); out(lamp); }
            else for (; n; n--) out(lamp);
        } else for (; n; n--) out(body);
    }
    x = to; if (end < x) end = x;
    from = fromB; to = toB; body = bodyB; lamp = lampB; fromB = 99;
}

void draw() {
    horizon = 8 + hill;                       // the horizon
    // Where are the cars? The nearer one is drawn over the other.
    carEnd = 0; vanEnd = 0;
    k = where[0] > where[1];
    for (n = 2; n; n--) {
        d = where[k];
        if (d < 80) {
            r = size[d >> 1];
            x = ((64*128 + bend[r]*curve - px*r + (lane[k]*r*3 << 2)) >> 5) - 236;
            half = (r >> 2) + 1;
            if (n == 2) { carEnd = r + 1; carTop = r + 1 - half; if (r < half) carTop = 1; carFrom = x - half; carTo = x + half; }
            else { vanEnd = r + 1; vanTop = r + 1 - half; if (r < half) vanTop = 1; vanFrom = x - half; vanTo = x + half; }
        }
        k = 1 - k;
    }
    if (carFrom & 0x8000) carFrom = 0; if (carTo & 0x8000) carEnd = 0; if (carTo > 40) carTo = 40; if (carFrom > 39) carEnd = 0;
    if (vanFrom & 0x8000) vanFrom = 0; if (vanTo & 0x8000) vanEnd = 0; if (vanTo > 40) vanTo = 40; if (vanFrom > 39) vanEnd = 0;

    // Stars, then the lights of a town that turns with the road
    for (y = horizon - 2; y; y--) {
        x = (y*13 + 4) & 31;
        for (n = x; n > 3; n -= 4) { out(SKY); out(SKY); out(SKY); out(SKY); }
        for (; n; n--) out(SKY);
        if (y & 1) out(0xffff); else out(0x6b6f);
        for (n = 39 - x; n > 3; n -= 4) { out(SKY); out(SKY); out(SKY); out(SKY); }
        for (; n; n--) out(SKY);
    }
    c = skyline;
    for (n = 40; n; n--) { if (c & 0x8000) { out(CITY); c = (c << 1) + 1; } else { out(SKY); c = c << 1; } }
    c = skyline ^ 0x2410;
    for (n = 40; n; n--) { if (c & 0x8000) { out(CITY); c = (c << 1) + 1; } else { out(0xfe87); c = c << 1; } }

    for (r = 1; r + horizon < 31; r++) {
        // 236 columns too high, and in 32nds, to stay above 0
        middle = ((64*128 + bend[r]*curve - px*r) >> 5) - 236;
        half = r - (r >> 3) + 1;
        id = (pos + far[r]) >> 2;
        if (id & 2) { grass = 0x1243; kerb = 0xc0a5; road = 0x2945; line = 0x2945; }
        else { grass = 0x0a02; kerb = 0xffff; road = 0x3186; line = 0xfe87; }
        if (goal - id < 3) { road = 0xef5d; if (id & 1) road = 0x3186; line = road; }
        // Which cars are on this line? from, to: the one furthest left. fromB, toB: another one.
        from = 99; fromB = 99;
        mine = r + horizon - 24;
        if (mine < 5) {
            from = 16 + lean; to = from + 9;
            if (!mine) { from += 2; to -= 2; }
        } else {
            if (r < carEnd) if (r >= carTop) {
                from = carFrom; to = carTo; body = 0x2d15; lamp = 0;
                if (r == carTop) body = 0x18e8; else if (r + 1 == carEnd) lamp = 0xf8a3;
            }
            if (r < vanEnd) if (r >= vanTop) {
                fromB = vanFrom; toB = vanTo; bodyB = 0x7a7a; lampB = 0;
                if (r == vanTop) bodyB = 0x18e8; else if (r + 1 == vanEnd) lampB = 0xf8a3;
                if (from == 99) { from = fromB; to = toB; body = bodyB; lamp = lampB; fromB = 99; }
                else if (fromB < from) {
                    k = from; from = fromB; fromB = k; k = to; to = toB; toB = k;
                    k = body; body = bodyB; bodyB = k; k = lamp; lamp = lampB; lampB = k;
                    if (to > fromB) to = fromB;
                } else if (fromB < to) { fromB = to; if (toB <= to) fromB = 99; }
            }
        }
        x = 0; part = 0; c = grass; end = middle - half;
        while (x < 40) {
            if (end & 0x8000) end = 0;
            if (end > 40 || part == 6) end = 40;
            if (end > x) {
                while (end > from) car();
                n = end - x; x = end;
                for (; n > 3; n -= 4) { out(c); out(c); out(c); out(c); }
                for (; n; n--) out(c);
            }
            part++;
            if (part == 1) { c = kerb; end = middle - half + 1 + (r >> 4); }
            else if (part == 2) { c = road; end = middle - (r >> 4); }
            else if (part == 3) { c = line; end = middle + 1; }
            else if (part == 4) { c = road; end = middle + half - (r >> 4); }
            else if (part == 5) { c = kerb; end = middle + half + 1; }
            else c = grass;
        }
    }
    out(score); out(best); out(time); out(level); out(event); out(over); out(speed);
}

void start() {
    pos = 0; px = 0; speed = 0; curve = 0; hill = 2; want = 0; slope = 2; tick = 0; skyline = 0x6cb7;
    score = 0; time = 28; level = 1; goal = 200; event = 0; over = 0; lean = 0;
    where[0] = 60; lane[0] = 2; where[1] = 130; lane[1] = 0 - 2;
}

void drive() {
    event = 0; lean = 0; tick++;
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
        score++;
    }
    if (!(tick & 3)) {
        if (curve != want) { if (curve - want & 0x8000) curve++; else curve--; }
        if (hill < slope) hill++; else if (hill > slope) hill--;
    }
    if (curve && !(tick & 3)) { if (curve & 0x8000) skyline = (skyline >> 1) + ((skyline & 1) << 15); else skyline = (skyline << 1) + (skyline >> 15); }

    for (k = 0; k < 2; k++) {
        d = where[k] + 3 - (speed >> 3);
        if (d < 12 || d & 0x8000) {
            // Level with me. Did we touch?
            n = px - lane[k]*12 + 16;
            if (n < 33 && !(d & 0x8000)) { if (speed > 24) { event = 2; speed = 8; d = 20; } }
            else {
                random(); d = 90 + (q & 63); lane[k] = (q >> 6) % 3*2 - 2;
                if (speed > 24) score++;
            }
        }
        if (d < 0x7000 && d > 200) d = 200;
        where[k] = d;
    }
    if (pos >> 2 >= goal && pos >> 2 < goal + 64) {
        goal = goal + 240 & 0x3fff; level++; event = 1; score += 10;
        time += 15; if (level > 4) time -= 2; if (level > 8) time -= 2;
        if (time > 40) time = 40;
    }
    if (!(tick & 15)) { time--; if (!time) over = 1; }
    if (score > best) best = score;
}

void main() {
    seed = 5;
    start();
    while (1) {
        draw();
        key = in();
        if (key == EOF) return;
        if (key & 32) start();
        else if (!over) drive();
    }
}
