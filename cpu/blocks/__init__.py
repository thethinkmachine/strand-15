"""The parts of the CPU. Each module adds one block of states to the machine."""
from ..machine import Machine
from . import alu, data_tape, decode, io, jump, loader, memory, multiplier, operand, registers, stack, start

ORDER = [start, decode, operand, alu, multiplier, registers, memory, stack, jump, io, loader, data_tape]


def build():
    """The whole CPU, as a Machine."""
    machine = Machine()
    for block in ORDER:
        machine.begin_block(block.NAME)
        block.add(machine.rule)
    return machine.prune()
