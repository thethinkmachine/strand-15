import pytest

from cpu.blocks import build
from cpu.turing import runner


@pytest.fixture(scope="session")
def machine():
    return build()


@pytest.fixture(scope="session")
def turing(machine):
    return runner(machine)
