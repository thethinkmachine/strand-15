"""Run the Turing machine itself, move by move: in C when there is a compiler, in Python when not."""
import ctypes
import os
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path

from .machine import ACC, BLANK, CODE, DATA, FLAGS, HALT, LEFTEND, OUTPUT, RAM, X, Y

HALTED, STUCK, LIMIT = "halted", "stuck", "limit"
STEP = {"left": -1, "right": 1, "stay": 0}


@dataclass
class Run:
    status: str
    steps: int
    state: str  # the last state: where it got stuck, if it did
    tapes: list  # of str, with > for the left end and a space for a blank

    @property
    def output(self):
        return self.tapes[OUTPUT]

    def registers(self):
        """The CPU's registers and memory, read off the tapes of a run that halted."""
        def number(tape):
            return int(self.tapes[tape][1:], 2)

        words = [int(w, 2) for w in self.tapes[RAM][1:].split(",") if w]
        return {"acc": number(ACC), "x": number(X), "y": number(Y), "order": self.tapes[FLAGS][1],
                "carry": int(self.tapes[FLAGS][2]), "ram": dict(enumerate(words)),
                "code_tape": self.tapes[CODE][1:], "cells": self.tapes[DATA][2::2]}


def shown(symbol):
    return {BLANK: " ", LEFTEND: ">"}.get(symbol, symbol)


class PythonRunner:
    def __init__(self, machine):
        self.machine = machine

    def run(self, word, max_steps=10**7):
        rules, tapes = self.machine.rules, range(self.machine.tapes)
        cells = [{} for _ in tapes]
        cells[0] = dict(enumerate(word))
        heads = [0] * len(cells)
        state, steps, status = self.machine.start, 0, HALTED
        while state != HALT:
            if steps >= max_steps:
                status = LIMIT
                break
            rule = rules[state].get(tuple(cells[t].get(heads[t], BLANK) for t in tapes))
            if rule is None:
                status = STUCK
                break
            state, written, moves = rule
            for t in tapes:
                cells[t][heads[t]] = written[t]
                heads[t] += STEP[moves[t]]
            steps += 1
        text = ["".join(shown(tape.get(i, BLANK)) for i in range(max(tape, default=-1) + 1)).rstrip() for tape in cells]
        return Run(status, steps, state, text)


class CRunner:
    library = None

    def __init__(self, machine, cells=1 << 22):
        self.lib = self.load()
        self.tapes = machine.tapes
        self.states = [*machine.rules, HALT]
        number = {state: i for i, state in enumerate(self.states)}
        self.codes = {BLANK: 0}
        rows = []
        for state, rules in machine.rules.items():
            for symbols, (to, written, moves) in rules.items():
                rows += [number[state], number[to]]
                rows += [self.codes.setdefault(s, len(self.codes)) for s in symbols + written]
                rows += [STEP[m] for m in moves]
        count = len(rows) // (2 + 3 * self.tapes)
        self.start, self.halt = number[machine.start], number[HALT]
        self.handle = self.lib.machine_new(self.tapes, count, (ctypes.c_int32 * len(rows))(*rows), cells)
        self.symbols = str.maketrans({chr(code): shown(s) for s, code in self.codes.items()})

    @classmethod
    def load(cls):
        if cls.library is None:
            names = [os.environ["CC"]] if os.environ.get("CC") else ["cc", "gcc", "clang"]
            compiler = next(filter(None, map(shutil.which, names)), None)
            if not compiler:
                raise OSError("no C compiler")
            source = Path(__file__).with_name("fastrun.c")
            with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
                built = Path(folder) / "fastrun.so"
                subprocess.run([compiler, "-O3", "-shared", "-fPIC", str(source), "-o", str(built)],
                               check=True, capture_output=True)
                lib = ctypes.CDLL(str(built))
            lib.machine_new.restype = lib.machine_tape.restype = ctypes.c_void_p
            lib.machine_new.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_void_p, ctypes.c_int64]
            lib.machine_run.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_int64, ctypes.c_void_p, ctypes.c_int, ctypes.c_int64]
            lib.machine_run.restype = lib.machine_tape_length.restype = ctypes.c_int64
            lib.machine_tape.argtypes = lib.machine_tape_length.argtypes = [ctypes.c_void_p, ctypes.c_int]
            lib.machine_free.argtypes = [ctypes.c_void_p]
            cls.library = lib
        return cls.library

    def __del__(self):
        if getattr(self, "handle", None):
            self.lib.machine_free(self.handle)

    def run(self, word, max_steps=10**10):
        unknown = set(word) - set(self.codes)
        if unknown:
            raise ValueError(f"the machine has no symbol {unknown.pop()!r}")
        state = ctypes.c_int(self.start)
        data = bytes(self.codes[s] for s in word)
        steps = self.lib.machine_run(self.handle, data, len(data), ctypes.byref(state), self.halt, max_steps)
        if state.value < 0:
            raise MemoryError("the run needs a longer tape than the simulator has")
        status = HALTED if state.value == self.halt else LIMIT if steps >= max_steps else STUCK
        tapes = [ctypes.string_at(self.lib.machine_tape(self.handle, t), self.lib.machine_tape_length(self.handle, t))
                 .decode("latin-1").translate(self.symbols).rstrip() for t in range(self.tapes)]
        return Run(status, steps, self.states[state.value], tapes)


def runner(machine):
    """The fastest runner there is here."""
    try:
        return CRunner(machine)
    except (OSError, subprocess.CalledProcessError):
        return PythonRunner(machine)
