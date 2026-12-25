// Any one-tape Turing machine with symbols 0 and 1, on a tape that never runs out.
// Input: number of states, then for each state and each symbol 0, 1: write, move (0 left, 1 right), next
// (0 halts). Only the two totals printed at the end are limited to 16 bits.
// The tape goes on both ways: even cells hold the right half, odd cells the left half.
//   strand15 run programs/universal.c --text --input "4  1 1 2 1 0 2  1 0 1 0 0 3  1 1 0 1 0 4  1 1 4 0 1 1"
// is the 4-state busy beaver: 107 steps, 13 ones.
#width 16
word rule[60];
word left;                           // 1 while the head is on the left half
word far;                            // cells touched, for counting at the end
void number(word x) { if (x > 9) number(x / 10); out('0' + x % 10); }
void main() {
  word n = in() * 6, i, state = 1, at = 0, steps = 0, ones = 0, r;
  for (i = 0; i < n; i++) rule[i] = in();
  while (state) {
    r = rule + (state - 1) * 6;
    if (tape_get()) r += 3;
    tape_put(*r);
    if (r[1] != left) {              // away from the middle
      tape_right(); tape_right(); at += 2;
      if (at > far) far = at;
    } else if (left) {               // back towards it: the tape itself says when we are there
      tape_left();
      if (tape_left()) { left = 0; at = 0; } else at -= 2;
    } else if (tape_left()) { tape_right(); left = 1; at = 1; }
    else { tape_left(); at -= 2; }
    state = r[2]; steps++;
  }
  while (!tape_left()) ;
  for (i = 0; i <= far + 1; i++) { ones += tape_get(); tape_right(); }
  say("steps "); number(steps); say(" ones "); number(ones); say("\n");
}
