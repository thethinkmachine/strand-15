"""Boot the actual Spindle ROM, including a rebuild through the kernel's assembler."""

import base64
import gzip
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

import pytest

from cpu import image

ROOT = Path(__file__).resolve().parents[1]
S = ROOT / "spindle"
OUT = S / "out"


@pytest.fixture(scope="module")
def rom():
    subprocess.run([sys.executable, "build.py"], cwd=S, env=dict(os.environ, PYTHONPATH=str(ROOT)), check=True)
    return (OUT / "kernel.word").read_text()


@pytest.fixture(scope="module")
def cli(rom, tmp_path_factory):
    if not shutil.which("gcc"):
        pytest.skip("GCC is needed to test both CPU modes and the native kernel")
    binary = tmp_path_factory.mktemp("spindle") / "cli"
    subprocess.run(["gcc", "-O0", "-fwrapv", "cli.c", "-o", str(binary)], cwd=S, check=True)
    return binary


def boot(exe, engine, script="", image=None, mode=0, trace=False):
    command = [exe, str(engine), str(mode)]
    if image:
        command.append(str(image))
    env = dict(os.environ)
    if trace:
        env["TRACE"] = "1"
    return subprocess.run(command, input=script, text=True, capture_output=True, check=True, timeout=40, env=env).stdout


def test_rom_is_current(rom):
    data = (ROOT / "site/spindle-data.js").read_text().split("const BOOT = ")[1]
    bootdata = json.loads(data.rstrip(";\n"))
    assert gzip.decompress(base64.b64decode(bootdata["machine"])) == image.text(screen=True).encode()
    assert bootdata["rom"] == rom
    assert bootdata["guest"] == (OUT / "guest.word").read_text()
    assert bootdata["source"] == (OUT / "kernel.s").read_text()


@pytest.mark.skipif(not shutil.which("node"), reason="Needs Node")
def test_table_and_wasm():
    subprocess.run(["node", "check.cjs"], cwd=S, check=True, timeout=100)


@pytest.mark.skipif(not shutil.which("node"), reason="Needs Node")
def test_desktop_apps():
    """Mouse and keyboard: no app loses a file, and the font and the date are complete"""
    subprocess.run(["node", "check_desktop.cjs"], cwd=S, check=True, timeout=100)


def test_desktop_three_engines(cli):
    streams = [boot(cli, e, mode=1, trace=True) for e in range(3)]
    assert streams[0] == streams[1] == streams[2]
    assert streams[0].endswith(" 0 ")  # show


@pytest.mark.skipif(not shutil.which("node"), reason="Needs Node")
def test_picture_in_c(cli, tmp_path, monkeypatch):
    """screen.h, which the firmware uses, draws what the website's reader draws"""
    shot = tmp_path / "shot.ppm"
    monkeypatch.setenv("SHOT", str(shot))
    # close, Notes, type, move the pointer, the menu, Paint, a dot
    keys = "x3hello, world{}m x4" + "\x04" * 6 + " " + "\x02" * 9 + " \x01"
    words = boot(cli, 1, keys, mode=1, trace=True)
    script = """
const Screen = require("./site/screen.js"), screen = new Screen();
for (const n of require("fs").readFileSync(0, "utf8").split(" ")) if (n) screen.number(+n);
const { w, h, pixels } = screen.picture;
process.stdout.write(JSON.stringify([w, h, [...pixels].filter((_, i) => i % 4 < 3)]));
"""
    seen = subprocess.run(["node", "-e", script], input=words, capture_output=True, text=True, check=True, cwd=ROOT).stdout
    w, h, pixels = json.loads(seen)
    assert shot.read_bytes() == f"P6 {w} {h} 255\n".encode() + bytes(pixels)


def test_shell_three_engines(cli):
    values = [boot(cli, e, "calc 6 * 7\nshutdown\n") for e in range(3)]
    assert values[0] == values[1] == values[2]
    assert "42\n" in values[0]


def test_storage_and_recovery(cli, tmp_path):
    tape = tmp_path / "test.tap"
    boot(cli, 1, "mkdir d\necho durable | upper > d/msg\nwrite old two\nshutdown\n", tape)
    assert "DURABLE" in boot(cli, 0, "cat d/msg\nshutdown\n", tape)
    assert "DURABLE" in boot(cli, 2, "compact\ncat d/msg\nshutdown\n", tape)
    image = bytearray(tape.read_bytes())
    last = max(i for i, v in enumerate(image) if v)
    image[last] ^= 1 << (image[last].bit_length() - 1)
    tape.write_bytes(image)
    assert "Tape damaged" in boot(cli, 1, "shutdown\n", tape)
    boot(cli, 1, "compact\nshutdown\n", tape, mode=2)
    result = boot(cli, 1, "cat d/msg\nshutdown\n", tape)
    assert "Tape damaged" not in result and "DURABLE" in result


@pytest.mark.parametrize("engine", [1, 2])
def test_programs_and_jobs(cli, engine):
    script = """write src 'int main(){int a=7;return a*(3+3);}'
cc src test
pkg add test answer
answer
write bf1 '++++++++[>++++++++<-]>+.'
bf bf1
write task 8[.-]
spawn task
swapout 1 suspended
swapin suspended
fork 1
run 100
free
shutdown
"""
    log = boot(cli, engine, script)
    assert "ACC 42" in log and "\nA\n" in log and "Error." not in log
    assert "7\n# fork 1\n2\n6\n6\n" in log
    assert "960\n" in log


