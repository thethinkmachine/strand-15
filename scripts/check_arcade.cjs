// Run from the repository root with node scripts/check_arcade.cjs. With --quick it leaves the tapes out.
// Compare the two interactive engines at each IN boundary, including per-unit costs.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const Screen = require("../site/screen.js");
const files = ["data", "engine", "cpu", "arcade-data"];
const source = files.map(name => fs.readFileSync("site/"+name+".js", "utf8")).join("\n");
const { Machine, FastCPU, assemble, UNITS, TAPE, STRAND, ARCADE } =
  vm.runInNewContext(source + "\n({Machine, FastCPU, assemble, UNITS, TAPE, STRAND, ARCADE})");

function play(file, inputs, keys, expected) {
  const program = assemble(ARCADE[file]?.assembly ?? STRAND.programs[file]);
  const word = program.word(inputs);
  const tm = new Machine(word, true), fast = new FastCPU(word, true);
  for (const key of [null,...keys]) {
    if (key !== null) {
      // a move in chess is several letters
      for (const c of typeof key === "string" ? [...key].map(c => c.charCodeAt(0)) : [key]) {
        tm.run(1e9); fast.run(1e7);
        tm.feed(c); fast.feed(c);
      }
    }
    const costs = new Float64Array(UNITS.length), begin = tm.steps;
    tm.run(1e9, -1, costs);
    fast.run(1e7);
    assert.equal(tm.status, "waiting");
    assert.equal(fast.status, tm.status);
    assert.equal(fast.output, tm.read(TAPE.OUTPUT,0,tm.head[TAPE.OUTPUT]));
    assert.equal(fast.instructions, tm.instructions - 1);
    assert.equal(costs.reduce((a,b)=>a+b), tm.steps-begin);
    if (key === null && expected) assert.deepEqual([fast.instructions,tm.steps], expected);
    console.log(file, JSON.stringify(key ?? "start"), tm.steps-begin, "moves");
  }
}
if (!process.argv.includes("--quick")) {
  // The games that move by themselves: the keys that are down, added together
  play("city.c", [], [2,2,2,101,2,2,6,16,102,113,32]);
  play("canyon.c", [], [1,2,4,8,0,32]);
  play("trench.c", [], [16,17,4,0,32]);
  play("rally.c", [], [0,4,5,2,8,32]);
  play("tunnel.c", [], [1,2,0,0,32]);
  play("marble.c", [], [0,1,2,4,0,32]);
  play("maze.c", [], [4,2,8,110]);
  play("snake.c", [], [0,0,0,0,0,4,0,8,1,32]);
  play("sunrift.c", [36,0,1], [109,112]);
  play("race.c", [], [4,2,0]);
  play("rogue.c", [], [2,1]);
  play("chess.c", [], ["e2e4 ","e2e4 "," "]);
}

// A clean finish must require steering, and be attainable at speed.
const race = assemble(ARCADE["race.c"].assembly);
const KEYS = { a: 1, d: 2, w: 4, s: 8, ".": 0 };
function drive(keys) {
  const cpu = new FastCPU(race.word([...keys].map(c => KEYS[c])), true);
  cpu.run(1e7);
  assert.equal(cpu.status, "halted");
  return new Screen().add(cpu.output).text;
}
assert.match(drive(".".repeat(96)), /Wrecked/);
assert.match(drive("wdwaawwwwddwaawwwddwaawwww"), /Turn 26  Dist 96  Speed 4  Hull 4\nFinish!/);

// The variables of a program
const memory = (cpu, program) => (name, i = 0) => cpu.ram.get(Number(program.names.get("g_" + name)) + i) ?? 0;

