# STRAND-15 Arcade

The arcade is a section of [the website](../site/index.html). `#city`, `#canyon`, `#trench`, `#rally`, `#tunnel`, `#marble`, `#maze`, `#sunrift`, `#snake`, `#race`, `#rogue` and `#chess` link straight to a game. Each game keeps one session per engine until the page closes. The slider looks back through its frames, and a new key goes on from the last one. A new resolution restarts that Sunrift session.

- **Grand Tape Auto VI** is an open city: 16 × 16 blocks of streets, a beach, a swamp and an island. It is a parody, with its own story, names and pictures. Al and Ada have eight jobs, and after them the deliveries go on for ever. E gets in and out of cars, police cars and boats. Space shoots, or robs the shop or bank next to you on foot, and pays double if both are there. Q changes to the other partner, and the police lose one of six stars. F slows everyone else down for a while. A garage resprays a car and ends the search, and a hospital block heals.
- **Canyon Run** moves by itself, like the four after it. Hold the arrow keys to steer the glider between the pillars, over and under the bridges, and through the yellow rings.
- **Star Trench** adds Space to fire. Turrets are worth 10. A golden port ends each level: hit it for 50 and a full shield.
- **Night Rally** is a race to the next checkpoint before the time runs out. Each one adds time, and less of it later on.
- **Tunnel Rush** has two keys, left and right, which take the ship round the wall to the gap in each gate.
- **Marble Drop** steers with left and right and jumps with up or Space. Golden tiles are worth 5, and there are three marbles.
- **3D Maze** uses the left and right arrows to turn and the up and down arrows to walk. Collect three gems, then reach the exit. Each level is a new random maze, and N skips to another. The small map reads the walls, gems and exit from RAM.
- **Sunrift** starts in Fast CPU mode. W, A, S and D move, Q and E turn, R and F tilt, and I and K fly vertically. Mine with M and place with P or use left and right click. Select material with 1–4. Collect three sunstones. Try 25 × 15 on the tape simulator before increasing resolution.
- **Snake** takes one step per arrow key, or moves by itself after Play. Every fifth fruit starts a level: the pace rises, a rock lands and a bonus worth three appears for 30 turns. Enter starts a new game and keeps the best score.
- **Drift Circuit** advances a turn per key, or keeps rolling after Play. The left and right arrows steer, and up and down change the speed. A crash costs one of four hull points. Clear 96 segments. A perfect run takes 26 turns.
- **Lantern Deep** has three floors with goblins that pursue you, potions and gold. Walk into a goblin to strike it.
- **Pocket chess** takes two clicks, or a move such as `e2e4`. The computer looks one move ahead. It handles check, mate, stalemate, castling, en passant, promotion and an automatic fifty-move draw. Repetition and insufficient material are not adjudicated. It starts on Fast CPU.

## Execution

The assembler supplies the same initial word to either runner for a given game, size and seed. Both pause on empty input. Each command feeds one word and advances to the next input or halt. The page only schedules turns, reads the display, and provides controls and diagnostics. Play supplies neutral commands at intervals. Game state and rules live in the programs.

The tape engine in `site/engine.js` uses all 2,044 transition rules. Four busy memory states have specialised dispatch. For the others, the engine remembers which rule follows each rule for the symbols that the moved heads read next. Long walks along RAM have a loop of their own. The engine checks the read, write and motion patterns at startup and the stationary heads at entry. Each step still reads a symbol, applies a rule, moves the head by at most one and consumes one transition. The generic dispatcher handles other states, tape growth and explicit state stops. The optional counters attribute each move to its source state's CPU unit.

Fast CPU in `site/cpu.js` decodes instructions, handles the code loader, and uses sparse storage for RAM and the binary data tape. It uses BigInt above 26 bits to preserve exact products. Fast CPU reports no tape costs. Elapsed time measures active execution, excluding rendering and pauses. The instruction count excludes the pending input instruction. The tape runner has already fetched it.

## Frame format

Snake and Lantern Deep use the commands and the keys of [the screen and the keyboard](screen.md), so the same machine words can be played in AutomataStudio too. Snake draws a picture, and Lantern Deep writes a page of text, which this page draws as a cave. The others still have formats of their own.

Canyon Run to Sunrift write one RGB565 word per pixel, row by row (the canyon, the trench and the maze go column by column), red in the high five bits. The browser expands those channels to screen colours, scales the image and adds controls, the grid or the sight. The following words complete the frame.

| Program | Initial input | Pixels | Following words |
| --- | --- | --- | --- |
| Canyon Run, Star Trench | none | 40 × 30 | score, best, shield, level, event, over |
| Night Rally | none | 40 × 30 | score, best, time, level, event, over, speed |
| Tunnel Rush | none | 40 × 30 | score, best, shield, level, event, over |
| Marble Drop | none | 40 × 30 | score, best, marbles, level, event, over |
| 3D Maze | seed | 40 × 32 | x, y, heading, gems, event, level |
| Sunrift | 36, seed, scale | 25 × 15, 49 × 29, 105 × 61 or 209 × 121 for scales 1–4 | x, y, z, yaw, tilt, material, collected, target, action |

The first six take one number per frame, the sum of the keys held: 1 left, 2 right, 4 up, 8 down and 16 for fire or jump. 0 goes on without a key, and 32 starts a new game. The city adds 64 to get in or out, 128 to change places and 256 for focus.

Drift Circuit and Pocket chess write bare letters: a board, and then lines about the turn. A form feed begins a new board. The page draws the letters as a road or a chessboard. A message with no board, such as `Illegal move`, goes under the last one.

For example, `strand15 run programs/sunrift.c --input "36 0 1 109"` prints the first frame and the result of mining. The standalone ASCII and surface packet modes are also available in the source.

## Keeping frames cheap

Walking along RAM and calling functions cost the most moves, so the games avoid both. Snake draws only the squares that changed, about 160,000 moves a turn; sending the whole board took over a million. Each snake square on its board also holds the way to the next. The maze lets the carry say when a ray enters a new cell, looks at the map only then, and draws each column as runs of one colour.

The city could not work out its picture fast enough: a first version took 14 million moves a frame. So it is made for a picture chip, like the games of the eighties, and the page is that chip. The first frame has all its pictures, as rectangles, which `scripts/draw_city.py` turns into tables, then the map and the palette. After that, a frame has only the place of the view, the 12 blocks in it, and the place, picture and colour of whatever moves, about 80 words. The page puts them together. The comment at the top of `programs/city.c` has the order. A usual frame takes about 1.5 million moves, 25 to 30 ms in Node on a laptop. Calls and long jumps cost the most there, so all that happens in every frame is in one loop at the end of the program.

The five 3D ones that move by themselves send 1,200 pixels in about 2 to 4.5 million moves. They work out the few edges in a row or column first and then send runs of one colour, because sending a constant is cheap. In Node on a laptop, a frame takes about 60 to 80 ms on the tapes, and about 105 ms in Tunnel Rush. The page never goes above 20 frames a second.

## Checking changes

Run `python scripts/build_site.py` with the project installed, then `pytest -q` and `node scripts/check_arcade.cjs`. The Node check compares complete output streams and instruction totals at input boundaries. `node scripts/play_city.cjs` plays the story of the city to its end. The first check also verifies that the unit counters sum to the actual move count. Opening benchmarks use seed zero and the smallest Sunrift resolution.
