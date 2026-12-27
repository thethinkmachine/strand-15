"""The machine itself, and the file it ships as."""
from pathlib import Path

import pytest

from cpu import automasm, image
from cpu.isa import INSTRUCTIONS
from cpu.machine import HALT
from cpu.turing import PythonRunner

SHIPPED = Path(__file__).parent.parent / "machine" / "strand15.automasm"


def test_the_shipped_file_is_what_the_source_builds():
    assert SHIPPED.read_text() == image.text(), "run: strand15 image"


def test_the_screen_and_the_keys_are_the_ones_in_the_guide():
    plain, lines = image.text().splitlines(), list(image.studio_lines())
    assert [line for line in image.text(screen=True).splitlines() if line not in lines] == plain
    guide = (SHIPPED.parent.parent / "docs/screen.md").read_text(encoding="utf-8").splitlines()
    assert lines[-1] in guide
    assert any(line in lines[-4] for line in guide if line.startswith("show tape 10"))


def test_the_file_reads_back_as_the_same_machine(machine):
    again = automasm.read(SHIPPED.read_text())
    assert again.rules == machine.rules
    assert again.start == machine.start


def test_every_rule_goes_to_a_state_that_exists_and_every_state_is_reached(machine):
    targets = {to for rows in machine.rules.values() for to, _, _ in rows.values()}
    assert targets <= {*machine.rules, HALT}
    assert set(machine.rules) <= targets | {machine.start}
    assert all(machine.rules.values()), "a state with no rules"


def test_opcodes_and_names_are_unique():
    symbols = [i.symbol for i in INSTRUCTIONS]
    names = [i.name for i in INSTRUCTIONS if i.name]
    assert len(set(symbols)) == len(symbols)
    assert len(set(names)) == len(names)


@pytest.mark.parametrize(("label", "word"), image.tests())
def test_accepts(turing, label, word):
    run = turing.run(word)
    assert run.status == "halted", f"stuck in {run.state}"
    assert run.steps < 100_000, "AutomataStudio's command line stops there by default"


@pytest.mark.parametrize(("label", "word"), image.rejected())
def test_gets_stuck(turing, label, word):
    assert turing.run(word).status == "stuck"


def test_both_runners_agree(machine, turing):
    slow = PythonRunner(machine)
    for _, word in image.tests()[::4]:
        one, other = turing.run(word), slow.run(word)
        assert (one.steps, one.tapes) == (other.steps, other.tapes)


def test_the_documented_instructions_are_the_real_ones():
    text = (Path(__file__).parent.parent / "docs" / "instructions.md").read_text()
    for i in INSTRUCTIONS:
        name = f"`{i.name}`" if i.name else "(short form)"
        operand = "" if i.operand == "none" else i.operand
        assert f"| {name} | `{i.symbol}` | {operand} | {i.does} |" in text
