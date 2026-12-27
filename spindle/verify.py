"""Run demanding mixed workloads and compare terminal bytes and raw disks."""

import re
import subprocess
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CASES = {
    "app": """write src 'int main(){int i=1;int a=1;while(i<=5){a=a*i;i=i+1;}if(a==120){print(a);}else{print(2);}return a;}'
app src demo
./demo
shutdown
""",
    "mail": """write s 'int main(){int a=73;int b=recv();print(a+b);return b;}'
app s receive
spawn receive
ps
fork 1
swapout 1 saved
send 2 0
swapin saved
ps
send 1 4
run 20
ps
shutdown
""",
    "pipeline": """mkdir d
echo hello | upper > d/msg
open d/msg
read 1 3
seek 1 0
fwrite 1 yo
cat d/msg
close 1
write aa 22223
pack aa r
unpack r k
diff aa k
compact
shutdown
""",
    "tools": """write src 'int main(){int a=7;return 6*a;}'
cc src app
pkg add app answer
pkg list
answer
commit src first
write src 1 2 +
checkout first src
cat src
write busy 9[.-]
spawn busy
swapout 1 saved
ps
swapin saved
fork 1
ps
run 90
edit basicfile
let a 3
print a
sub a 1
goto a 2
end
.
basic basicfile
shutdown
""",
    "JIT": """write bf1 '++++++++[>++++++++<-]>+.'
bf bf1
alias l ls
l b*
malloc 17
poke 1 31 42
peek 1 31
release 1
lisp (+ 2 (* 5 8))
forth 5 dup * 17 +
shutdown
""",
}


def execute(root, name, script, engine):
    tape = root / f"{name}-{engine}.tap"
    start = time.perf_counter()
    p = subprocess.run([ROOT / "out/spindle", str(engine), "0", tape], input=script.encode(), capture_output=True, check=True, timeout=180)
    elapsed = time.perf_counter() - start
    if b"Error." in p.stdout:
        raise AssertionError(p.stdout)
    if engine == 0:
        print(name, p.stderr.decode().strip(), f"{elapsed:.3f}s", flush=True)
    counts = re.match(rb"(\d+) moves, (\d+) instructions, status (\d+)", p.stderr)
    return p.stdout, tape.read_bytes(), int(counts[2])


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as directory:
        for case, commands in CASES.items():
            actual, fast, native = (execute(Path(directory), case, commands, mode) for mode in range(3))
            assert actual == fast, case
            assert actual[:2] == native[:2], case
        print("All transcripts and all sets of disk images match.")
