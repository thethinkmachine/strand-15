// A tiny operating system: it reads assembly programs as text, turns each into machine
// instructions, loads them, runs them, prints what they leave in ACC, and waits for the next.
// A blank line ends a program.
// It is typed on the keyboard of docs/screen.md, where Space is 16 and Enter 32.
//   strand15 run programs/os.c --text --typed --text-file programs/os-example.txt
//   LDA ADD SUB MUL CMP with #5, X or an address 0 to 15    STA address
//   JMP CAL BEQ BNE BLT BGE to a label: one letter and a colon    TAX TXA INX DEX SHL SHR RET
#width 16
const ROW = 32; const PAGE = 1024;       // three letters, packed in one word
const LDA = ('L' & 31) * PAGE + ('D' & 31) * ROW + ('A' & 31);
const ADD = ('A' & 31) * PAGE + ('D' & 31) * ROW + ('D' & 31);
const SUB = ('S' & 31) * PAGE + ('U' & 31) * ROW + ('B' & 31);
const MUL = ('M' & 31) * PAGE + ('U' & 31) * ROW + ('L' & 31);
const CMP = ('C' & 31) * PAGE + ('M' & 31) * ROW + ('P' & 31);
const STA = ('S' & 31) * PAGE + ('T' & 31) * ROW + ('A' & 31);
const JMP = ('J' & 31) * PAGE + ('M' & 31) * ROW + ('P' & 31);
const CAL = ('C' & 31) * PAGE + ('A' & 31) * ROW + ('L' & 31);
const BEQ = ('B' & 31) * PAGE + ('E' & 31) * ROW + ('Q' & 31);
const BNE = ('B' & 31) * PAGE + ('N' & 31) * ROW + ('E' & 31);
const BLT = ('B' & 31) * PAGE + ('L' & 31) * ROW + ('T' & 31);
const BGE = ('B' & 31) * PAGE + ('G' & 31) * ROW + ('E' & 31);
const TAX = ('T' & 31) * PAGE + ('A' & 31) * ROW + ('X' & 31);
const TXA = ('T' & 31) * PAGE + ('X' & 31) * ROW + ('A' & 31);
const INX = ('I' & 31) * PAGE + ('N' & 31) * ROW + ('X' & 31);
const DEX = ('D' & 31) * PAGE + ('E' & 31) * ROW + ('X' & 31);
const SHL = ('S' & 31) * PAGE + ('H' & 31) * ROW + ('L' & 31);
const SHR = ('S' & 31) * PAGE + ('H' & 31) * ROW + ('R' & 31);
const RET = ('R' & 31) * PAGE + ('E' & 31) * ROW + ('T' & 31);
word src[400]; word n; word p; word pass; word pc;
word label[32];
word mem[16];                        // programs get this memory, not the system's own

void number(word x) { if (x > 9) number(x / 10); out('0' + x % 10); }
word letters() {                     // three letters as one number
  word k = (src[p] & 31) * PAGE + (src[p + 1] & 31) * ROW + (src[p + 2] & 31);
  p += 3; while (src[p] == ' ') p++;
  return k;
}
word digits() { word v = 0; while (src[p] >= '0' && src[p] <= '9') { v = v * 10 + src[p] - '0'; p++; } return v; }
void operand() {
  if (src[p] == '#') { p++; emitw(digits()); }
  else if (src[p] == 'X' || src[p] == 'x') emitop('x');
  else { emit('@'); emitw(digits() + mem); }
}
void target() { emitw(label[src[p] & 31]); }
void translate() {
  word k = letters();
  if (!pass) return;
  if (k == LDA) { emitop('I'); operand(); }
  else if (k == ADD) { emitop('A'); operand(); }
  else if (k == SUB) { emitop('S'); operand(); }
  else if (k == MUL) { emitop('m'); operand(); }
  else if (k == CMP) { emitop('C'); operand(); }
  else if (k == STA) { emitop('T'); emitw(digits() + mem); }
  else if (k == JMP) { emitop('P'); target(); }
  else if (k == CAL) { emitop('K'); target(); }
  else if (k == BEQ) { emitop('B'); target(); }
  else if (k == BNE) { emitop('Q'); target(); }
  else if (k == BLT) { emitop('H'); target(); }
  else if (k == BGE) { emitop('G'); target(); }
  else if (k == TAX) { emitop('U'); emitop('0'); }
  else if (k == TXA) { emitop('V'); emitop('0'); }
  else if (k == INX) { emitop('i'); emitop('0'); }
  else if (k == DEX) { emitop('d'); emitop('0'); }
  else if (k == SHL) { emitop('<'); emitop('0'); }
  else if (k == SHR) { emitop('>'); emitop('0'); }
  else if (k == RET) { emitop('R'); emitop('0'); }
  else { say("what?\n"); halt(); }
}
void assemble() {
  pc = CODE; p = 0;
  while (p < n) {
    if (src[p] == '\n' || src[p] == ' ') p++;
    else if (src[p + 1] == ':') { label[src[p] & 31] = pc; p += 2; }
    else { translate(); pc++; while (p < n && src[p] != '\n') p++; }
  }
}
void main() {
  word c = 0, last;
  say("Type a program, then an empty line.\n");
  while (c != EOF) {
    n = 0; last = 0;
    while (1) {
      c = in();
      if (c == EOF) break;
      if (c == 32) c = '\n';
      if (c == 16) c = ' ';
      if (c == 127) { if (n) { n--; out(8); } continue; }
      out(c);
      if (c == '\n' && last == '\n') break;
      if (n < 400) src[n++] = c;
      last = c;
    }
    if (n) {
      pass = 0; assemble();          // first find the labels, then write the instructions
      pass = 1; assemble();
      say("= "); number(run()); say("\n");
    }
  }
}
