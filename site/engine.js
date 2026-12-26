// The Turing machine and the assembler, in the browser. The rules come from data.js, which is
// generated from cpu/blocks; the assembler follows cpu/assembler.py.

const TAPE = Object.fromEntries(STRAND.tapes.map(([name], i) => [name, i]));
const BLANK = "_", LEFTEND = "(";

// ---- the machine ----

// Each tape has a random number for each symbol, and `a` and `b` are the xor of those under the heads.
// A move only changes the tapes it touches, so finding the next rule does not mean reading all 15.
const RULES = (() => {
  const tapes = STRAND.tapes.length, codes = { [BLANK]: 0 }, symbols = [BLANK];
  const code = s => codes[s] ?? (codes[s] = symbols.push(s) - 1);
  let seed = 15;
  const random = () => {                       // mulberry32
    let t = seed = seed + 0x6D2B79F5 | 0;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return t ^ t >>> 14;
  };
  const table = n => Int32Array.from({ length: n }, random);
  const symA = table(tapes * 128), symB = table(tapes * 128);
  const stateA = table(STRAND.states.length), stateB = table(STRAND.states.length);
  const size = 1 << 14, mask = size - 1;
  const keyA = new Int32Array(size), keyB = new Int32Array(size), slot = new Int32Array(size).fill(-1);
  const count = STRAND.rules.length;
  const to = new Int32Array(count), first = new Int32Array(count + 1), tape = [], write = [], move = [];
  STRAND.rules.forEach((line, r) => {
    const [from, next, read, written, moves] = line.split(" ");
    let a = stateA[from], b = stateB[from];
    first[r] = tape.length;
    to[r] = next;
    for (let t = 0; t < tapes; t++) {
      a ^= symA[t * 128 + code(read[t])];
      b ^= symB[t * 128 + code(read[t])];
      if (read[t] !== written[t] || moves[t] !== ".") {
        tape.push(t); write.push(code(written[t])); move.push({ L: -1, R: 1, ".": 0 }[moves[t]]);
      }
    }
    let i = a & mask;
    while (slot[i] >= 0) {
      if (keyA[i] === a && keyB[i] === b) throw Error("two rules share a key");
      i = i + 1 & mask;
    }
    keyA[i] = a; keyB[i] = b; slot[i] = r;
  });
  first[count] = tape.length;
  return { tapes, codes, symbols, symA, symB, stateA, stateB, mask, keyA, keyB, slot, to, first,
    tape: Int32Array.from(tape), write: Int32Array.from(write), move: Int32Array.from(move) };
})();

const stateNumber = name => STRAND.states.findIndex(([state]) => state === name);
const HALT = stateNumber("HALT"), FETCH = stateNumber("fetch"), READ = stateNumber("read");

class Machine {
  // With `waits`, an empty input tape makes the run pause until feed() is called, as if someone
  // were still writing on the tape. Without it, the program finds that there is no more input.
  constructor(word, waits = false) {
    this.waits = waits;
    this.start = word;
    this.tape = Array.from({ length: RULES.tapes }, () => new Uint8Array(1024));
    this.tape[0] = new Uint8Array(word.length + 1024);
    [...word].forEach((s, i) => {
      if (!(s in RULES.codes)) throw Error(`the machine has no symbol ${s}`);
      this.tape[0][i] = RULES.codes[s];
    });
    this.head = new Int32Array(RULES.tapes);
    this.state = STRAND.start;
    this.steps = 0;
    this.instructions = 0;
    this.status = "ready";                     // ready, waiting, halted or stuck
    this.last = -1;                            // the last rule used
    this.rehash();
  }

  rehash() {
    this.a = this.b = 0;
    for (let t = 0; t < RULES.tapes; t++) {
      const at = t * 128 + this.tape[t][this.head[t]];
      this.a ^= RULES.symA[at];
      this.b ^= RULES.symB[at];
    }
  }

