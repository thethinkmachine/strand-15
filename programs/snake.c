// Snake. Each input is a turn. 1 up, 2 right, 3 down, 4 left, 0 straight, 5 new game.
// Every fifth fruit starts a level: the pace rises, a rock lands and a bonus appears for a while.
// Each frame is 16 x 12 RGB565 pixels, then score, best, level, outcome, heading, bonus time, pace in ms.
#width 16
// The board holds colours. Anything from TAKEN up is in the way or edible.
// The low three bits of a snake cell say which way the snake went from there.
const TAKEN = 0x3000;
const SKIN = 0xfdc0;
const STRIPE = 0xe4c0;
const HEAD = 0xfff8;
const FRUIT = 0xfb55;
const BONUS = 0x5ff5;
const ROCK = 0x8c51;
const CRASH = 0xf940;
word i, p, at, c, head, tail, length, score, best, level, result, direction, key, next, seed, time, bonus, eaten, colour;
word delta[] = {0, -16, 1, 16, -1};
word board[192];

// The floor is a faint chequerboard.
word ground(word n) { return ((n >> 4) ^ n) & 1 ? 0x2107 : 0x2948; }

void random() { seed = seed*25173 + 13849; at = seed >> 8; }

// Put something on a random free cell. If there is none, the board is full.
void place(word what) {
    random();
    if (at >= 192) at -= 192;
    for (i = 0; i < 192; i++) {
        if (board[at] < TAKEN) { board[at] = what; return; }
        at++;
        if (at == 192) at = 0;
    }
    result = 2;
}

void start() {
    for (i = 0; i < 192; i++) board[i] = ground(i);
    for (i = 82; i < 85; i++) board[i] = SKIN + 2;
    board[85] = HEAD; board[90] = FRUIT;
    head = 85; tail = 82; direction = 2; length = 4;
    score = 0; level = 1; result = 0; time = 0; eaten = 0;
}

void draw() {
    p = board;
    for (i = 48; i; i--) { out(p[0]); out(p[1]); out(p[2]); out(p[3]); p += 4; }
    if (score > best) best = score;
    out(score); out(best); out(level); out(result); out(direction); out(time);
    out(level < 10 ? 300 - 20*level : 100);
}

void levelup() {
    eaten = 0; level++;
    // Rocks keep to even rows and columns away from the edges, so every free cell has two ways out.
    random();
    next = (at & 14) + (((at >> 4) & 3) + 1)*32;
    if (level < 12 && (next & 15) && board[next] < TAKEN && ((next ^ head) & 15) && ((next ^ head) & 240)) board[next] = ROCK;
    if (!time) { place(BONUS); if (!result) { bonus = at; time = 30; } }
}

void turn() {
    if (key && key + 2 != direction && direction + 2 != key) direction = key;
    seed += key;
    next = head + delta[direction];
    if (next >= 192 || (direction == 2 && (head&15) == 15) || (direction == 4 && (head&15) == 0)) {
        result = 1; board[head] = CRASH; return;
    }
    c = board[next];
    if (c >= TAKEN && c != FRUIT && c != BONUS && next != tail) {
        result = 1; board[head] = CRASH; return;
    }
    colour = colour ? 0 : SKIN - STRIPE;
    board[head] = STRIPE + colour + direction;
    if (c == FRUIT) length++;
    else {
        i = tail;
        tail += delta[board[i] & 7];
        board[i] = ground(i);
    }
    board[next] = HEAD; head = next;
    if (time) {
        time--;
        if (c == BONUS) { score += 3; time = 0; }
        else if (!time) board[bonus] = ground(bonus);
    }
    if (c == FRUIT) {
        score++; eaten++;
        place(FRUIT);
        if (eaten == 5 && !result) levelup();
    }
}

void main() {
    start();
    while (1) {
        draw();
        key = in();
        if (key == EOF) return;
        if (key == 5) start();
        else if (!result && key < 5) turn();
    }
}
