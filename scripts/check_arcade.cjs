// Run from the repository root with node scripts/check_arcade.cjs.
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
    if (key !== null) { tm.feed(key); fast.feed(key); }
    const costs = new Float64Array(UNITS.length), begin = tm.steps;
    tm.run(1e9, -1, costs);
    fast.run(1e7);
    assert.equal(tm.status, "waiting");
    assert.equal(fast.status, tm.status);
    assert.equal(fast.output, tm.read(TAPE.OUTPUT,0,tm.head[TAPE.OUTPUT]));
    assert.equal(fast.instructions, tm.instructions - 1);
    assert.equal(costs.reduce((a,b)=>a+b), tm.steps-begin);
    if (key === null) assert.deepEqual([fast.instructions,tm.steps], expected);
    console.log(file, key ?? "start", tm.steps-begin, "moves");
  }
}
play("maze3d.asm", [], [1,2,3], [21341,5062208]);
play("snake.c", [], [0,0,0,0,0,1], [4146,1262817]);
play("life.c", [], [0,1,26,3,0], [7555,3243990]);
play("sunrift.c", [36,0,1], [109,112], [280378,342718674]);
