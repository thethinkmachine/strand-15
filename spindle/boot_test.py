"""Boot every release menu choice under QEMU, using private copies of the FAT image."""

import os
import shutil
import subprocess
import tempfile
import time
from pathlib import Path

BASE = Path(__file__).resolve().parent
OUT = BASE / "out"
FW = Path(os.getenv("OVMF", "/usr/share/OVMF"))
QEMU = os.getenv("QEMU", "qemu-system-x86_64")


def exercise(d, choice):
    nv = d / "vars.fd"
    image = d / "test.img"
    serial = d / "console"
    shot = d / "screen.ppm"
    shutil.copyfile(FW / "OVMF_VARS_4M.fd", nv)
    extra = ["-L", os.environ["QEMU_DATA"]] if "QEMU_DATA" in os.environ else []
    cmd = [
        QEMU,
        "-machine",
        "q35",
        "-m",
        "256M",
        *extra,
        "-drive",
        f"if=pflash,format=raw,readonly=on,file={FW}/OVMF_CODE_4M.fd",
        "-drive",
        f"if=pflash,format=raw,file={nv}",
        "-drive",
        f"format=raw,file={image}",
        "-display",
        "none",
        "-monitor",
        "stdio",
        "-serial",
        f"file:{serial}",
        "-net",
        "none",
    ]
    serial.write_bytes(b"")
    with subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL) as proc:

        def send(line):
            proc.stdin.write((line + "\n").encode())
            proc.stdin.flush()

        def waitfor(marker, timeout=150):
            end = time.monotonic() + timeout
            while marker not in serial.read_bytes() and proc.poll() is None and time.monotonic() < end:
                time.sleep(0.1)
            assert marker in serial.read_bytes(), (choice, marker, serial.read_bytes()[-400:])

        def type_line(text):
            for ch in text + "\n":
                send("sendkey " + {" ": "spc", "*": "shift-8", "\n": "ret"}.get(ch, ch))
                time.sleep(0.13)

        try:
            waitfor(b"Recovery shell (skip startup)")
            if choice == 7:
                waitfor(b"Boot verified REBUILT.S15")
            send(f"sendkey {choice}")
            waitfor(b"SPINDLE 2")
            if choice in (2, 4, 6):
                for _ in range(70):
                    time.sleep(1)
                    send("screendump " + str(shot))
                    time.sleep(0.15)
                    if shot.exists() and shot.read_bytes().count(bytes.fromhex("ffbc22")) > 1000:
                        break
                else:
                    raise AssertionError("No rendered desktop")
            else:
                waitfor(b"# ")
                if choice == 8:
                    waitfor(b"Recovery shell\r")
                type_line("calc 6 * 7")
                waitfor(b"42\r")
                if choice == 5:
                    type_line("write proof durable")
                    time.sleep(0.5)
                    type_line("rebuild")
                    waitfor(b"Saved REBUILT.S15")
                if choice == 7:
                    type_line("cat proof")
                    waitfor(b"durable")
                send("screendump " + str(shot))
                time.sleep(0.5)
            shutil.copyfile(shot, OUT / f"boot-{choice}.ppm")
            print("Boot passed", choice, flush=True)
        finally:
            if proc.poll() is None:
                send("quit")
                proc.wait(timeout=10)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        directory = Path(tmp)
        shutil.copyfile(OUT / "Spindle.img", directory / "test.img")
        for option in (1, 2, 3, 4, 6, 8, 5, 7):
            exercise(directory, option)
        for option in (4, 6):
            assert (OUT / f"boot-{option}.ppm").read_bytes() == (OUT / "boot-2.ppm").read_bytes()
        print("All desktop screenshots match")