@pytest.mark.parametrize("engine", [1, 2])
def test_assembly_fixed_point(cli, engine, rom):
    source = (OUT / "kernel.s").read_text()
    reply = boot(cli, engine, "rebuild\n" + source + "shutdown\n")
    assert rom + "Kernel image assembled" in reply


@pytest.mark.parametrize("engine", range(3))
def test_date(cli, engine):
    before = time.strftime("%Y/%m/%d")
    log = boot(cli, engine, "date\nshutdown\n")
    found = re.search(r"\n(\d{4}/\d\d/\d\d) \d\d:\d\d:\d\d\n", log)
    assert found and before <= found[1] <= time.strftime("%Y/%m/%d")


def test_permissions(cli):
    script = "write secret hidden\nchmod 1 secret\nlogin 4\ncat secret\n"
    assert "Error." in boot(cli, 1, script).split("$ cat secret")[1]


def test_swap_and_file_boundaries(cli):
    script = "malloc 17\npoke 1 31 42\npeek 1 31\npeek 1 32\nwrite msg ok\nopen msg\nread 1 2\nclose 1\nread 1\n"
    log = boot(cli, 1, script)
    assert "42\n" in log and "ok\n# close 1" in log and log.count("Error.") == 2


@pytest.mark.parametrize("size", [32767, 32769])
def test_refuse_malformed_tape(cli, tmp_path, size):
    path = tmp_path / "bad.tap"
    data = b"x" * size
    path.write_bytes(data)
    with pytest.raises(subprocess.CalledProcessError) as exc:
        boot(cli, 1, "write a b\nshutdown\n", path)
    assert exc.value.returncode == 4
    assert path.read_bytes() == data


def test_free_inodes(cli):
    output = boot(cli, 1, "df\ntouch hello\ndf\nrm hello\ndf\nshutdown\n")
    rows = [line for line in output.splitlines() if line[:1].isdigit()]
    assert rows == ["53 0 0", "52 0 1", "53 0 2"]


@pytest.mark.skipif(not shutil.which("node"), reason="Needs Node")
def test_desktop_transition_budgets():
    subprocess.run(["node", "bench.cjs"], cwd=S, check=True, timeout=100)


def test_edit_and_history_three_engines(cli):
    # Cross the six-row viewport, backspace, then compare complete Screen commands.
    keys = "3one\ntwo\nthree\nfour\nfive\nsix\n\x7f"
    streams = [boot(cli, e, keys, mode=1, trace=True) for e in range(3)]
    assert streams[0] == streams[1] == streams[2]
    keys = "echo first\necho second\necho draft\x04\x04\x08\x08\nshutdown\n"
    values = [boot(cli, e, keys) for e in range(3)]
    assert values[0] == values[1] == values[2]
    assert "\ndraft\n" in values[0]


@pytest.mark.parametrize("engine", [1, 2])
def test_spindle_apps(cli, engine):
    log = boot(cli, engine, """write src 'int main(){int a=1;int i=1;while(i<=5){a=a*i;i=i+1;}if(a==120){return a;}else{return 7;}}'
app src fact
./fact
pkg add fact result
result
write broken 'int main(){return q+3;}'
app broken fact
./fact
write mixed 'int main(){clear(1);print(2);return 0;}'
app mixed wrong
write bug 'int main(){return 4/0;}'
app bug crash
./crash
free
shutdown
""")
    assert log.count("ACC 120") == 3
    assert log.count("Compile error near byte") == 2
    assert "Application fault" in log and "960\n" in log


@pytest.mark.parametrize("engine", [1, 2])
def test_app_jobs_and_persistence(cli, tmp_path, engine):
    disk = tmp_path / "jobs.tap"
    log = boot(cli, engine, """write s 'int main(){int a=73;int b=recv();print(a+b);return b;}'
app s receive
spawn receive
fork 1
swapout 1 saved
send 2 0
run 20
shutdown
""", disk)
    assert "\n73\n" in log and "Error." not in log
    log = boot(cli, engine, "swapin saved\nsend 1 4\nrun 20\nfree\nshutdown\n", disk)
    assert "\n77\n" in log and "960\n" in log
    log = boot(cli, engine, "write receive changed\nswapin saved\nshutdown\n", disk)
    assert "Error." in log


def test_recover_and_move(cli, tmp_path):
    disk = tmp_path / "files.tap"
    boot(cli, 1, "mkdir work\nwrite draft hello\nmv draft work/note\nrm work/note\nshutdown\n", disk)
    log = boot(cli, 2, "trash\nrecover 12\ncat work/note\nmv work work/loop\nshutdown\n", disk)
    assert "12 note 5" in log and "Restored" in log and "\nhello\n" in log and "Error." in log
    log = boot(cli, 1, "rm work/note\nwrite work/note new\nrecover 12\ncat work/note\ncompact\ntrash\nshutdown\n", disk)
    assert "Error." in log and "\nnew\n" in log and "# trash\n# shutdown" in log
