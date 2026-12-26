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

// After a move, the heads that stayed still see what the last rule left there. So the next rule only
// depends on the last one and on the symbols that the heads that moved now read: look it up among all
// 15 tapes the first time, and remember it. `after` is a tree: from the row of a rule, each head
// that moved leads to another row, and `next` has the rule for the last row, plus 1.
const PATHS = { after: new Uint16Array(1 << 21), next: new Uint16Array(1 << 14), rows: STRAND.rules.length };
function branch(from) {                        // a new row, which cell `from` of `after` leads to
  if (PATHS.rows === PATHS.next.length) throw Error("the machine takes more paths than expected");
  return PATHS.after[from] = PATHS.rows++;
}

// Some rules only walk one head along a tape: they write nothing and stay in the same state, whatever
// symbol comes next, until one that matters. For each such rule, walks[r] has the rule for every symbol
// that goes on the same way, or -1. A step on a walk still reads a symbol, picks its rule and moves
// one cell.
const walks = [], walkTape = new Int8Array(RULES.to.length).fill(-1), walkMove = new Int8Array(RULES.to.length);
{
  const groups = new Map();
  STRAND.rules.forEach((line, r) => {
    const [from, to, read] = line.split(" "), j = RULES.first[r], t = RULES.tape[j];
    if (from !== to || RULES.first[r + 1] !== j + 1 || !RULES.move[j]) return;
    if (RULES.write[j] !== RULES.codes[read[t]] || +from === FETCH || +from === READ) return;
    const key = [from, t, RULES.move[j], read.slice(0, t), read.slice(t + 1)].join(" ");
    if (!groups.has(key)) groups.set(key, new Int32Array(128).fill(-1));
    walks[r] = groups.get(key);
    walks[r][RULES.codes[read[t]]] = r;
    walkTape[r] = t;
    walkMove[r] = RULES.move[j];
  });
}

// Compile two frequently visited pairs of memory states. Specialization
// is enabled only if the rules below exist with these exact effects.
// Each iteration still executes one transition; no run lengths or jumps.
function seekTable(scanName, countName, dir, carryBit, stopBit) {
  const scan = stateNumber(scanName), count = stateNumber(countName);
  if (scan < 0 || count < 0) return null;
  const rows = STRAND.rules.map(line => line.split(" "));
  const R = TAPE.RAM, S = TAPE.SCRATCH;
  const fixed = text => [...text].filter((_, t) => t !== R && t !== S).join("");
  let context;
  for (const [from, , read] of rows) {
    if (+from !== scan && +from !== count) continue;
    context ??= fixed(read);
    if (fixed(read) !== context) return null;
  }
  const step = dir > 0 ? "R" : "L";
  function find(from, next, ram, scratch, dr, ds, value = scratch) {
    return rows.findIndex(([src, dst, read, write, move]) =>
      +src === from && +dst === next && read[R] === ram && read[S] === scratch &&
      write[R] === ram && write[S] === value && move[R] === dr && move[S] === ds &&
      fixed(write) === context && !/[LR]/.test(fixed(move)));
  }
  const rules = {
    zero: find(scan, scan, "0", "(", step, "."),
    one: find(scan, scan, "1", "(", step, "."),
    separator: find(scan, count, ",", "(", ".", "R"),
    rewindZero: find(scan, scan, "0", carryBit, step, "L"),
    rewindOne: find(scan, scan, "1", carryBit, step, "L"),
    rewindComma: find(scan, scan, ",", carryBit, ".", "L"),
    rewindBlank: dir > 0 ? find(scan, scan, "_", carryBit, ".", "L") : null,
    flip: find(count, count, ",", stopBit, ".", "R", carryBit),
    finish: find(count, scan, ",", carryBit, step, "L", stopBit),
  };
  if (Object.values(rules).some(r => r < 0)) return null;
  return { scan, count, dir, carry: RULES.codes[carryBit], stop: RULES.codes[stopBit], ...rules };
}
const seeks = [];
for (const table of [seekTable("step ahead", "ahead", 1, "1", "0"),
                     seekTable("step back", "count up to 0", -1, "0", "1")]) {
  if (table) seeks[table.scan] = seeks[table.count] = table;
}

// Nearly every rule changes one tape or two. Those are all written as two changes, the second one on
// a spare tape if need be, so that the loop below does the same thing for each. PAIRS has them,
// each packed as tape + 16*(move + 1) + 64*symbol.
const PAIRS = new Int32Array(2 * RULES.to.length).fill(-1);
RULES.to.forEach((_, r) => {
  const pack = j => j < RULES.first[r + 1] ? RULES.tape[j] + 16 * (RULES.move[j] + 1) + 64 * RULES.write[j] : 15 + 16;
  const j = RULES.first[r];
  if (RULES.first[r + 1] - j <= 2) { PAIRS[2 * r] = pack(j); PAIRS[2 * r + 1] = pack(j + 1); }
});

