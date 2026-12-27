# Spindle 3 for STRAND-15

STRAND/UX is the text system. STRAND/OS is the graphical system. They boot the same 16-bit kernel and share its files, jobs and program loader. [The website](https://thethinkmachine.github.io/strand-15/#os) boots them in a section of its own. It also works from a local copy of `site/index.html`, or from the standalone HTML. No server or installation is needed.

## Open in AutomataStudio

Use an AutomataStudio build supporting the 4.1 Screen and live input features. Open the machine first: it is the button **1. Machine .automasm** on the website, or `strand15 image --screen -o strand15-screen.automasm`. The file in `machine` has no screen yet, because AutomataStudio 4.0 cannot open one that does. In that same machine tab, use Open again for the website’s `spindle.word`. Select **Play** in Run. The first timed read sends zero. With this build, the 160 × 120 desktop is waiting for input at transition 6,097,783. The mouse and keyboard work inside Screen.

To make the kit after building the site and kernel, run `PYTHONPATH=. python scripts/studio_kit.py` from the repository root. Extract `spindle/out/STRAND-15-AS41.zip`. The same machine also runs the twelve game words in Arcade. Opening another word ends the current run.

## First five minutes

1. The desktop boots on the 15-tape machine, with the tapes next to the screen. Close the About window with Esc or its X. Open Notes, type a message and click Save. Open the Shell icon and enter `cat memo`. Type `startx` to return to the desktop within the same session.
2. Choose **STRAND/UX** and try the script below one line at a time. The prompt starts in /home. Up and Down browse complete commands in a 1,024-character history. Down past the newest restores your draft. Tab completes a local filename. Shift+Tab leaves the screen. The buttons under the shell's description type a script on a temporary tape.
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

## Write an application

Choose **Build Pulse** on the website. It starts with a blank temporary tape, types [the source](../spindle/examples/pulse.s3), runs the guest compiler and opens the result. Click across the window to move the slider. The number at the right is the last input code. A mouse press is 130. Close it with Esc, open Files and click the entry marked `>PULSE` to run another copy. The STRAND/UX shell can do the same thing from scratch.

```sh
write s 'int main(){int a=2;while(1){clear(a);a=wait()&15;}return 0;}'
app s colour
disasm colour
./colour
```

Type letters to change the background. Each window owns its data and a 106 × 58 drawing area. To install it under /bin, open Shell, run `pkg add colour tint`, then type `tint`. In Code Studio, type just the C source above and click Build + Run. The editor accepts up to 100 characters and tries the smaller native compiler first. For longer programs use the shell with `write` or `edit`.

`app` accepts a small unsigned 16-bit C dialect. Use `int main(){...}`, single lowercase variable names with initializers, assignment, braces, `while`, `if`, `else` and `return`. Expressions support arithmetic, bitwise operations, comparisons, unary minus and logical negation. Arithmetic wraps at 65,536. Division by zero faults the program. Use single quotes for source containing shell operators.

| Interface | Meaning |
| --- | --- |
| `clear(ink)`, `box(x,y,w,h,ink)`, `number(x,y,n,ink)` | Redraw the canvas on each event. Use colours 0 through 15. Boxes clip at the edge. Numbers need room for five digits. |
| `wait()`, `mousex()`, `mousey()` | Suspend until a key or click arrives. Read coordinates relative to the canvas. The desktop reserves navigation and window controls. |
| `out(c)`, `print(n)`, `sleep(n)`, `recv()` | Console programs can emit a character or a line of digits, sleep for scheduler ticks or block for one message. |
| `send(pid,n)`, `ticks()` | Write one mailbox value, including zero, or read the process instruction counter. A new message replaces the previous unread value. |

The existing `cc` path emits S1X records for the native loader. The new [application compiler](../spindle/appcc.s15) emits S3X console or W3X graphics records. The [runtime](../spindle/process.s15) is part of the kernel. On the tape engine the CPU executes both compiler and interpreter through the machine rules. The host supplies device input and paints Screen commands.

Source files fit in 255 bytes. Executables have a three-byte header followed by up to 84 three-byte instructions, including an implicit return of zero. The compiler limits statement nesting to 8 and expression recursion to 13. Each process has 26 local words and 38 stack words. Console launches run for up to 512 instructions before yielding. Window programs must return or reach another wait within 256 instructions per event. An overrun produces an application fault. Console-only calls cannot be mixed with graphics.

### Control jobs

```sh
write src 'int main(){int a=73;int b=recv();print(a+b);return b;}'
app src receiver
spawn receiver
fork 1
swapout 1 saved
send 2 0
run 20
swapin saved
send 1 4
run 20
```

On a fresh tape the two processes print 73 and 77. The second inherits the first's local variables. The original resumes from tape with its stack, mailbox, priority and sleep or wait state. Keep the original executable unchanged. Use `debug receiver` or `profile receiver` for a bounded run. Windows share the 15 process slots but cannot be forked or swapped. Closing them releases their slots.

Click **Tasks** and select a row to pause, run, single-step or end a console job. Confirm termination with **End Task**. A job blocked on receive needs a message. Choose **Show Window** for a graphical process. The monitor is a snapshot. Click Refresh or reopen Tasks to update it.

### Keep a layout, recover a file or replay a session

* **Menu → Preferences → Save Layout** stores the title colour and built-in window positions in a user-specific file such as `/home/.desk000`. The first desktop entry after a restart reads it. Save open documents separately.
* **Files** shows an X beside a writable regular file. Click it and confirm deletion. Click **Bin**, then click a name to restore it in that folder. From the shell run `trash` and then `recover 11` with the listed inode number. Recovery needs room in the journal, an existing writable parent and an unused name. Compaction or reuse of the slot discards the deleted file. Deletion is not secure erasure.
* **Bookmark** remembers the current point until the page is closed or reloaded. **Return to bookmark** and **Open session** replay inputs on a temporary copy with the cable disconnected. Choose **Save session** at Ready to download the starting tape and device inputs, including typed text. Treat these files as private and executable. Load only trusted recordings from the same ROM build. Sessions support up to 50,000 events and 5 MB. Nested and streamed assembler runs are excluded. Replay runs the machine again, so a long session can take time.

## Where the work happens

* **15-tape machine** runs the CPU transition rules compiled by [build.py](../spindle/build.py) from the repository's machine definition. [runner.c](../spindle/runner.c) advances one rule per step. It specializes the dispatch and drops symbol tests proved constant across all incoming edges. There are no instruction substitutions or bulk head moves. The input device pauses on an empty read and resumes with the next word. Consumed input and output stream prefixes can be recycled between slices. Tapes have finite host allocations.
* **Fast CPU** runs the same ROM at instruction level. The browser uses the site's JavaScript CPU and the command-line and firmware versions use [fast.h](../spindle/fast.h). Use this for compiling, compacting a full tape and nested execution.
* **Native** compiles the shared kernel source for x86-64. It is available in the Linux and UEFI builds. It does not run the kernel through STRAND-15. Loaded S15X programs still use a guest execution engine. Native kernel operations have no STRAND instruction or transition count.

The kernel draws with the commands of [the screen standard](screen.md), and takes its keys and its mouse. Each window, letter and label is a shape, so moving a window only places it again. The platform supplies the display, keyboard, pointer, clock, timer and storage devices. Window policy, editing, shell parsing, compilation, scheduling and tape layout execute inside the kernel. The browser adds a tone device and an optional same-origin message channel.

What a screen does not have goes through commands of Spindle's own: 1000 saves the tape, 1001 restarts, 1002 sends a message, 1003 to 1005 are for the assembler, 1006 starts the inner machine, 1007 is a note and 1008 asks for the time. A platform that has them says so with its first word, 256 for the shell, 257 for the desktop or 258 for recovery. Anything else, or nothing, starts the desktop with only a screen and a keyboard. That is how the same machine word runs in AutomataStudio. The two numbered download buttons on the website save the machine and OS word separately. There the date stays at 1 January 2026, and nothing is kept once the run ends.

### Switching windows

**Try windows** types and clicks through a demo on a fresh temporary tape. It restarts the session, so save any work first. Click **SPINDLE** in the top bar to cycle through open windows, including minimized ones. Click an exposed part of a window to raise it. The minus button minimizes it, and X closes it. A reader that sends Tab to the desktop can also cycle windows that way. The website reserves desktop Tab for browser focus. Built-in applications have one window each. Compiled window programs can have several instances. Notes holds up to 125 characters.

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
| Files | TapeFS, paths, directories, inode links, metadata, journal, file recovery, compaction, file handles | 32,768-byte image, 53 additional entries, 15-character names, 255-byte files |
| Memory | First-fit allocation, zeroed allocation, release, peek, poke and heap map | 1,024-word pool in 16-word units |
| Jobs | 15 slots, priorities, blocking mailbox, sleep, signals via commands, fork, swap and wait | Managed programs with 64 private words apiece. Foreground machine code is trusted |
| Accounts | Numeric identities, ownership and public read, write and execute bits | No password authentication or hostile-user isolation |
| Shell | Pipelines, redirection, scripts, aliases, variables, editor, history and filters | 255-character command lines and bounded buffers. No POSIX compatibility |
| Programming | S15X assembler, loader, disassembler, debugger, profiler, linker, tiny C, S3X, W3X and postfix compilers, Brainfuck JIT, BASIC, Forth and Lisp subsets | Small teaching languages. No full C standard library or optimizing linker |
| Software management | Install programs under /bin, inspect packages, save and restore revisions | Local files only. No remote dependency resolver |
| Desktop | 160 × 120 pixels, 16 colors, menus, stacked application windows, focus, dragging, minimizing and closing | Built-in window manager and applications. No general third-party widget toolkit |
| Applications | Files, Notes, Paint, viewer, spreadsheet, calendar, clock, contacts, tasks, settings, Code Studio, chess, games, XOR, plots and Mandelbrot | Small fixed workspaces. Audio requires a browser |
| Communications and inspection | Virtual cable, bookmarks, portable session replay, live heads and counters, nested STRAND-15 interpreter | Browser features. Same-origin messages only, no TCP/IP stack |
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

Run `node spindle/check.cjs --full` and `node spindle/bench.cjs` from the repository root. The former compares the table machine's state, transition count, all 15 head positions and output against the compiled simulator at each input boundary in the first five tests. Extended cases compare CPU output and final data tape contents. The screen-only script includes X, 3, Up and a release after boot. A waiting machine has entered one more input instruction than the number completed.

| Run | Completed instructions | TM transitions |
| --- | ---: | ---: |
| Shell ready | 523 | 1,798,524 |
| Desktop ready | 17,172 | 6,095,295 |
| Screen-only boot and four inputs | 19,365 | 11,220,000 |
| Boot and calculate 6 × 7 | 3,209 | 9,724,050 |
| Edit, switch windows and draw with screen-only input | 29,074 | 26,631,399 |
| Write, read and shut down | 10,533 | 45,329,100 |
| Remount and read | 7,557 | 32,058,721 |
| Compile and execute the small C example | 29,689 | 172,638,394 |

[bench.cjs](../spindle/bench.cjs) replays the same keys and pointer coordinates on the compiled 15-tape machine. It checks 22 desktop frames plus five steps that build and use Pulse, enforcing a transition budget for each. Three boot frames have new digests for the Spindle 3 badge. The other 19 desktop digests match the original release. Each desktop trace starts with a blank volume. An open includes press and release. The long note starts with two letters followed by 98 more. The drag measurement starts after pressing its title bar. To repeat the old numbers, pass the path to the original `site/spindle-data.js` as an argument.

| Action | d22e1db | Spindle 2 performance build | Spindle 3 |
| --- | ---: | ---: | ---: |
| Boot with just the screen and keys | 10,795,536 | 7,143,549 | 6,097,783 |
| Move pointer with the keyboard | 445,871 | 155,828 | 163,699 |
| Open Notes | 20,162,141 | 3,869,646 | 4,349,708 |
| First letter | 3,117,741 | 290,459 | 312,517 |
| Second letter | 501,412 | 290,259 | 312,330 |
| Type 98 more | 193,676,969 | 27,524,165 | 29,686,188 |
| Press the title bar | 2,198,210 | 157,420 | 168,948 |
| First drag | 34,181,688 | 208,660 | 222,000 |
| Next drag | 2,180,769 | 208,660 | 222,000 |
| Backspace | 32,350,426 | 231,408 | 247,237 |
| New line | 32,931,094 | 269,763 | 291,727 |
| Open Paint | 20,422,202 | 3,606,234 | 4,013,138 |
| Extend a stroke | 3,214,280 | 335,833 | 357,476 |
| Cross a Paint tile | 5,646,184 | 626,268 | 663,151 |
| Open Calculator | 34,674,158 | 2,738,609 | 3,046,745 |
| Enter a digit | 29,589,882 | 1,383,228 | 1,511,568 |

With an empty tape, desktop boot fell from 7,141,060 to 6,095,295 transitions. Several common interactions cost more than on the preceding performance branch, including typing and dragging. The original website release is in the first column. The intervening performance branch is 5eabfa4.

| Pulse on the tape machine | Transitions |
| --- | ---: |
| Type source and write the file | 334,770,905 |
| Compile it | 613,875,159 |
| Launch the window | 102,799,542 |
| First click | 12,406,327 |
| Second click | 12,405,447 |

The RAM head stays where it was last used. [layout.py](../spindle/layout.py) keeps related variables close to the call frames and places frequently called routines near the start of the program. A function reached by a single call can use a relative branch back to the one possible return site. The output is ordinary STRAND-15 assembly. The simulator still executes every transition.

Notes retains a separate shape for each character and the caret. The viewport scrolls after six rows and rebuilds on scrolling or replacing the document. Paint tracks occupied squares in ten-pixel groups. Calculator keys and fixed shape positions are expanded into Screen commands at build time. TapeFS tracks the highest allocated or replayed inode to bound scans. The C front end stages the source close to the parser. Costs vary with file contents, visible windows, scroll position and painted pixels. Wall time also depends on the simulator and host.

[check_desktop.cjs](../spindle/check_desktop.cjs) uses the desktop with a mouse and keyboard and checks that no application loses a file. [verify.py](../spindle/verify.py) exercises longer scripts and compares the terminal output and complete tape files across the three engines. [boot_test.py](../spindle/boot_test.py) boots every firmware menu choice on a copy of the disk, compares the three framebuffer captures and checks that option 7 can read the file written under option 5.

For optional browser timings, run `python spindle/latency.py site` with Playwright and Chromium installed. Pass two site directories to compare builds. It measures synthetic dispatch through the first animation frame that observes Ready. Physical input and display latency are outside the measurement.

For the optional two-tab browser test, install Playwright and Chromium, then run `python spindle/browser_test.py`. Set CHROMIUM to a Chromium executable if needed. The test serves the checked-in site files inside the browser context.
