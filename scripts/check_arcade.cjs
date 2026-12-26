// Run from the repository root with node scripts/check_arcade.cjs. With --quick it leaves the tapes out.
// Compare the two interactive engines at each IN boundary, including per-unit costs.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const vm = require("node:vm");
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
  play("city.c", [], [2,2,2,64,2,2,6,16,256,128,32]);
  play("canyon.c", [], [1,2,4,8,0,32]);
  play("trench.c", [], [16,17,4,0,32]);
  play("rally.c", [], [0,4,5,2,8,32]);
  play("tunnel.c", [], [1,2,0,0,32]);
  play("marble.c", [], [0,1,2,4,0,32]);
  play("maze.c", [0], [1,3,4,5], [41468,16061276]);
  play("snake.c", [], [0,0,0,0,0,1,5], [7621,4455852]);
  play("sunrift.c", [36,0,1], [109,112], [280378,342718674]);
  play("race.c", [], ["w","d","."]);
  play("rogue.c", [], ["d","a"]);
  play("chess.c", [], ["e2e4\n","e2e4\n"]);
}

// A clean finish must require steering, and be attainable at speed.
const race = assemble(ARCADE["race.c"].assembly);
function drive(keys) {
  const cpu = new FastCPU(race.word([...keys].map(c => c.charCodeAt(0))), true);
  cpu.run(1e7);
  assert.equal(cpu.status, "halted");
  return cpu.output.replace(/([01]+);/g, (_, v) => String.fromCharCode(parseInt(v, 2)));
}
assert.match(drive(".".repeat(96)), /Wrecked/);
assert.match(drive("wdwaawwwwddwaawwwddwaawwww"), /Turn 26  Dist 96  Speed 4  Hull 4\nFinish!/);

// The games that move by themselves always print whole frames. A run without the right keys comes to
// an end, after that nothing counts, and 32 starts a new one that keeps the best score.
for (const [file, words, idle] of [["canyon.c", 6, 0], ["trench.c", 6, 0], ["rally.c", 7, 8], ["tunnel.c", 6, 0], ["marble.c", 6, 0]]) {
  const cpu = new FastCPU(assemble(ARCADE[file].assembly).word([]), true);
  cpu.run(1e7);
  const turn = key => {
    cpu.output = "";
    cpu.feed(key);
    cpu.run(1e7);
    assert.equal(cpu.status, "waiting");
    const frame = cpu.output.slice(0, -1).split(";").map(v => parseInt(v, 2));
    assert.equal(frame.length, 40*30 + words, file);
    return { picture: new Set(frame.slice(0, 1200)), words: frame.slice(1200) };
  };
  let seed = 8, best = 0, ended = 0;
  const random = n => (seed = seed*48271 % 2147483647) % n;
  for (let i = 0; i < 1500; i++) {
    const { picture, words: [score, top,,,, over] } = turn(ended ? 32 : [0, 0, 1, 2, 4, 8, 5, 6, 9, 10, 16, 20][random(12)]);
    assert.ok(picture.size > 1, `${file} ${i}`);
    best = Math.max(best, score);
    assert.equal(top, best);
    ended = over;
  }
  turn(32);
  let frames = 0, last;
  do last = turn(idle).words; while (!last[5] && ++frames < 1000);
  assert.ok(frames > 60 && frames < 1000, file + " " + frames);
  const after = turn(1).words;
  assert.deepEqual(after.slice(0, 4), last.slice(0, 4));
  const fresh = turn(32).words;
  assert.deepEqual([fresh[0], fresh[1], fresh[5]], [0, Math.max(best, last[0]), 0]);
  console.log(file, "ends after", frames, "frames without steering");
}

// The city: whatever keys are pressed, each frame is one that the page can draw, and nobody leaves the map
{
  const program = assemble(ARCADE["city.c"].assembly), cpu = new FastCPU(program.word([]), true);
  let seed = 8, key = 0, pictures = 0, first = true;
  const random = n => (seed = seed*48271 % 2147483647) % n, seen = new Set();
  function frame() {
    cpu.run(1e7);
    assert.equal(cpu.status, "waiting");
    const words = cpu.output.slice(0, -1).split(";").map(v => parseInt(v, 2));
    cpu.output = "";
    let at = 1;
    assert.equal(words[0] === 1, first);
    first = false;
    if (words[0] === 1) {
      pictures = words[at++];
      for (let n = 0; n < pictures; n++) for (let count = words[at++]; count; count--, at += 2) {
        const size = n < 16 ? 64 : 16, [a, b] = words.slice(at, at + 2);
        assert.ok((a & 63) + (b & 63) < size && (a >> 6 & 63) + (b >> 6 & 63) < size, "picture " + n);
      }
      at += 256;
    }
    if (words[0]) at += 66;
    assert.ok(words[at] <= 864 && words[at + 1] <= 904);
    assert.ok(words.slice(at + 2, at + 14).every(block => block < 16 && block !== 14));
    for (at += 14; words[at]; at += 3) {
      assert.ok(words[at] < 300 && words[at + 1] < 300, "place");
      assert.ok(16 + words[at + 2] % 32 < pictures && words[at + 2] >> 7 <= 66, "picture " + words[at + 2]);
    }
    const state = words.slice(at + 1);
    assert.equal(state.length, 20);
    const [, stars, health, focus, job, event, x, y] = state;
    assert.ok(stars < 7 && health <= 20 && focus <= 60 && job < 9 && x < 512 && y < 512);
    seen.add(event);
    return state;
  }
  const press = k => { cpu.feed(k); return frame(); };
  frame();
  // To the car, and in. That is the first job.
  for (let i = 0; i < 6; i++) press(2);
  const [money,,,, job,,,,,,,, vehicle] = press(64);
  assert.deepEqual([money, job, vehicle], [5, 1, 1]);
  for (let i = 0; i < 6000; i++) {
    if (i % 7 === 0) key = [1,2,4,8,5,6,9,10][random(8)] | (random(3) ? 0 : 16) | (random(12) ? 0 : 64) | (random(40) ? 0 : 128) | (random(20) ? 0 : 256);
    press(key);
  }
  assert.ok(seen.size > 7, "events " + [...seen]);
  const [cash,, health,, first_] = press(32);
  assert.deepEqual([cash, health, first_], [0, 20, 0]);
  console.log("city.c ok, events", [...seen].sort((a, b) => a - b).join(" "));
}
