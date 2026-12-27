// node scripts/check_output.cjs
// How the page reads what a program wrote: numbers, text, boards and pictures.
const fs = require("node:fs"), vm = require("node:vm"), assert = require("node:assert/strict");
const files = ["data", "engine", "cpu", "arcade-data", "lab-data", "screen", "output"];
const { Output, ARCADE, LAB, FastCPU, assemble } = vm.runInNewContext(
  files.map(f => fs.readFileSync(`site/${f}.js`, "utf8")).join("\n") + "\n({ Output, ARCADE, LAB, FastCPU, assemble })");

const word = n => n.toString(2).padStart(16, "0") + ";";
const written = raw => { const output = new Output(); output.add(raw, true); return output; };
const letters = text => written([...text].map(c => word(c.charCodeAt(0))).join(""));

// The same result however the tape is cut up, and with printed symbols between the words
const raw = word(5) + "X=1/" + word(65) + word(300) + "OK";
for (let cut = 0; cut <= raw.length; cut++) {
  const output = new Output();
  output.add(raw.slice(0, cut), false);
  output.add(raw.slice(cut), true);
  assert.equal(output.numbers, written(raw).numbers);
  assert.deepEqual(output.words, written(raw).words);
}
assert.equal(written(raw).numbers, "5 X=1\n65 300 OK");
assert.equal(written("1".repeat(64) + ";").numbers, "18446744073709551615 ");

assert.equal(letters("SAT\nx1=0 x2=1\n").guess(null), "text");
assert.equal(written([2, 3, 5, 7, 11, 40].map(word).join("")).guess(null), "numbers");
assert.equal(written([33, 40, 50, 60].map(word).join("")).guess(null), "numbers");
assert.equal(written("HI/").guess(null), "text");
assert.equal(letters("Once upon a time\nthere was a tape\nwith no end at al\n").guess(null), "text");
assert.equal(letters("#######\n#..~..#\n#..~..#\n#######\nTurn 1\n").guess(null), "tiles");
assert.equal(letters("one\ftwo\fthree").frames("text"), 3);

const plain = value => JSON.parse(JSON.stringify(value));
assert.deepEqual(plain(Output.sizeIn("#width 16\n  // Picture 16x12 + 7\n")), [16, 12, 7]);
assert.deepEqual(plain(Output.sizeIn("; picture 64 x 48")), [64, 48, 0]);
assert.equal(Output.sizeIn("// a picture 3 x 3"), null);
assert.equal(Output.sizeIn("// picture 0 x 9"), null);

// The real programs
function run(assembly, input, waits) {
  const cpu = new FastCPU(assemble(assembly).word([...input].map(c => typeof c === "number" ? c : c.charCodeAt(0))), waits);
  cpu.run(1e8);
  return written(cpu.output);
}
const life = run(LAB.life.assembly, [0, 3], true), size = [32, 24, 2];
assert.equal(life.frames("picture", size), 3);
assert.equal(life.frame("picture", size, 2).length, 32 * 24 + 2);
// Commands for the screen of docs/screen.md
const snake = run(ARCADE["snake.c"].assembly, [0, 0, 4], true);
assert.equal(snake.guess(null), "screen");
assert.equal(snake.frames("screen"), 4);
assert.deepEqual([snake.frame("screen", null, 3).picture.w, snake.frame("screen", null, 3).text], [256, "Score 0  Best 0  Level 1"]);
const cave = run(ARCADE["rogue.c"].assembly, [2, 2], true);
assert.equal(cave.guess(null), "screen");
assert.equal(cave.frame("screen", null, 2).text.split("\n")[1].indexOf("@"), 3);
const maze = run(ARCADE["maze.c"].assembly, [2], true);
assert.equal(maze.guess(null), "screen");
assert.deepEqual([maze.frames("screen"), maze.frame("screen", null, 1).picture.w], [2, 40]);
for (const [name, kind] of [["sand", "tiles"], ["mandel", "tiles"], ["ecosystem", "tiles"], ["eliza", "text"], ["sat", "text"], ["kernel", "text"],
  ["poly", "text"], ["markov", "text"]]) {
  const item = LAB[name], input = item.kind === "numbers" ? item.sample.trim().split(/\s+/).map(n => Number(n) & 65535) : item.sample + "\n";
  assert.equal(run(item.assembly, input, item.live).guess(null), kind, name);
}
console.log("output ok");
