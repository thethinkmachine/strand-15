// Snake. Each input advances a turn. 1 up, 2 right, 3 down, 4 left, 0 straight.
// Each frame is 16 x 12 RGB565 pixels followed by score, outcome and heading.
#width 16
word i, head, length, fruit, direction, key, next, result, seed;
word delta[] = {0, -16, 1, 16, -1};
word body[192];   // time remaining before the tail vacates this cell

void draw() {
    for (i = 0; i < 192; i++) {
        if (i == head) out(result == 1 ? 0xf940 : 0xffff);
        else if (i == fruit) out(0xfb55);
        else if (body[i]) out(0xfdc3);
        else out(0x2107);
    }
    out(length - 4); out(result); out(direction);
}

void main() {
    head = 85; length = 4; direction = 2; fruit = 90;
    for (i = 0; i < 4; i++) body[head-i] = 4-i;
    while (1) {
        draw();
        if (result) return;
        key = in();
        if (key == EOF) return;
        if (key && key <= 4 && key + 2 != direction && direction + 2 != key) direction = key;
        next = head + delta[direction];
        if (next >= 192 || (direction == 2 && (head&15) == 15) ||
            (direction == 4 && (head&15) == 0) || body[next] > 1) {
            result = 1;
            continue;
        }
        head = next;
        if (head == fruit) {
            length++;
            if (length == 192) result = 2;
            else {
                seed = (seed * 109 + 59) & 255;
                fruit = seed;
                if (fruit >= 192) fruit -= 192;
                while (body[fruit] || fruit == head) {
                    fruit++;
                    if (fruit == 192) fruit = 0;
                }
            }
        } else {
            for (i = 0; i < 192; i++) if (body[i]) body[i]--;
        }
        body[head] = length;
    }
}