  // Make up to `max` moves, or stop on arriving in the state `until`.
  run(max, until = -1) {
    const { symA, symB, stateA, stateB, mask, keyA, keyB, slot, to, first, tape: which, write, move } = RULES;
    const { tape, head } = this, input = this.waits ? READ : -1;
    let { a, b, state, last } = this, left = max, status = "ready";
    if (this.status === "halted" || this.status === "stuck") return;
    while (left > 0) {
      if (state === HALT) { status = "halted"; break; }
      if (state === input && tape[TAPE.INPUT][head[TAPE.INPUT]] === 0) { status = "waiting"; break; }
      const ka = a ^ stateA[state], kb = b ^ stateB[state];
      let i = ka & mask, r;
      while ((r = slot[i]) >= 0 && (keyA[i] !== ka || keyB[i] !== kb)) i = i + 1 & mask;
      if (r < 0) { status = "stuck"; break; }
      if (state === FETCH) this.instructions++;
      for (let j = first[r], end = first[r + 1]; j < end; j++) {
        const t = which[j], row = t << 7;
        let cells = tape[t], h = head[t];
        const old = cells[h];
        cells[h] = write[j];
        h += move[j];
        if (h >= cells.length) {
          cells = new Uint8Array(cells.length * 2);
          cells.set(tape[t]);
          tape[t] = cells;
        }
        head[t] = h;
        const now = cells[h];
        a ^= symA[row + old] ^ symA[row + now];
        b ^= symB[row + old] ^ symB[row + now];
      }
      last = r;
      state = to[r];
      left--;
      if (state === until) break;
    }
    if (state === HALT) status = "halted";
    this.steps += max - left;
    Object.assign(this, { a, b, state, last, status });
  }

  feed(n) {
    const cells = this.tape[TAPE.INPUT], word = BigInt(n).toString(2) + ";";
    let at = this.head[TAPE.INPUT];
    if (at + word.length >= cells.length) {
      this.tape[TAPE.INPUT] = new Uint8Array(cells.length * 2);
      this.tape[TAPE.INPUT].set(cells);
    }
    for (const s of word) this.tape[TAPE.INPUT][at++] = RULES.codes[s];
    this.status = "ready";
    this.rehash();
  }

  // The symbols of a tape from `from` up to `to`, blanks included
  read(t, from = 0, to = this.tape[t].length) {
    let text = "";
    const cells = this.tape[t];
    for (let i = from; i < to; i++) text += i < 0 ? " " : RULES.symbols[cells[i] ?? 0];
    return text;
  }

  content(t) { return this.read(t).replace(/_+$/, ""); }