// Optional per-frame totals count the source state of each transition.
const UNITS = [...new Set(STRAND.states.map(([, unit]) => unit))];
const UNIT = Uint8Array.from(STRAND.states, ([, unit]) => UNITS.indexOf(unit));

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
    this.tape.push(new Uint8Array(1));         // a spare one, for rules that change a single tape
    this.head = new Int32Array(RULES.tapes + 1);
    this.state = STRAND.start;
    this.steps = 0;
    this.instructions = 0;
    this.status = "ready";                     // ready, waiting, halted or stuck
    this.last = -1;                            // the last rule used
  }

  // The rule for what all 15 heads read now, or -1
  rule(state = this.state) {
    const { tapes, symA, symB, stateA, stateB, mask, keyA, keyB, slot } = RULES;
    let a = stateA[state], b = stateB[state];
    for (let t = 0; t < tapes; t++) {
      const at = t * 128 + this.tape[t][this.head[t]];
      a ^= symA[at];
      b ^= symB[at];
    }
    let i = a & mask;
    while (slot[i] >= 0 && (keyA[i] !== a || keyB[i] !== b)) i = i + 1 & mask;
    return slot[i];
  }

  // Make up to `max` moves, or stop on arriving in the state `until`.
  run(max, until = -1, costs = null) {
    const { to, first, tape: which, write, move } = RULES;
    const { after, next } = PATHS, { tape, head } = this, input = this.waits ? READ : -1;
    let { state, last, instructions } = this, left = max, status = "ready", r;
    if (this.status === "halted" || this.status === "stuck") return;
    if (state !== HALT) r = this.rule();
    while (left > 0) {
      if (state === HALT) { status = "halted"; break; }
      if (state === input && tape[TAPE.INPUT][head[TAPE.INPUT]] === 0) { status = "waiting"; break; }
      if (r < 0) { status = "stuck"; break; }
      const q = seeks[state];
      if (q && until === -1 && (!costs || UNIT[q.scan] === UNIT[q.count])) {
        const ram = tape[TAPE.RAM], scratch = tape[TAPE.SCRATCH];
        let x = head[TAPE.RAM], y = head[TAPE.SCRATCH];
        const oldR = ram[x], oldS = scratch[y], before = left;
        const { scan, count, dir, carry, stop, zero, one } = q;
        const c0 = RULES.codes["0"], c1 = RULES.codes["1"], end = RULES.codes[LEFTEND], comma = RULES.codes[","];
        while (left > 0 && x > 0 && x < ram.length - 1 && y < scratch.length - 1) {
          const s = scratch[y];
          if (state === scan && s === end) {
            // Both bit rules preserve the cell and state. Read each symbol,
            // select its rule and move one cell, even on long runs of zeroes.
            const boundary = dir > 0 ? ram.length - 1 : 0;
            while (left > 0 && x !== boundary) {
              const bit = ram[x];
              if (bit === c0) last = zero;
              else if (bit === c1) last = one;
              else break;
              x += dir;
              left--;
            }
            if (!left || ram[x] !== comma || x === boundary) break;
            last = q.separator;
            state = count;
            y++;
          } else if (state === scan && s === carry && y > 0) {
            if (ram[x] === c0) { last = q.rewindZero; x += dir; }
            else if (ram[x] === c1) { last = q.rewindOne; x += dir; }
            else if (ram[x] === comma) last = q.rewindComma;
            else if (ram[x] === 0 && q.rewindBlank !== null) last = q.rewindBlank;
            else break;
            y--;
          } else if (state === count && ram[x] === comma) {
            if (s === stop) {
              last = q.flip;
              scratch[y++] = carry;
            } else if (s === carry && y > 0) {
              last = q.finish;
              scratch[y--] = stop;
              x += dir;
              state = scan;
            } else break;
          } else break;
          left--;
        }
        if (before !== left) {
          if (costs) costs[UNIT[q.scan]] += before - left;
          head[TAPE.RAM] = x;
          head[TAPE.SCRATCH] = y;
          r = this.rule(state);
          continue;
        }
      }
      const t = walkTape[r];
      if (t >= 0 && state !== until) {
        const cells = tape[t], same = walks[r], step = walkMove[r], before = left;
        const boundary = step > 0 ? cells.length - 1 : 0;
        let h = head[t], go = r;
        while (go >= 0 && left > 1 && h !== boundary) {
          last = r = go;
          h += step;
          left--;
          go = same[cells[h]];
        }
        if (before !== left) {
          if (costs) costs[UNIT[state]] += before - left;
          head[t] = h;
          let row = after[(r << 7) + cells[h]] || branch((r << 7) + cells[h]);
          r = next[row] - 1;
          if (r < 0 && (r = this.rule(state)) >= 0) next[row] = r + 1;
          continue;
        }
      }
      if (costs) costs[UNIT[state]]++;
      if (state === FETCH) instructions++;
      const one = PAIRS[2 * r];
      if (one >= 0) {
        const two = PAIRS[2 * r + 1], t = one & 15, u = two & 15;
        const cells = tape[t], others = tape[u];
        let h = head[t], i = head[u];
        cells[h] = one >> 6;
        others[i] = two >> 6;
        h += (one >> 4 & 3) - 1;
        i += (two >> 4 & 3) - 1;
        if (h < cells.length && i < others.length) {
          head[t] = h;
          head[u] = i;
          let at = (r << 7) + cells[h];
          at = ((after[at] || branch(at)) << 7) + others[i];
          const row = after[at] || branch(at);
          last = r;
          state = to[r];
          r = next[row] - 1;
          if (r < 0 && state !== HALT && (r = this.rule(state)) >= 0) next[row] = r + 1;
          left--;
          if (state === until) break;
          continue;
        }
      }
      let row = r;
      for (let j = first[r], end = first[r + 1]; j < end; j++) {
        const t = which[j];
        let cells = tape[t], h = head[t];
        cells[h] = write[j];
        if (move[j] === 0) continue;
        h += move[j];
        if (h >= cells.length) {
          cells = new Uint8Array(cells.length * 2);
          cells.set(tape[t]);
          tape[t] = cells;
        }
        head[t] = h;
        const at = (row << 7) + cells[h];
        row = after[at] || branch(at);
      }
      last = r;
      state = to[r];
      r = next[row] - 1;
      if (r < 0 && state !== HALT && (r = this.rule(state)) >= 0) next[row] = r + 1;
      left--;
      if (state === until) break;
    }
    if (state === HALT) status = "halted";
    this.steps += max - left;
    Object.assign(this, { state, last, status, instructions });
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
