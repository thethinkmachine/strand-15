// Snake. It draws on the screen and reads the keyboard of docs/screen.md: the arrows steer and Enter starts again.
// Every fifth fruit starts a level: the pace rises, a rock lands and a bonus appears for a while.
// The board is 16 x 12 squares of 16 pixels. A turn draws only the squares that changed.
#width 16
// What is on the board, which is also the number of its colour. 0 is the floor.
// A snake square adds the way the snake went from there: 1 left, 2 right, 4 up, 8 down.
const SKIN = 16;
const STRIPE = 32;
const HEAD = 48;
const FRUIT = 64;
const BONUS = 80;
const ROCK = 96;
const CRASH = 112;
const DARK = 13;
const LIGHT = 14;
const LINES = 15;
word i, at, c, head, tail, length, score, best, level, result, direction, key, next, seed, time, bonus, eaten, colour;
word delta[] = {0, -1, 1, 0, -16, 0, 0, 0, 16};
word board[192];

void mix(word which, word red, word green, word blue) { out(3); out(which); out(red); out(green); out(blue); }

// One square of the board
void square(word n, word paint) {
    out(2); out(paint);
    out(6); out((n & 15) << 4); out(n & 240); out(15); out(15);
}
void floor(word n) { board[n] = 0; square(n, ((n >> 4) ^ n) & 1 ? DARK : LIGHT); }
void put(word n, word what) { board[n] = what; square(n, what); }

// Letters go in pieces, each with its length in front
void digit(word n) { out(15); out(1); out('0' + n); }
void number(word n) {
    word tens;
    if (n > 99) { digit(1); n -= 100; }
    else if (n < 10) { digit(n); return; }
    for (tens = 0; n > 9; n -= 10) tens++;
    digit(tens); digit(n);
}
void status() {
    out(15); out(7); out(12); say("Score "); number(score);
    out(15); out(7); say("  Best "); number(best);
    out(15); out(8); say("  Level "); number(level);
    if (time) { out(15); out(8); say("  Bonus "); number(time); }
    if (result == 1) { out(15); out(36); say("\nGame over. Enter starts a new game."); }
    if (result == 2) { out(15); out(20); say("\nBoard full! You win."); }
}
// A pace of 0 waits for a key, so the game rests when it is over
void pace() { out(16); out(1); out(result ? 0 : level < 10 ? 300 - 20*level : 100); }

void random() { seed = seed*25173 + 13849; at = seed >> 8; }

// Put something on a random free square. If there is none, the board is full.
void place(word what) {
    random();
    if (at >= 192) at -= 192;
    for (i = 0; i < 192; i++) {
        if (!board[at]) { put(at, what); return; }
        at++;
        if (at == 192) at = 0;
    }
    result = 2;
}

void start() {
    for (i = 0; i < 6; i++) { out(12); out(1); out(0); out(i << 5); out(0); }
    for (i = 0; i < 192; i++) board[i] = 0;
    for (i = 82; i < 85; i++) put(i, SKIN);
    for (i = 82; i < 85; i++) board[i] = SKIN + 2;
    put(85, HEAD); put(90, FRUIT);
    head = 85; tail = 82; direction = 2; length = 4;
    score = 0; level = 1; result = 0; time = 0; eaten = 0;
    pace(); status();
}

void levelup() {
    eaten = 0; level++;
    // Rocks keep to even rows and columns away from the edges, so every free square has two ways out.
    random();
    next = (at & 14) + (((at >> 4) & 3) + 1)*32;
    if (level < 12 && (next & 15) && !board[next] && ((next ^ head) & 15) && ((next ^ head) & 240)) put(next, ROCK);
    if (!time) { place(BONUS); if (!result) { bonus = at; time = 30; } }
    pace();
}

void crash() { result = 1; square(head, CRASH); pace(); status(); }

void turn() {
    // Only the keys across the way it is going count, so it can't turn back on itself
    key = key & (direction & 3 ? 12 : 3);
    if (key && key != 12 && key != 3) direction = key;
    seed += key;
    next = head + delta[direction];
    if (next >= 192 || (direction == 2 && (head&15) == 15) || (direction == 1 && (head&15) == 0)) { crash(); return; }
    c = board[next];
    if (c && c != FRUIT && c != BONUS && next != tail) { crash(); return; }
    colour = colour ? 0 : SKIN;
    board[head] = SKIN + direction;
    square(head, SKIN + colour);
    if (c == FRUIT) length++;
    else {
        i = tail;
        tail += delta[board[i] & 15];
        floor(i);
    }
    put(next, HEAD); head = next;
    if (time) {
        time--;
        if (c == BONUS) { score += 3; time = 0; }
        else if (!time) floor(bonus);
        key = 100;
    }
    if (c == FRUIT) {
        score++; eaten++; key = 100;
        place(FRUIT);
        if (eaten == 5 && !result) levelup();
        if (result) pace();
    }
    if (score > best) best = score;
    if (key == 100) status();
}

void main() {
    out(1); out(256); out(192);
    mix(DARK, 33, 32, 58); mix(LIGHT, 41, 40, 66); mix(LINES, 16, 18, 32);
    mix(SKIN, 255, 186, 0); mix(STRIPE, 230, 153, 0); mix(HEAD, 255, 255, 197);
    mix(FRUIT, 255, 105, 173); mix(BONUS, 90, 255, 173); mix(ROCK, 140, 138, 140); mix(CRASH, 255, 36, 0);
    // Two rows of floor, kept as a shape
    out(10); out(1); out(256); out(32);
    out(2); out(LINES); out(6); out(0); out(0); out(256); out(32);
    for (i = 0; i < 32; i++) square(i, ((i >> 4) ^ i) & 1 ? DARK : LIGHT);
    out(11);
    start();
    while (1) {
        out(0);
        key = in();
        if (key == EOF) return;
        if (key & 32) start();
        else if (!result) turn();
    }
}
