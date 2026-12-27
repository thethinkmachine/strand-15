# STRAND-15 Arcade

The arcade is a section of [the website](../site/index.html). `#city`, `#canyon`, `#trench`, `#rally`, `#tunnel`, `#marble`, `#maze`, `#sunrift`, `#snake`, `#race`, `#rogue` and `#chess` link straight to a game. Each game keeps one session per engine until the page closes. The slider looks back through its frames, and a new key goes on from the last one. A new resolution restarts that Sunrift session.

- **Grand Tape Auto VI** is an open city: 16 × 16 blocks of streets, a beach, a swamp and an island. It is a parody, with its own story, names and pictures. Al and Ada have eight jobs, and after them the deliveries go on for ever. E gets in and out of cars, police cars and boats. Space shoots, or robs the shop or bank next to you on foot, and pays double if both are there. Q changes to the other partner, and the police lose one of six stars. F slows everyone else down for a while, and F again ends it. A garage resprays a car and ends the search, and a hospital block heals.
- **Canyon Run** moves by itself, like the four after it. Hold the arrow keys to steer the glider between the pillars, over and under the bridges, and through the yellow rings. In all five, Enter starts again.
- **Star Trench** adds Space to fire. Turrets are worth 10. A golden port ends each level: hit it for 50 and a full shield.
- **Night Rally** is a race to the next checkpoint before the time runs out. Each one adds time, and less of it later on.
- **Tunnel Rush** has two keys, left and right, which take the ship round the wall to the gap in each gate.
- **Marble Drop** steers with left and right and jumps with up or Space. Golden tiles are worth 5, and there are three marbles.
- **3D Maze** uses the left and right arrows to turn and the up and down arrows to walk. Collect three gems, then reach the exit. Each level is a new random maze, and N skips to another. The small map reads the walls, gems and exit from RAM.
- **Sunrift** starts in Fast CPU mode. W, A, S and D move, Q and E turn, R and F tilt, and I and K fly vertically. Mine with M and place with P or use left and right click. Select material with 1–4. Collect three sunstones. Try 25 × 15 on the tape simulator before increasing resolution.
- **Snake** takes one step per arrow key, or moves by itself after Play. Every fifth fruit starts a level: the pace rises, a rock lands and a bonus worth three appears for 30 turns. Enter starts a new game and keeps the best score.
- **Drift Circuit** advances a turn per key, or keeps rolling after Play. The left and right arrows steer, and up and down change the speed. A crash costs one of four hull points. Clear 96 segments. A perfect run takes 26 turns.
- **Lantern Deep** has three floors with goblins that pursue you, potions and gold. Walk into a goblin to strike it.
- **Pocket chess** takes two clicks, or a move such as `e2e4` and then Enter. Enter alone lets the computer play. The computer looks one move ahead. It handles check, mate, stalemate, castling, en passant, promotion and an automatic fifty-move draw. Repetition and insufficient material are not adjudicated. It starts on Fast CPU.

## Execution

The assembler supplies the same initial word to either runner for a given game, and for Sunrift also a size and a seed. Both pause on empty input. The page only passes on keys, reads the screen, and provides controls and diagnostics. Game state and rules live in the programs. So does the pace: the page holds each picture for as long as the program asks.

The tape engine in `site/engine.js` uses all 2,044 transition rules. Four busy memory states have specialised dispatch. For the others, the engine remembers which rule follows each rule for the symbols that the moved heads read next. Long walks along RAM have a loop of their own. The engine checks the read, write and motion patterns at startup and the stationary heads at entry. Each step still reads a symbol, applies a rule, moves the head by at most one and consumes one transition. The generic dispatcher handles other states, tape growth and explicit state stops. The optional counters attribute each move to its source state's CPU unit.

Fast CPU in `site/cpu.js` decodes instructions, handles the code loader, and uses sparse storage for RAM and the binary data tape. It uses BigInt above 26 bits to preserve exact products. Fast CPU reports no tape costs. Elapsed time measures active execution, excluding rendering and pauses. The instruction count excludes the pending input instruction. The tape runner has already fetched it.

## The screen

Every game uses the commands and the keys of [the screen and the keyboard](screen.md). So one machine word plays here and in AutomataStudio, and there is only one copy of each program. `site/screen.js` reads what a game wrote.

| Game | Picture | How it is drawn |
| --- | --- | --- |
| Grand Tape Auto VI | 160 × 120 | shapes, sent once, and a view that moves |
| Canyon Run, Star Trench, Night Rally, Tunnel Rush, Marble Drop | 40 × 30 | boxes, from far to near |
| 3D Maze | 40 × 32 | a box for each run of equal columns |
| Sunrift | 25 × 15, 49 × 29, 105 × 61 or 209 × 121 | a block of pixels for each line |
| Snake | 256 × 192 | only what changed |
| Drift Circuit, Lantern Deep, Pocket chess | none | a page of text |

The score and the messages are the page of text under the picture. This page draws the three text games as a road, a cave and a chessboard. The small maps of the city and the maze are not in the picture: the page reads the variables of the program from RAM.

Sunrift takes three numbers before the keys: 36, a seed and a scale from 1 to 4. `strand15 run programs/sunrift.c --input "36 0 1 109"` prints the first frame and the result of mining. The standalone ASCII and surface packet modes are also available in the source. The other games need no input to start.

## Keeping frames cheap

Walking along RAM and calling functions cost the most moves, so the games avoid both. Snake draws only the squares that changed, about 160,000 moves a turn; sending the whole board took over a million. Each snake square on its board also holds the way to the next. The maze lets the carry say when a ray enters a new cell and looks at the map only then.

A box costs about as much as one square, so the five 3D games that move by themselves paint boxes over each other, from far to near. That takes 0.5 to 1.6 million moves a frame. When they sent 1,200 pixels each time, it was 2.5 to 4.2 million. The page of text is written again only when something on it changes.

The city sends its pictures once, as shapes made of boxes, which `scripts/draw_city.py` turns into tables. That first frame takes about 100 million moves, one or two seconds. After it, a frame has only the view, the 12 blocks in it, and a place, a shape and a colour for whatever moves: about 0.7 million moves, and a few million more when the text changes. Calls and long jumps cost the most there, so all that happens in every frame is in one loop at the end of the program. A number that goes to a function is far away in RAM, so the ones to be written are left in a variable near the front.

## Checking changes

Run `python scripts/build_site.py` with the project installed, then `pytest -q` and `node scripts/check_arcade.cjs`. The Node check compares complete output streams and instruction totals at input boundaries, and plays the games that move by themselves with random keys. `node scripts/play_city.cjs` plays the story of the city to its end. The first check also verifies that the unit counters sum to the actual move count.