  number(t) {
    const word = /^\(([01]+)/.exec(this.read(t, 0, 200));
    return word ? BigInt("0b" + word[1]) : null;
  }

  // The number of the instruction the program head is in, counting from 0
  instruction() {
    const hash = RULES.codes["#"], cells = this.tape[TAPE.ROM];
    let seen = 0;
    for (let i = 0; i < this.head[TAPE.ROM]; i++) if (cells[i] === hash) seen++;
    return (seen >> 1) - 1;
  }

  // Which tapes the last move wrote on or moved along
  touched() {
    return this.last < 0 ? [] : [...RULES.tape.subarray(RULES.first[this.last], RULES.first[this.last + 1])];
  }
}

// Output words as numbers, or as letters; printed / as new lines
function readable(output, asText) {
  return output.replace(/([01]+);/g, (_, bits) =>
    asText ? String.fromCodePoint(Math.min(parseInt(bits, 2), 0x10FFFF)) : BigInt("0b" + bits) + " ").replaceAll("/", "\n");
}

// ---- the assembler ----

const BY_NAME = new Map(STRAND.instructions.map(([name, symbol, operand]) => [name, { name, symbol, operand }]));

function assemble(source) {
  let width = 8n, seed = 0n, next = 0n;
  const data = [], names = new Map(), labels = new Map(), lines = [];

  function number(text) {
    if (names.has(text)) return names.get(text);
    if (labels.has(text)) return labels.get(text);
    if (/^'.'$/u.test(text)) return BigInt(text.codePointAt(1));
    const n = /^(-?)(0x[0-9a-f]+|\d+)$/i.exec(text ?? "");
    if (!n) throw Error(`${text || "the operand"} is not defined`);
    return n[1] ? -BigInt(n[2]) : BigInt(n[2]);
  }
  const reserve = (name, words) => { names.set(name, next); next += words; };
  const directives = {
    ".WIDTH": a => {
      width = number(a[0]);
      if (width < 1n || width > 256n) throw Error("a word is 1 to 256 bits wide here");
    },
    ".SEED": a => { seed = number(a[0]); },
    ".INPUT": a => { data.push(...a.map(number)); },
    ".EQU": a => { names.set(a[0], number(a[1])); },
    ".VAR": a => a.forEach(v => reserve(v, 1n)),
    ".ARRAY": a => reserve(a[0], number(a[1])),
  };

  function read(line, at) {
    line = line.replace(/('.')|;.*/gu, (_, quoted) => quoted ?? "").trim();
    for (let label; label = /^([A-Za-z_]\w*):\s*/.exec(line); line = line.slice(label[0].length)) {
      if (labels.has(label[1])) throw Error(`the label ${label[1]} is used twice`);
      labels.set(label[1], BigInt(lines.length));
    }
    if (!line) return;
    const [, word, rest] = /^(\S+)\s*(.*)$/.exec(line), name = word.toUpperCase();
    if (name.startsWith(".")) {
      if (!directives[name]) throw Error(`there is no directive ${word}`);
      directives[name](rest.split(/\s+/).filter(Boolean));
    } else if (BY_NAME.has(name)) lines.push({ at, does: BY_NAME.get(name), text: rest, line });
    else throw Error(`there is no instruction ${name}`);
  }

  function value(text, kind) {
    const mask = (1n << width) - 1n, upper = text.toUpperCase();
    if (upper === "*X") return "*";
    if (upper.startsWith("Y+")) return "y" + (number(text.slice(2)) & mask).toString(2);
    if (text.startsWith("#") || upper === "X") {
      if (kind === "address") throw Error("needs somewhere in RAM");
      if (upper === "X") return "x";
      const n = number(text.slice(1));
      if (n < -(1n << width - 1n) || n > mask) throw Error(`does not fit in ${width} bits`);
      return (n & mask).toString(2);
    }
    const address = number(text);
    if (address < 0n) throw Error("an address cannot be negative");
    return (kind === "address" ? "" : "@") + address.toString(2);
  }

  function operand({ name, operand: kind }, text, index) {
    if (kind === "none") {
      if (text) throw Error("takes no operand");
      return "0";
    }
    if (kind === "symbol") {
      const symbol = text.replace(/^'+|'+$/g, "").replaceAll("\\n", "/");
      const allowed = name === "PRINT" ? STRAND.printable : STRAND.operandSymbols;
      if (symbol.length !== 1 || !allowed.includes(symbol)) throw Error("needs one symbol the tape can hold");
      return symbol;
    }
    if (kind === "target" || kind === "absolute") {
      if (!labels.has(text)) throw Error(`${text || "the label"} is not defined`);
      const target = Number(labels.get(text));
      if (kind === "absolute" || target < Math.abs(target - index) / 2) return target.toString(2);
      return target > index ? "+" + (target - index - 1).toString(2) : "-" + (index - target).toString(2);
    }
    return value(text, kind);
  }

  const located = (at, line, work) => {
    try { return work(); } catch (error) { throw Error(`Line ${at}: ${line.trim()}: ${error.message}`); }
  };
  source.split(/\r?\n/).forEach((line, i) => located(i + 1, line, () => read(line, i + 1)));
  if (!labels.has("END")) labels.set("END", BigInt(lines.length));
  const code = lines.map(({ at, does, text, line }, i) => located(at, line, () => `${does.symbol}#${operand(does, text, i)}#`));

  return {
    lines, names,
    word(inputs = []) {
      const all = [...data, ...inputs.map(BigInt)];
      if (all.some(n => n < 0n)) throw Error("Input words cannot be negative");
      return `^f#${seed.toString(2).padStart(Number(width), "0")}#${code.join("")}!${all.map(n => n.toString(2)).join(";")}`;
    },
  };
}
