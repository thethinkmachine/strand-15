# Spindle 2 for STRAND-15

STRAND/UX is the text system. STRAND/OS is the graphical system. They boot the same 16-bit kernel and share its files, jobs and program loader. [The website](https://thethinkmachine.github.io/strand-15/#os) boots them in a section of its own. It also works from a local copy of `site/index.html`, or from the standalone HTML. No server or installation is needed.

## First five minutes

1. The desktop boots on the 15-tape machine, with the tapes next to the screen. Close the About window with Esc or its X. Open Notes, type a message and click Save. Open the Shell icon and enter `cat memo`. Type `startx` to return to the desktop within the same session.
2. Choose **STRAND/UX** and try the script below one line at a time. The prompt starts in /home. Up recalls the last line and Tab completes a local filename. Shift+Tab leaves the screen. The buttons under the shell's description type a script on a temporary tape.
3. Set **Run on** to Fast CPU. This reboots the system with the current tape, and no tapes move. Try `cat demo/msg` again. The move counter measures work performed by the tape engine only.
4. **Tape drive, replay and other tools** has the rest. Export the tape before starting a script, mounting another image or closing a temporary session. Mount, Undo since boot, replay, the rebuild and the guest use temporary media. **Saved tape** returns to the browser's stored copy. Browser storage can be unavailable, especially on local file URLs.

```sh
mkdir demo
echo hello from strand | upper > demo/msg
cat demo/msg
write src 'int main(){int a=7;return 6*a;}'
cc src app
disasm app
./app
pkg add app answer
answer
```

The last command searches /bin and prints 42. Try `help` for the command index. Use single quotes around program text containing shell operators.

## Where the work happens

* **15-tape machine** runs the CPU transition rules compiled by [build.py](../spindle/build.py) from the repository's machine definition. [runner.c](../spindle/runner.c) advances one rule per step. It specializes the dispatch and drops symbol tests proved constant across all incoming edges. There are no instruction substitutions or bulk head moves. The input device pauses on an empty read and resumes with the next word. Consumed input and output stream prefixes can be recycled between slices. Tapes have finite host allocations.
* **Fast CPU** runs the same ROM at instruction level. The browser uses the site's JavaScript CPU and the command-line and firmware versions use [fast.h](../spindle/fast.h). Use this for compiling, compacting a full tape and nested execution.
* **Native** compiles the shared kernel source for x86-64. It is available in the Linux and UEFI builds. It does not run the kernel through STRAND-15. Loaded S15X programs still use a guest execution engine. Native kernel operations have no STRAND instruction or transition count.

The kernel draws with the commands of [the screen standard](screen.md), and takes its keys and its mouse. Each window, letter and label is a shape, so moving a window only places it again. The platform supplies the display, keyboard, pointer, clock, timer and storage devices. Window policy, editing, shell parsing, compilation, scheduling and tape layout execute inside the kernel. The browser adds a tone device and an optional same-origin message channel.

What a screen does not have goes through commands of Spindle's own: 1000 saves the tape, 1001 restarts, 1002 sends a message, 1003 to 1005 are for the assembler, 1006 starts the inner machine, 1007 is a note and 1008 asks for the time. A platform that has them says so with its first word, 256 for the shell, 257 for the desktop or 258 for recovery. Anything else, or nothing, starts the desktop with only a screen and a keyboard. That is how the same machine word runs in AutomataStudio. **Download .word** on the website saves that word as a file. There the date stays at 1 January 2026, and nothing is kept once the run ends.

### With the keys alone

The arrows move the pointer, faster the longer you hold them, and Space presses. Space again lets go of a window you are dragging. In Notes, Code Studio and Contacts, letters go into the text. Elsewhere T opens the shell, M the menu, 1 to 9 an application, and X or Esc closes the window.

## Boot the x86-64 image

The distribution contains **Spindle.img**, a writable 64 MiB FAT volume with EFI/BOOT/BOOTX64.EFI, SPINDLE.TAP and a reserved REBUILT.S15. Use a working copy. On Debian with QEMU and OVMF installed, run the following in the directory containing the image.

```sh
cp Spindle.img work.img
cp /usr/share/OVMF/OVMF_VARS_4M.fd vars.fd
qemu-system-x86_64 -machine q35 -m 256M -net none \
  -drive if=pflash,format=raw,readonly=on,file=/usr/share/OVMF/OVMF_CODE_4M.fd \
  -drive if=pflash,format=raw,file=vars.fd \
  -drive format=raw,file=work.img
```

| Engine | STRAND/UX | STRAND/OS |
| --- | --- | --- |
| 15 tapes | 1 | 2 |
| Fast CPU | 3 | 4 |
| Native | 5 | 6 |

Use the arrow keys and Space to point and click if firmware pointer input is unavailable. F10 leaves the session. Option 8 starts the recovery shell without the startup script. Option 7 appears after a verified rebuild.

For a boot experiment, select 5, enter `write proof durable`, then `rebuild`. Wait for the message confirming REBUILT.S15 was saved. Shut down with `shutdown`, restart QEMU with the same working disk and choose 7. Run `cat proof`. You are now reading a file created by native code from a reassembled kernel executing through the 15-tape machine.

The image boots directly under x86-64 UEFI and uses firmware Boot Services throughout its lifetime. It requires neither Linux nor Windows to run. It has no BIOS loader, Secure Boot signature or independent PC driver stack. Testing used QEMU with OVMF. Physical firmware compatibility is unverified. Keep experiments on copies in a VM. The firmware build links GNU-EFI. See its included copyright notice.

## Linux terminal

From the extracted package run `./spindle 1 0 my.tap`. Make the file executable with `chmod +x spindle` if extraction did not preserve permissions. The first argument selects 0 for tapes, 1 for Fast CPU or 2 for native. The second selects 0 for shell, 1 for graphical output or 2 for recovery. The optional final argument names a tape, created on first save. Without it, storage lasts for one process. Use the browser or UEFI for interactive graphics. Set TRACE=1 for raw output words, or SHOT=picture.ppm for a file with the last picture.

```sh
printf 'write note durable\nshutdown\n' | ./spindle 2 0 my.tap
printf 'cat note\nshutdown\n' | ./spindle 0 0 my.tap
```

## What works and where the limits are

| Area | Available in this build | Boundary |
| --- | --- | --- |
| Boot and recovery | Shared ROM, startup script, shell and desktop, recovery mount, x86 menu | Firmware services on x86 |
| Kernel and devices | Event loop, timer requests, text and graphics, clock and persistent tape | No privileged CPU mode, interrupts or MMU |
| Files | TapeFS, paths, directories, inode links, metadata, journal, compaction, file handles | 32,768-byte image, 53 additional entries, 15-character names, 255-byte files |
| Memory | First-fit allocation, zeroed allocation, release, peek, poke and heap map | 1,024-word pool in 16-word units |
| Jobs | 15 slots, priorities, blocking mailbox, sleep, signals via commands, fork, swap and wait | Managed programs with 64 private words apiece. Foreground machine code is trusted |
| Accounts | Numeric identities, ownership and public read, write and execute bits | No password authentication or hostile-user isolation |
| Shell | Pipelines, redirection, scripts, aliases, variables, editor, history and filters | 255-character command lines and bounded buffers. No POSIX compatibility |
| Programming | S15X assembler, loader, disassembler, debugger, profiler, linker, tiny C and postfix compilers, Brainfuck JIT, BASIC, Forth and Lisp subsets | Small teaching languages. No full C standard library or optimizing linker |
| Software management | Install programs under /bin, inspect packages, save and restore revisions | Local files only. No remote dependency resolver |
| Desktop | 160 × 120 pixels, 16 colors, menus, two visible windows, focus, dragging, minimizing and closing | Built-in window manager and applications. No general third-party widget toolkit |
| Applications | Files, Notes, Paint, viewer, spreadsheet, calendar, clock, contacts, tasks, settings, Code Studio, chess, games, XOR, plots and Mandelbrot | Small fixed workspaces. Audio requires a browser |
| Communications and inspection | Virtual cable, event replay, live heads and counters, nested STRAND-15 interpreter | Browser features. Same-origin messages only, no TCP/IP stack |
| Rebuilding | Resident assembler regenerates the kernel ROM from its resolved mnemonic listing | High-level kernel compilation and platform builds still require host tools |

### Files, jobs and programs

Notes opens `memo`, Paint opens `sketch` and Code Studio opens `main.c` from the current directory. If a note or source is too long for its window, or was deleted while open, saving uses a free name such as `memo1` or `main1.c`. Code Studio writes its program to `main`, and only ever replaces another program.

TapeFS appends an inode snapshot with an 8-bit checksum and commit bit. A damaged record stops replay and leaves the valid prefix available read-only. `fsck` reports mount state. Back up first. Root can use `compact` with no active jobs to rewrite the surviving tree. Compaction resets revision stamps and can invalidate swapped jobs. A trusted root-owned /etc/startup without public write permission runs on ordinary boots. Treat imported tapes and programs as executable input. Never store secrets on them.

Try `edit story`, type several lines, use `.p` to print and finish with a lone dot. Try `write busy 9[.-]`, `spawn busy`, `ps` and `run 90`. Each digit sets a cell, the dot prints it, the minus decrements it and brackets loop while nonzero. Jobs advance on shell commands and requested timer events. The terminal runner accepts deterministic command-driven scheduling. Use `stop 1`, `bg 1`, `fork 1`, `swapout 1 saved` or `swapin saved` while the corresponding job or image exists. Swap depends on the unchanged source file.

Try `write p LDA 6 MUL 7`, `as p num`, then `./num`. S15X uses a three-byte S1X header followed by instruction records with an opcode and little-endian operand. Try `commit p first`, edit p, then `checkout first p`. For a second language try `lisp (+ 2 (* 5 8))` or `forth 5 dup * 17 +`.

### Run the system inside itself

Choose **Rebuild itself**, which uses Fast CPU. The running assembler reads the resolved assembly, emits a new ROM and returns it to the platform for comparison. **Boot the rebuilt kernel** starts that ROM from temporary media. Changes to instruction lengths can invalidate resolved branches. The listing is under the other tools, where **Original kernel** restores it.

**Boot inside itself** loads a STRAND-15 interpreter on a 20-bit outer CPU. The interpreter runs the 16-bit kernel. Try `calc 6 * 7` inside the guest. This demonstration has a 500,000 guest-instruction budget. It is considerably slower than a normal boot. **Leave the inner machine** returns to the outer system.

To try messaging, use two tabs on the same HTTP origin. Start a fresh scratch tape in both, tick **Connect to this page in other tabs**, enter `chat hello` in one and `inbox` in the other. The inbox holds the latest message. Do not write concurrently to the same saved tape.

## Build and verify from source

Run these from the project root. Use Python 3.10+, GCC, Make, Node, pytest, Clang with the wasm32 backend and wasm-ld. Firmware additionally needs GNU-EFI, binutils and mtools. Boot tests need QEMU and OVMF. The firmware build creates a fresh output disk, so keep working data outside spindle/out.

```sh
make -C spindle all
make -C spindle check
make -C spindle full-test
make -C spindle boot-test
```

The generated files in spindle/out include kernel.c, kernel.asm, kernel.s, kernel.word, guest.word, tm.wasm, Spindle.html, spindle and, after the firmware build, Spindle.img. Regenerate site/spindle-data.js with `make -C spindle web` after a kernel, interpreter or simulator change.

### Reproducible performance checks

Counts below use a blank disk unless otherwise indicated. The first three cases compare the website machine's state, transition count, all 15 head positions and output against the compiled simulator at every input boundary. The extended cases compare CPU output and final data tape contents. A waiting machine has entered one more input instruction than the number completed.

| Run | Completed CPU instructions | TM transitions |
| --- | ---: | ---: |
| Shell ready | 521 | 1,641,972 |
| Desktop ready | 18,013 | 10,790,198 |
| Desktop ready, with only a screen and a keyboard | 19,941 | 28,581,032 |
| Boot and calculate 6 × 7 | 3,964 | 13,033,624 |
| Write, read and shut down | 14,298 | 82,009,531 |
| Remount and read | 10,184 | 64,487,400 |
| Compile and execute the small C example | 33,218 | 397,210,961 |

Tape travel dominates the cost. Boot initializes the root directory in tape order, what is read often sits near the start of the RAM tape, and windows are shapes that are placed rather than drawn again. This measures kernel work. Wall time also depends on the simulator and host.

| On the desktop | TM transitions |
| --- | ---: |
| Move the pointer | 660,000 |
| Type a letter in Notes | 500,000 |
| Drag a window one step | 2,180,000 |
| Draw in Paint, one step | 3,200,000 to 5,600,000 |
| Open Notes | 18,000,000 |

[check_desktop.cjs](../spindle/check_desktop.cjs) uses the desktop with a mouse and keyboard and checks that no application loses a file. [verify.py](../spindle/verify.py) exercises longer scripts and compares the terminal output and complete tape files across the three engines. [boot_test.py](../spindle/boot_test.py) boots every firmware menu choice on a copy of the disk, compares the three framebuffer captures and checks that option 7 can read the file written under option 5.

For the optional two-tab browser test, install Playwright and Chromium, then run `python spindle/browser_test.py`. Set CHROMIUM to a Chromium executable if needed. The test serves the checked-in site files inside the browser context.
