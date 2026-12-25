"""A multi-tape Turing machine as a table of rules, and the helper the blocks build it with."""
import itertools

LEFTEND, BLANK = "leftend", "blank"

TAPES = {
    "ROM": "the program", "ACC": "the accumulator", "FLAGS": "comparison and carry", "OPERAND": "the operand",
    "RAM": "memory", "COUNT": "jump and address counter", "X": "the X register", "STACK": "the stack",
    "INPUT": "input", "OUTPUT": "output", "PLACE": "the number of the RAM word under the head, low bit first",
    "SCRATCH": "distances and products", "Y": "the Y register", "CODE": "instructions being written", "DATA": "the unlimited tape",
}
ROM, ACC, FLAGS, OPERAND, RAM, COUNT, X, STACK, INPUT, OUTPUT, PLACE, SCRATCH, Y, CODE, DATA = range(len(TAPES))

# Where every head rests between instructions. Because a resting head always reads the same symbol,
# a rule only has to mention the tapes it uses: this is what keeps the table small.
HOME = {ROM: "#", RAM: ",", STACK: BLANK, INPUT: ";", OUTPUT: BLANK, CODE: BLANK, DATA: ","}
HOMES = [HOME.get(tape, LEFTEND) for tape in range(len(TAPES))]

MOVES = {"L": "left", "R": "right"}
HALT = "HALT"


class Machine:
    """rules[state][symbols read] = (next state, symbols written, moves)"""

    def __init__(self):
        self.rules = {}
        self.block_of = {HALT: HALT}
        self.first_state = {}  # of each block
        self.block = None

    def begin_block(self, name):
        self.block = name

    def rule(self, state, read, to, write=None, move=None):
        """Add one rule for each combination of the symbols in `read`.

        `read` maps a tape to a symbol, a string of symbols or a tuple of them. Tapes left out are
        at rest, tapes not in `write` keep what they have, and tapes not in `move` stay.
        """
        self.first_state.setdefault(self.block, state)
        if self.block_of.setdefault(state, self.block) != self.block:
            raise ValueError(f"{state} is already in the {self.block_of[state]} block")
        columns = [[home] for home in HOMES]
        for tape, symbols in read.items():
            columns[tape] = [symbols] if symbols in (LEFTEND, BLANK) else list(symbols)
        moves = ["stay"] * len(HOMES)
        for tape, direction in (move or {}).items():
            moves[tape] = MOVES[direction]
        rows = self.rules.setdefault(state, {})
        for symbols in itertools.product(*columns):
            if symbols in rows:
                raise ValueError(f"{state} already has a rule for {symbols}")
            written = list(symbols)
            for tape, symbol in (write or {}).items():
                written[tape] = symbol
            rows[symbols] = (to, tuple(written), tuple(moves))

    @property
    def start(self):
        return next(iter(self.rules))

    @property
    def tapes(self):
        return len(next(iter(self.rules[self.start])))

    def size(self):
        return len(self.rules) + 1, sum(len(rows) for rows in self.rules.values())

    def prune(self):
        """Drop rules that can never fire: work out which symbols each head can be on in each state."""
        tapes = range(self.tapes)
        seen = [set() for _ in tapes]
        for rows in self.rules.values():
            for symbols, (_, written, _) in rows.items():
                for t in tapes:
                    seen[t] |= {symbols[t], written[t]}
        possible = {self.start: [{"^"}] + [{BLANK}] * (self.tapes - 1)}
        work = [self.start]
        while work:
            state = work.pop()
            for symbols, (to, written, moves) in self.rules.get(state, {}).items():
                if any(symbols[t] not in possible[state][t] for t in tapes):
                    continue
                changed = to not in possible
                target = possible.setdefault(to, [set() for _ in tapes])
                for t in tapes:
                    if moves[t] == "stay":
                        new = {written[t]}
                    else:  # it could be on anything, but moving right never finds the left end
                        new = seen[t] - ({LEFTEND} if moves[t] == "right" else set())
                    if not new <= target[t]:
                        target[t] |= new
                        changed = True
                if changed and to not in work:
                    work.append(to)
        self.rules = {
            state: {s: r for s, r in rows.items() if all(s[t] in possible[state][t] for t in tapes)}
            for state, rows in self.rules.items()
            if state in possible
        }
        return self
