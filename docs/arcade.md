# STRAND-15 Arcade

Open [the arcade](../site/arcade.html) from the homepage. The game links have their own fragments, so you can bookmark `arcade.html#sunrift`, `#maze`, `#snake` or `#life`. Each game keeps one session per engine until the page closes. A new resolution restarts that Sunrift session.

- **3D Maze** uses the left and right arrows to turn and the up arrow to walk. The small map reads the player and walls from RAM.
- **Sunrift** starts in Fast CPU mode. W, A, S and D move, Q and E turn, R and F tilt, and I and K fly vertically. Mine with M and place with P or use left and right click. Select material with 1–4. Collect three sunstones. Try 25 × 15 on the tape simulator before increasing resolution.
- **Snake** takes one step per arrow key. Play continues in the last direction. The snake grows when it eats pink fruit. A collision ends the game.
- **Conway’s Life** lets you toggle cells by clicking, start with a glider or draw after clearing. The outer border stays dead. A step applies B3/S23 simultaneously to all cells.

## Execution

The assembler supplies the same initial word to either runner for a given game, size and seed. Both pause on empty input. Each command feeds one word and advances to the next input or halt. The page only schedules turns, reads the display, and provides controls and diagnostics. Play supplies neutral commands at intervals. Game state and rules live in the programs.

The tape engine in `site/engine.js` uses all 2,044 transition rules. Four busy memory states have specialised dispatch. The engine checks the read, write and motion patterns at startup and the stationary heads at entry. Each step still reads a symbol, applies a rule, moves the head by at most one and consumes one transition. The generic dispatcher handles other states, tape growth and explicit state stops. The optional counters attribute each move to its source state's CPU unit.

Fast CPU in `site/cpu.js` decodes instructions, handles the code loader, and uses sparse storage for RAM and the binary data tape. It uses BigInt above 26 bits to preserve exact products. Fast CPU reports no tape costs. Elapsed time measures active execution, excluding rendering and pauses. The instruction count excludes the pending input instruction. The tape runner has already fetched it.

## Frame format

The original maze prints 16 lines of 32 characters and a blank line. The browser applies the original character palette. The other programs write one RGB565 word per pixel, row by row, red in the high five bits. The browser expands those channels to screen colours, scales the image and adds controls, the grid or the sight. The following words complete the frame.

| Program | Initial input | Pixels | Following words |
| --- | --- | --- | --- |
| Snake | none | 16 × 12 | score, outcome, heading |
| Life | none | 16 × 12 | generation, population |
| Sunrift | 36, seed, scale | 25 × 15, 49 × 29, 105 × 61 or 209 × 121 for scales 1–4 | x, y, z, yaw, tilt, material, collected, target, action |

For example, `strand15 run programs/sunrift.c --input "36 0 1 109"` prints the first frame and the result of mining. The standalone ASCII and surface packet modes are also available in the source.

## Checking changes

Run `python scripts/build_site.py` with the project installed, then `pytest -q` and `node scripts/check_arcade.cjs`. The Node check compares complete output streams and instruction totals at input boundaries. It also verifies that the unit counters sum to the actual move count. Opening benchmarks use seed zero and the smallest Sunrift resolution.
