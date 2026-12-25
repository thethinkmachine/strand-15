"""Write a machine as an .automasm file, the text format AutomataStudio 4 opens, and read it back."""
import json
import re

from .machine import BLANK, HALT, LEFTEND, Machine

# words of the language: a state or symbol with one of these names has to be in quotes
RESERVED = set("blank leftend rightend any eps start state accept exit block test tape tapes write move "
               "stay left right pop push as in out".split())


def quoted(name):
    return name if re.fullmatch(r"\w+", name, re.ASCII) and name not in RESERVED else f'"{name}"'


def symbol(s):
    return s if s in (LEFTEND, BLANK) else quoted(s)


def write(machine, name, about, accept=(), reject=()):
    """`accept` and `reject` are (label, word) pairs, the tests the file carries."""
    rows = [(symbols, rule) for state in machine.rules.values() for symbols, rule in state.items()]
    program_symbols = {symbols[0] for symbols, _ in rows}
    tape_symbols = {s for symbols, (_, written, _) in rows for s in symbols + written}
    order = lambda symbols: [quoted(s) for s in sorted(symbols - {LEFTEND, BLANK})]
    out = [f"mtm {json.dumps(name)}",
           " ".join(["alphabet"] + order(program_symbols)),
           " ".join(["tape"] + order(tape_symbols) + ["blank"]),
           f"tapes {machine.tapes}", ""]

    def target(to, block):
        if to == HALT:
            return HALT
        return quoted(to) if machine.block_of[to] == block else f'"{machine.block_of[to]}/{to}"'

    blocks = list(dict.fromkeys(machine.block_of[state] for state in machine.rules))
    for block in blocks:
        first = block == machine.block_of[machine.start]
        out.append(("start " if first else "") + f"block {quoted(block)}")
        for state, rules in machine.rules.items():
            if machine.block_of[state] != block:
                continue
            leaves = any(machine.block_of[to] != block for to, _, _ in rules.values())
            words = [w for w, on in (("start", state == machine.first_state[block]), ("exit", leaves)) if on]
            out.append(f"  {' '.join(words) or 'state'} {quoted(state)}")
            for symbols, (to, written, moves) in rules.items():
                line = f"    {' '.join(map(symbol, symbols))} -> {target(to, block)}"
                if written != symbols:
                    line += ", write " + " ".join(map(symbol, written))
                if set(moves) != {"stay"}:
                    line += ", move " + " ".join(moves)
                out.append(line)
        out.append("")
    out += [f"block {HALT}", f"  start accept {HALT}", ""]
    out += [f"test accept {json.dumps(word)} as {json.dumps(label)}" for label, word in accept]
    out += [f"test reject {json.dumps(word)} as {json.dumps(label)}" for label, word in reject]
    return "\n".join(out + ["", "about " + json.dumps(about), ""])


def read(text):
    """The machine in a file written by `write`. It does not read every .automasm file."""
    def words(s):
        return [w[1:-1] if w[0] == '"' else w for w in re.findall(r'"[^"]*"|[^\s",]+', s)]

    machine, rows = Machine(), None
    for line in text.splitlines():
        if re.match(r"(start )?block ", line):
            machine.begin_block(words(line)[-1])
        elif line.startswith("    "):
            symbols, rest = re.split(r' -> (?=["\w])', line, maxsplit=1)
            read_, parts = tuple(words(symbols)), re.split(r", (write|move) ", rest)
            changes = dict(zip(parts[1::2], parts[2::2]))
            to = words(parts[0])[0].split("/")[-1]
            written = tuple(words(changes["write"])) if "write" in changes else read_
            moves = tuple(words(changes["move"])) if "move" in changes else ("stay",) * len(read_)
            rows[read_] = (to, written, moves)
        elif line.startswith("  "):
            state = words(line)[-1]
            machine.block_of[state] = machine.block
            if state != HALT:
                rows = machine.rules[state] = {}
                if "start" in line.split()[:2]:
                    machine.first_state[machine.block] = state
    return machine