// The games that move by themselves show one picture for each key. A run without the right keys comes to an end and
// asks for a pace of 0. After that nothing counts, and Enter starts a new one that keeps the best score.
for (const [file, idle] of [["canyon.c", 0], ["trench.c", 0], ["rally.c", 8], ["tunnel.c", 0], ["marble.c", 0]]) {
  const program = assemble(ARCADE[file].assembly), cpu = new FastCPU(program.word([]), true), screen = new Screen(), get = memory(cpu, program);
  function turn(key) {
    const shows = screen.shows;
    cpu.output = "";
    if (key !== undefined) cpu.feed(key);
    cpu.run(1e7);
    assert.equal(cpu.status, "waiting");
    screen.add(cpu.output);
    assert.equal(screen.shows, shows + 1, file);
    assert.equal(screen.command, null, file);             // nothing is left half written
    assert.ok(!screen.strange, file);
    const { w, h, pixels } = screen.picture, score = get("score"), best = get("best");
    assert.deepEqual([w, h], [40, 30]);
    assert.ok(pixels.every((v, i) => i % 4 < 3 || v === 255), file + " has a hole");
    assert.match(screen.text, new RegExp(`^Score ${score}  Best ${best}  (Shield|Time|Marbles) \\d+  Level \\d+(\n\\d+ km/h)?(\n.+)?$`));
    assert.equal(/Game over/.test(screen.text), get("over") === 1);
    return { colours: new Set(new Uint32Array(pixels.buffer)).size, score, best, over: screen.pace === 0 };
  }
  turn();
  let seed = 8, top = 0, ended = false;
  const random = n => (seed = seed*48271 % 2147483647) % n;
  for (let i = 0; i < 1500; i++) {
    const { colours, score, best, over } = turn(ended ? 32 : [0, 0, 1, 2, 4, 8, 5, 6, 9, 10, 16, 20][random(12)]);
    assert.ok(colours > 1, `${file} ${i}`);
    top = Math.max(top, score);
    assert.equal(best, top);
    ended = over;
  }
  turn(32);
  let frames = 0, last;
  do last = turn(idle); while (!last.over && ++frames < 1000);
  assert.ok(frames > 60 && frames < 1000, file + " " + frames);
  assert.deepEqual(turn(1), last);
  const fresh = turn(32);
  assert.deepEqual([fresh.score, fresh.best, fresh.over], [0, Math.max(top, last.score), false]);
  console.log(file, "ends after", frames, "frames without steering");
}

// The city: whatever keys are pressed, each frame is a whole one, and nobody leaves the map
{
  const program = assemble(ARCADE["city.c"].assembly), cpu = new FastCPU(program.word([]), true), screen = new Screen(), get = memory(cpu, program);
  let seed = 8, key = 0;
  const random = n => (seed = seed*48271 % 2147483647) % n, seen = new Set();
  function frame() {
    const shows = screen.shows;
    cpu.run(1e7);
    assert.equal(cpu.status, "waiting");
    screen.add(cpu.output);
    cpu.output = "";
    assert.equal(screen.shows, shows + 1);
    assert.ok(screen.command === null && !screen.strange);
    const { w, h, pixels } = screen.picture;
    assert.deepEqual([w, h, screen.pace], [160, 120, 50]);
    assert.ok(pixels.every((v, i) => i % 4 < 3 || v === 255), "a hole");
    const [stars, health, focus, job, x, y] = ["stars", "hp", "focus", "job", "X", "Y"].map(name => get(name));
    assert.ok(stars < 7 && health <= 20 && focus <= 60 && job < 9 && x < 512 && y < 512);
    assert.match(screen.text, /^.+\.(\n.+)?\n\$\d+  Stars \d  Health \d+  Focus \d+\n(Al|Ada)( and (Al|Ada))?  \d+ followers(  Pin( \d+ (east|west))?( \d+ (north|south))?)?$/);
    seen.add(get("event"));
  }
  const press = k => { cpu.feed(k); frame(); };
  frame();
  // To the car, and in. That is the first job.
  for (let i = 0; i < 6; i++) press(2);
  press(101);
  assert.deepEqual([get("money"), get("job"), get("ride")], [5, 1, 1]);
  assert.match(screen.text, /^Pick up your partner at the pin\.\nJob done!\n\$50 /);
  for (let i = 0; i < 6000; i++) {
    if (i % 7 === 0) key = [1,2,4,8,5,6,9,10][random(8)] | (random(3) ? 0 : 16);
    press(i % 7 || random(5) ? key : [101,101,101,102,102,113][random(6)]);
  }
  assert.ok(seen.size > 7, "events " + [...seen]);
  press(32);
  assert.deepEqual([get("money"), get("hp"), get("job")], [0, 20, 0]);
  console.log("city.c ok, events", [...seen].sort((a, b) => a - b).join(" "));
}
