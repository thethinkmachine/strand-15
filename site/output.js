// What a program wrote, shown as numbers, text, tiles or a picture. docs/language.md has the picture format.
const Output = (() => {
const TEXT = n => n === 8 || n === 10 || n === 12 || n > 31 && n < 127;
// from empty to full, as programs shade with letters
const SHADES = " .:-=+*o0O#%@";
const PALETTE = ["#131826", "#f7b618", "#ff9db8", "#4888f9", "#43c78b", "#ff633e", "#fff3d2", "#a678f0",
  "#887897", "#c4122f", "#66d6e8", "#d9cbe6", "#ffdf76", "#1f8f63", "#8c5a3c", "#ffffff"];
const TILES = { "#": 8, "~": 3, ".": 1, "@": 1, "*": 1, "$": 12, "!": 2, "+": 4, "=": 11, "%": 14, "o": 4, "O": 5, "-": 11, "|": 11, ">": 15 };

class Output {
  words = [];                                           // everything from OUT
  text = "";                                            // the same as letters, with what PRINT wrote
  numbers = "";                                         // the same as numbers
  plain = true;                                         // could every word be a letter?
  rest = "";
  top = 0;                                              // the largest word
  screen = new Screen();                                // the same as commands for a screen, docs/screen.md
  shots = [];                                           // its pictures, or the last of them if there are many
  constructor() {
    let size = 0;
    this.screen.onshow = shot => {
      this.shots.push(shot);
      size += shot.picture?.pixels.length ?? 0;
      while (size > 6e7 && this.shots.length > 1) size -= this.shots.shift().picture?.pixels.length ?? 0;
    };
  }

  // raw: more of the output tape. A word may still be half written, unless this is the end.
  add(raw, end) {
    raw = this.rest + raw;
    const whole = end ? raw.length : raw.lastIndexOf(";") + 1;
    this.rest = raw.slice(whole);
    this.screen.add(raw.slice(0, whole));
    const text = [], numbers = [];
    for (const [symbol, bits] of raw.slice(0, whole).matchAll(/([01]+);|[^]/g)) {
      if (bits === undefined) {
        text.push(symbol === "/" ? "\n" : symbol);
        numbers.push(symbol === "/" ? "\n" : symbol);
        continue;
      }
      const n = parseInt(bits, 2);
      this.words.push(n);
      if (n > this.top) this.top = n;
      if (!TEXT(n)) this.plain = false;
      text.push(String.fromCodePoint(Math.min(n, 0x10FFFF)));
      numbers.push((bits.length > 53 ? BigInt("0b" + bits) : n) + " ");
    }
    this.text += text.join("");
    if (this.text.includes("\b")) this.text = rubbed(this.text);
    this.numbers += numbers.join("");
  }

  // size: [width, height, words after each picture], if the program says so
  guess(size) {
    if (size) return "picture";
    if (this.screen.meant) return "screen";
    if (!this.words.length) return "text";
    if (!this.plain || !/[ \n\f]/.test(this.text)) return "numbers";
    return grid(this.frame("text", null, this.frames("text") - 1)) ? "tiles" : "text";
  }

  pages() {                                             // a form feed begins a new page
    if (this.paged !== this.text) { this.paged = this.text; this.split = this.text.replace(/^\f/, "").split("\f"); }
    return this.split;
  }
  frames(kind, size) {
    if (kind === "screen") return Math.max(1, this.shots.length);
    if (kind === "picture") return Math.max(1, Math.ceil(this.words.length / (size[0] * size[1] + size[2])));
    return kind === "numbers" ? 1 : this.pages().length;
  }
  frame(kind, size, i) {
    if (kind === "screen") return this.shots[i] ?? this.screen;
    if (kind === "numbers") return this.numbers;
    if (kind !== "picture") return this.pages()[i] ?? "";
    const count = size[0] * size[1], stride = count + size[2];
    return this.words.slice(i * stride, (i + 1) * stride);
  }
}

// 8 rubs out the letter before it
function rubbed(text) {
  const out = [];
  for (const c of text) if (c !== "\b") out.push(c); else if (out.length && out.at(-1) !== "\n") out.pop();
  return out.join("");
}

// The rows of a page that is a board, a map or a shaded picture, and the lines after them. Or null, if it is only text.
function grid(page) {
  const lines = page.split("\n"), width = lines[0].length;
  let height = 0;
  while (height < lines.length && lines[height].length === width) height++;
  if (width < 6 || height < 4) return null;
  const rows = lines.slice(0, height), all = rows.join("");
  const words = (all.match(/[a-z]{3}/gi) ?? []).length;
  return words * 20 > all.length ? null : { rows, width, height, after: lines.slice(height).filter(Boolean) };
}

// A word as a colour. Programs that only use small numbers get a palette, or shades of grey.
function colour(n, top) {
  if (top < 16) return PALETTE[n];
  if (top < 256) return `rgb(${n},${n},${n})`;
  return `rgb(${Math.round((n >> 11 & 31) * 255 / 31)},${Math.round((n >> 5 & 63) * 255 / 63)},${Math.round((n & 31) * 255 / 31)})`;
}

// These draw one frame on a canvas, and return what there is to say under it.
function picture(canvas, words, [w, h], top) {
  canvas.width = w; canvas.height = h;
  const pen = canvas.getContext("2d");
  pen.fillStyle = PALETTE[0];
  pen.fillRect(0, 0, w, h);
  const count = Math.min(w * h, words.length);
  for (let i = 0; i < count;) {                         // runs of one colour together
    const row = i - i % w, from = i, n = words[i];
    while (i < count && i < row + w && words[i] === n) i++;
    pen.fillStyle = colour(n, top);
    pen.fillRect(from % w, row / w, i - from, 1);
  }
  return words.slice(w * h).join(" ");
}

function tiles(canvas, page) {
  const { rows, width, height, after } = grid(page), used = new Set(rows.join(""));
  const shaded = used.size > 5 && [...used].every(c => SHADES.includes(c));
  const unit = 24, tall = shaded ? 48 : 24;             // letters are about twice as high as they are wide
  canvas.width = width * unit; canvas.height = height * tall;
  const pen = canvas.getContext("2d");
  pen.fillStyle = PALETTE[0];
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.font = "bold 20px 'Martian Mono', monospace";
  pen.textAlign = "center"; pen.textBaseline = "middle";
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (shaded) {
      const k = SHADES.indexOf(c);
      pen.fillStyle = c === "@" ? "#160c26" : `hsl(${(225 + k * 22) % 360} 80% ${28 + k * 3}%)`;
      pen.fillRect(x * unit, y * tall, unit, tall);
      return;
    }
    if (c === " ") return;
    pen.fillStyle = PALETTE[TILES[c] ?? 1 + c.charCodeAt(0) % 7];
    if ("#~*%=".includes(c)) pen.fillRect(x * unit, y * tall, unit - 1, tall - 1);
    else if (c === ".") pen.fillRect(x * unit + 8, y * tall + 8, 8, 8);
    else pen.fillText(c, x * unit + unit / 2, y * tall + tall / 2 + 1);
  }));
  return after.join(" · ");
}

// "picture 32 x 24 + 2" in a comment: 32 by 24 pixels, and then 2 words that are not
function sizeIn(source) {
  const found = /^[ \t]*(?:\/\/|;)[ \t]*picture[ \t]+(\d+)[ \t]*[x×][ \t]*(\d+)(?:[ \t]*\+[ \t]*(\d+))?/mi.exec(source);
  const size = found && [+found[1], +found[2], +(found[3] ?? 0)];
  return size && size[0] && size[1] && size[0] <= 1024 && size[1] <= 1024 ? size : null;
}

return Object.assign(Output, { rubbed, grid, picture, tiles, sizeIn, colour });
})();
