// Instruction-level interpreter. The input is the same assembled word as Machine.
// Small words use exact integer arithmetic in Number. Above 26 bits even a product
// may exceed the exact range, so registers, operands and memory use BigInt.
class FastCPU {
  constructor(word, waits = false) {
    const [program, input] = word.split("!");
    const [header, seed, ...parts] = program.split("#");
    this.width = seed.length;
    this.wide = this.width > 26;
    this.num = this.wide ? BigInt : Number;
    this.mask = this.num((1n << BigInt(this.width)) - 1n);
    this.acc = this.binary(seed);
    this.x = this.y = this.zero = this.num(0);
    this.one = this.num(1);
    this.order = header[1];
    this.pc = this.instructions = this.cell = 0;
    this.carry = false;
    this.ram = new Map();
    this.cells = new Set();
    this.stack = [];
    this.output = this.emitted = "";
    this.waits = waits;
    this.inputs = input ? input.split(";").map(s => this.binary(s)) : [];
    this.status = "ready";
    this.code = this.decode(parts, 0);
  }

  binary(bits) { return this.num("0b" + bits); }
  feed(n) {
    if (this.status !== "waiting") throw Error("CPU is not waiting for input");
    this.inputs.push(this.num(n));
    this.status = "ready";
  }

  decode(parts, start) {
    if (parts.pop() !== "" || parts.length % 2) throw Error("Incomplete code");
    const result = [];
    for (let i = 0; i < parts.length; i += 2) {
      const op = parts[i], arg = parts[i+1], pc = start + i / 2;
      let value = this.zero, mode = 0, target = 0;
      if ("IAaSsmNOXCyTL".includes(op)) {
        if (arg === "*") mode = 1;
        else if (arg === "x" && op !== "T" && op !== "L") mode = 2;
        else {
          if (!/^[y@]?[01]+$/.test(arg) || ("TL".includes(op) && arg.startsWith("@"))) throw Error("Bad operand");
          if (arg.startsWith("y")) mode = 3;
          else if (arg.startsWith("@")) mode = 4;
          value = this.binary(mode ? arg.slice(1) : arg);
        }
      } else if ("PBQGHYKl".includes(op)) {
        if (!/^[+-]?[01]+$/.test(arg) || ("Kl".includes(op) && /^[+-]/.test(arg))) throw Error("Bad target");
        const n = parseInt(arg, 2);
        target = arg[0] === "+" ? pc+1+n : arg[0] === "-" ? pc+n : n;
      } else if ("MJ".includes(op)) {
        if (!/^\d$/.test(arg)) throw Error("Bad digit");
      } else if ("&ew".includes(op)) {
        if (arg.length !== 1) throw Error("Bad symbol");
      } else if (!"<>UVidtupqWRZ?.rv][bDE".includes(op) || !/^\d*$/.test(arg)) {
        throw Error("Bad opcode");
      }
      if (op.length !== 1) throw Error("Bad opcode");
      result.push({ op, arg, mode, value, target });
    }
    return result;
  }

  run(limit) {
    const { zero, one, mask, ram, stack } = this;
    while (this.status === "ready" && limit-- > 0) {
      if (this.pc < 0) { this.status = "stuck"; break; }
      if (this.pc >= this.code.length) { this.status = "halted"; break; }
      const { op, arg, mode, value, target } = this.code[this.pc];
      if (op === "?" && this.waits && !this.inputs.length) { this.status = "waiting"; break; }
      this.pc++;
      this.instructions++;
      const address = mode === 1 ? this.x : mode === 3 ? (this.y + value) & mask : value;
      const v = mode === 2 ? this.x : mode && op !== "T" ? ram.get(address) ?? zero : value;
      const a = this.acc;
      switch (op) {
        case "I": this.acc = v; break;
        case "L": this.acc = ram.get(address) ?? zero; break;
        case "T": ram.set(address, a); break;
        case "A": case "a": {
          const sum = a + v + (op === "a" && this.carry ? one : zero);
          this.carry = sum > mask; this.acc = sum & mask; break;
        }
        case "S": case "s": {
          const diff = a - v - (op === "s" && this.carry ? one : zero);
          this.carry = diff < zero; this.acc = diff & mask; break;
        }
        case "m": this.acc = (a * v) & mask; break;
        case "N": this.acc = a & v; break;
        case "O": this.acc = a | v; break;
        case "X": this.acc = a ^ v; break;
        case "C": this.order = a === v ? "=" : a > v ? "f" : "g"; break;
        case "<": this.carry = a+a > mask; this.acc = (a+a) & mask; break;
        case ">": this.carry = Boolean(a & one); this.acc = a >> one; break;
        case "U": this.x = a; break;
        case "V": this.acc = this.x; break;
        case "t": this.y = a; break;
        case "u": this.acc = this.y; break;
        case "y": this.y = (this.y + v) & mask; break;
        case "i": this.x = (this.x + one) & mask; break;
        case "d": this.x = (this.x - one) & mask; break;
        case "D": this.acc = ram.get(this.x) ?? zero; break;
        case "E": ram.set(this.x, a); break;
        case "p": stack.push(a); break;
        case "q": if (!stack.length) this.status = "stuck"; else this.acc = this.num(stack.pop()) & mask; break;
        case "P": this.pc = target; break;
        case "B": if (this.order === "=") this.pc = target; break;
        case "Q": if (this.order !== "=") this.pc = target; break;
        case "G": if (this.order !== "g") this.pc = target; break;
        case "H": if (this.order === "g") this.pc = target; break;
        case "Y": if (this.carry) this.pc = target; break;
        case "W": this.pc = Number(this.x); break;
        case "M": case "J": if (op === "M" || this.order !== "g") this.pc += Number(arg); break;
        case "K": stack.push(this.pc); this.pc = target; break;
        case "R": if (stack.length) this.pc = Number(stack.pop()); else this.status = "halted"; break;
        case "Z": this.status = "halted"; break;
        case "?": this.carry = !this.inputs.length; if (!this.carry) this.acc = this.inputs.shift() & mask; break;
        case ".": this.output += a.toString(2).padStart(this.width, "0") + ";"; break;
        case "&": this.output += arg; break;
        case "r": this.acc = this.cells.has(this.cell) ? one : zero; break;
        case "v": if (a & one) this.cells.add(this.cell); else this.cells.delete(this.cell); break;
        case "]": this.cell++; break;
        case "[": this.carry = !this.cell; if (this.cell) this.cell--; break;
        case "e": this.emitted += arg; break;
        case "w": this.emitted += arg + "#"; break;
        case "b": this.emitted += a.toString(2).padStart(this.width, "0") + "#"; break;
        case "l":
          this.pc = target;
          if (target > this.code.length) { this.status = "halted"; break; }
          try { this.code = this.code.slice(0, target).concat(this.decode(this.emitted.split("#"), target)); }
          catch { this.status = "bad code"; }
          this.emitted = "";
          break;
        default: throw Error("Unknown instruction " + op);
      }
    }
  }
}
