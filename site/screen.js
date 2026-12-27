// A reader for docs/screen.md: a tape goes in, a picture and a page of text come out.
const Screen = (() => {
const MOST = 1024, HALF = 512, WORK = 4 * MOST * MOST, LIST = MOST * MOST, DEEP = 6, SHAPES = 4096, PARTS = 20000;
const rgb = (r, g, b) => (255 << 24 | Math.min(b, 255) << 16 | Math.min(g, 255) << 8 | Math.min(r, 255)) >>> 0;
const COLOURS = [0x0f1115, 0xf8f9fb, 0x8a91a0, 0xe5484d, 0xf5883e, 0xf7ce46, 0x46a758, 0x3dc6d9, 0x3e7bfa, 0x8e5cf7, 0xec5fa4, 0x8d5f3c]
  .map(c => rgb(c >> 16, c >> 8 & 255, c & 255));
const LETTERS = `00000 22202 55000 57575 76372 51245 25257 22000 12221 42224 05250 02720 00024 00700 00002 11244
75557 26227 71747 71317 55711 74717 74757 71222 75757 75717 02020 02024 12421 07070 42124 71202
75747 25755 65656 34443 65556 74647 74644 34553 55755 72227 11152 55655 44447 57755 65555 25552
65644 25563 65655 34216 72222 55557 55552 55775 55255 55222 71247 64446 44211 31113 25000 00007`.split(/\s/);
const FIXED = [0, 2, 1, 4, 0, 2, 4, 4, 3, 3, 3, 0, 4, 2];   // how many numbers follow commands 0 to 13
const PEN = { ">": [1, 0], "<": [-1, 0], "^": [0, -1], v: [0, 1] };
const stretch = (v, top) => Math.floor((v * 510 + top) / (2 * top));
const from565 = c => rgb(stretch(c >>> 11 & 31, 31), stretch(c >>> 5 & 63, 63), stretch(c & 31, 31));
// Square i of n between a and b, a half rounded up. BigInt where the product is past what a number holds exactly.
const half = (a, b, i, n) => {
  if (!n) return a;
  const over = 2 * (b - a) * i + n;
  if (Number.isSafeInteger(over)) return a + Math.floor(over / (2 * n));
  const top = 2n * BigInt(b - a) * BigInt(i) + BigInt(n), low = 2n * BigInt(n);
  return a + Number(top / low) - (top < 0n && top % low ? 1 : 0);
};

class Screen {
  n = 0; bits = false; command = null; left = 0; numbers = [];
  x = 0; y = 0; home = null; view = [0, 0]; ink = 2; colours = new Map(COLOURS.map((c, i) => [i + 1, c]));
  shapes = new Map(); shape = null;
  pace = 0; pointer = false;                             // whether it wants to hear of a mouse
  shows = 0;                                             // how often the program said show
  words = ""; shown = null;
  first = null; strange = false;                         // the first command, and whether there was one nobody knows
  plain = false; moved = false;                          // whether it is all letters, and whether the pen came first
  onshow = null;                                         // told of every picture
  onown = null;                                          // told of every command from 1000 on, and its numbers
  constructor() { this.empty(0, 0); }

  // More of the tape. It can be cut anywhere.
  add(raw) {
    for (const c of raw) {
      if (c === "0" || c === "1") { this.n = Math.min(2 * this.n + (c === "1"), 1e9); this.bits = true; continue; }
      if (c === ";") { if (this.bits) this.number(this.n); }
      else if (this.plain) {}
      else if (c === "*") { this.moved = true; this.draw({ command: 5, numbers: [this.x, this.y] }); }
      else if (Object.hasOwn(PEN, c)) { this.moved = true; this.x += PEN[c][0]; this.y += PEN[c][1]; }
      this.n = 0; this.bits = false;
    }
    return this;
  }
  get picture() { return this.shown ? this.shown.picture : this.take(); }     // { w, h, pixels }, or null
  get text() { return this.shown ? this.shown.text : this.words; }
  // Whether the tape looks like it was written for a screen, and is not only numbers
  get meant() { return !this.plain && this.shows > 0 && !this.strange && [1, 15, 16].includes(this.first); }

  number(n) {
    if (this.first === null) this.plain = n > 31 && n < 127 && !this.moved;
    if (this.plain) { this.first ??= n; this.write(n); return; }
    if (this.command === null) {
      this.first ??= n; this.strange ||= n > 17 && n < 1000;
      this.command = n; this.left = n < 14 ? FIXED[n] : -1; this.numbers = [];
    }
    else if (this.left < 0) this.left = n;                                    // the count
    else {
      if ((this.command <= 17 || this.command > 999 && this.onown) && this.numbers.length < LIST + 5) this.numbers.push(n);   // what is not known is not kept
      this.left--;
    }
    if (!this.left) { const command = this.command; this.command = null; this.obey(command, this.numbers); }
  }

  obey(command, numbers) {
    const [a, b, c, d] = numbers;
    switch (command) {
      case 0: this.shows++; this.shown = { picture: this.take(), text: this.words, pace: this.pace }; this.onshow?.(this.shown); break;
      case 1: if (a && b) this.empty(Math.min(a, MOST), Math.min(b, MOST)); break;
      case 2: if (this.shape) this.shape.ink = a; else this.ink = a; break;
      case 3: if (a && a < 65536) this.colours.set(a, rgb(b, c, d)); break;
      case 4: this.empty(this.sized ? this.w : 0, this.h); break;
      case 10:
        if (this.shapes.size >= SHAPES && !this.shapes.has(a)) break;
        this.home ??= [this.x, this.y]; this.x = this.y = 0;
        this.shapes.set(a, this.shape = { w: b, h: c, parts: [], ink: 0 });
        break;
      case 11: if (this.shape) { [this.x, this.y] = this.home; this.home = this.shape = null; } break;
      case 13: this.view = [a, b]; break;
      case 14: if (numbers.length >= 5) this.draw({ command, numbers }); break;
      case 15: for (const n of numbers) this.write(n); break;
      case 16: if (numbers.length) this.pace = Math.min(a, 10000); break;
      case 17: if (numbers.length) this.pointer = a > 0; break;
      default: if (command < 14) this.draw({ command, numbers }); else this.onown?.(command, numbers);
    }
  }

  // A letter for the page of text
  write(n) {
    if (n === 12) this.words = "";
    else if (n === 8) this.words = this.words.replace(/[^\n]$/u, "");
    else if (n === 10 || n > 31 && n < 0xD800 || n > 0xDFFF && n < 0x110000) this.words += String.fromCodePoint(n);
  }

  // Into the shape that is being made, or on the picture
  draw(part) {
    if (this.shape) { if (this.shape.parts.length < PARTS) this.shape.parts.push({ ...part, ink: this.shape.ink }); return; }
    this.work = 0;
    this.put({ ...part, ink: this.ink }, { x: -this.view[0], y: -this.view[1], w: 0, h: 0, turn: 0, ink: this.ink }, 0);
  }
  // Every part counts as 8 and the squares it fills, and none is begun once that is WORK. So a part off the picture must cost next to nothing.
  put({ command, numbers, ink }, at, deep) {
    if (this.work >= WORK) return;
    this.work += 8;
    const [a, b, c, d] = numbers;
    ink ||= at.ink;
    const across = (x, w) => at.x + (at.turn & 1 ? at.w - x - w : x), down = (y, h) => at.y + (at.turn & 2 ? at.h - y - h : y);
    const colour = this.colours.get(ink) ?? 0;
    const box = (x, y, w, h, paint = colour) => this.fill(across(x, w), down(y, h), w, h, paint);
    const letter = (x, y, code) => {
      if (!this.near(across(x, 3), down(y, 5), 3, 5)) return;
      const rows = LETTERS[(code > 96 && code < 123 ? code - 32 : code) - 32];
      if (rows) for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (rows[j] & 4 >> i) box(x + i, y + j, 1, 1);
    };
    if (command === 5) box(a, b, 1, 1);
    else if (command === 6) box(a, b, c, d);
    else if (command === 7) this.line(a, b, c, d, at, box);
    else if (command === 8) [...String(c)].forEach((digit, i) => letter(a + 4 * i, b, digit.charCodeAt(0)));
    else if (command === 9) letter(a, b, c);
    else if (command === 14) {
      // Only the colours there are, and of them only the squares on the picture
      let [x, xs] = this.seen(across(a, c), c, true), [y, ys] = this.seen(down(b, d), d, false);
      if (at.turn & 1) [x, xs] = [c - xs, c - x];
      if (at.turn & 2) [y, ys] = [d - ys, d - y];
      const columns = numbers[4] === 1, [run, from, to, line, lines] = columns ? [d, y, ys, x, xs] : [c, x, xs, y, ys];
      for (let j = line, there; j < lines && (there = numbers.length - 5 - j * run) > 0; j++) {
        for (let i = from; i < Math.min(to, there); i++) {
          const colour = from565(numbers[5 + j * run + i]);
          if (columns) box(a + j, b + i, 1, 1, colour); else box(a + i, b + j, 1, 1, colour);
        }
      }
    } else if (command === 12 && this.shapes.has(a) && deep < DEEP) {
      const shape = this.shapes.get(a);
      const inner = { x: across(b, shape.w), y: down(c, shape.h), w: shape.w, h: shape.h, turn: d & 3 ^ at.turn, ink };
      for (const part of shape.parts) this.put(part, inner, deep + 1);
    }
  }
  // Only the squares that can be on the picture: a line may be a billion long
  line(a, b, c, d, at, box) {
    const n = Math.max(Math.abs(c - a), Math.abs(d - b)), wide = Math.abs(c - a) === n, [p, q] = wide ? [a, c] : [b, d];
    const low = this.sized ? 0 : -HALF, high = this.sized ? (wide ? this.w : this.h) - 1 : HALF - 1;
    const start = wide ? at.x : at.y, size = wide ? at.w : at.h, turned = at.turn & (wide ? 1 : 2);
    const [least, most] = turned ? [start + size - 1 - high, start + size - 1 - low] : [low - start, high - start];
    let first = Math.max(0, q >= p ? least - p : p - most), last = Math.min(n, q >= p ? most - p : p - least);
    // The other way it only ever goes up or only down: find where it comes on to the picture and where it leaves
    const [e, f] = wide ? [b, d] : [a, c], begin = wide ? at.y : at.x, room = wide ? at.h : at.w, flip = at.turn & (wide ? 2 : 1);
    const place = i => { const v = half(e, f, i, n); return flip ? begin + room - 1 - v : begin + v; };
    const up = place(n) >= place(0), bottom = this.sized ? 0 : -HALF, top = this.sized ? (wide ? this.h : this.w) - 1 : HALF - 1;
    const search = holds => { let l = first, r = last + 1; while (l < r) { const m = Math.floor((l + r) / 2); if (holds(place(m))) r = m; else l = m + 1; } return l; };
    if (first > last) return;
    const from = search(v => up ? v >= bottom : v <= top), to = search(v => up ? v > top : v < bottom) - 1;
    first = from; last = to;
    for (let i = first; i <= last; i++) box(half(a, c, i, n), half(b, d, i, n), 1, 1);
  }

  // --- the squares

  empty(w, h) {
    this.sized = w > 0; this.w = w || MOST; this.h = w ? h : MOST;
    this.squares = new Uint32Array(this.w * this.h);
    this.edge = [HALF, HALF, -HALF, -HALF];              // left, top, right, bottom of what is on one with no size
  }
  // The part of w squares from x that is on the picture, counted from x
  seen(x, w, wide) {
    const low = this.sized ? 0 : -HALF, high = this.sized ? (wide ? this.w : this.h) : HALF;
    return [Math.max(0, low - x), Math.min(w, high - x)];
  }
  near(x, y, w, h) { const [a, b] = this.seen(x, w, true), [c, d] = this.seen(y, h, false); return a < b && c < d; }
  fill(x, y, w, h, colour) {
    const off = this.sized ? 0 : HALF;
    const l = Math.max(x + off, 0), t = Math.max(y + off, 0), r = Math.min(x + w + off, this.w), b = Math.min(y + h + off, this.h);
    if (l >= r || t >= b) return;
    this.work += (r - l) * (b - t);
    for (let j = t; j < b; j++) this.squares.fill(colour, j * this.w + l, j * this.w + r);
    if (!this.sized && colour) {
      const e = this.edge;
      this.edge = [Math.min(e[0], l - off), Math.min(e[1], t - off), Math.max(e[2], r - off), Math.max(e[3], b - off)];
    }
  }
  take() {
    if (this.sized) return { w: this.w, h: this.h, pixels: new Uint8ClampedArray(this.squares.slice().buffer) };
    const [l, t, r, b] = this.edge;
    if (l >= r) return null;
    const w = r - l + 2, h = b - t + 2, out = new Uint32Array(w * h);
    for (let y = t; y < b; y++) out.set(this.squares.subarray((y + HALF) * this.w + l + HALF, (y + HALF) * this.w + r + HALF), (y - t + 1) * w + 1);
    return { w, h, pixels: new Uint8ClampedArray(out.buffer) };
  }
}

// The keyboard. Keys pressed quickly wait their turn, and the arrows and Space that are down are added up.
const KEYS = { ArrowLeft: 1, ArrowRight: 2, ArrowUp: 4, ArrowDown: 8, " ": 16, Enter: 32, Backspace: 127, Escape: 128, Tab: 129 };
const POINTER = 130;
class Keyboard {
  held = new Set(); queue = [];
  press(n) { if (n < 32) this.held.add(n); if (this.queue.length < 2) this.queue.push(n); }
  release(n) { this.held.delete(n); }
  clear() { this.held.clear(); this.queue = []; }
  next() {
    const first = this.queue.shift() ?? 0;
    return first > 31 ? first : [...this.held].reduce((a, b) => a | b, first);
  }
}
// What a key of the browser is, or undefined
const key = name => KEYS[name] ?? ([...name].length === 1 && name > " " ? name.toLowerCase().codePointAt(0) : undefined);
// The same for a letter of a text that is typed. A capital stays one
const typed = letter => letter === " " ? 16 : letter === "\n" ? 32 : letter.codePointAt(0);
// Puts a picture on a canvas
function paint(canvas, { w, h, pixels }) {
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  canvas.getContext("2d").putImageData(new ImageData(pixels, w, h), 0, 0);
}
return Object.assign(Screen, { Keyboard, key, typed, paint, POINTER });
})();
if (typeof module !== "undefined") module.exports = Screen;
