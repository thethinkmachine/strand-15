// Play the whole story of Grand Tape Auto VI, with the same keys as anyone else, and check where each job ends.
// Run from the repository root with node scripts/play_city.cjs.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const source = ["data", "engine", "cpu", "arcade-data"].map(name => fs.readFileSync("site/"+name+".js", "utf8")).join("\n");
const { FastCPU, assemble, ARCADE } = vm.runInNewContext(source + "\n({FastCPU, assemble, ARCADE})");
const LEFT = 1, RIGHT = 2, UP = 4, DOWN = 8, ROB = 16, DOOR = 64;
const SAND = 1, SWAMP = 2, PARK = 3, SHOP = 8, BANK = 10, BRIDGE = 12, SHIP = 4, SIZE = 256;

const cpu = new FastCPU(assemble(ARCADE["city.c"].assembly).word([]), true);
const jobs = [];                                // the block in which each job ended, and the stars left
let map, now = { job: 0 }, frames = 0;
function read() {
  cpu.run(1e7);
  assert.equal(cpu.status, "waiting");
  const words = cpu.output.slice(0, -1).split(";").map(v => parseInt(v, 2));
  cpu.output = "";
  if (words[0] === 1) map = words.slice(1 + drawn(words), 1 + drawn(words) + 256);
  const [money, stars, health, focus, job, event, x, y, target, who, both, followers, vehicle] = words.slice(-20);
  if (job !== now.job) jobs.push([block(x, y), stars]);
  now = { money, stars, health, job, x, y, target, both, vehicle };
}
// How many words the pictures take
function drawn(words) {
  let at = 2;
  for (let n = words[1]; n; n--) at += 1 + 2*words[at];
  return at - 1;
}
const block = (x, y) => (y >> 5)*16 + (x >> 5);
function press(keys) { cpu.feed(keys); read(); frames++; }
const tap = key => { press(0); press(key); press(0); };

function open(x, y) {
  const type = map[block(x, y)], u = x & 31, v = y & 31;
  if (now.vehicle === SHIP) return type !== SAND && (type <= SWAMP || type === BRIDGE && v > 10);
  if (now.vehicle) return type === BRIDGE ? v > 0 && v < 10 : type === SAND || type >= PARK && (type === PARK || u > 0 && u < 10 || v > 0 && v < 10);
  return type <= PARK || type === BRIDGE || u < 12 || u > 29 || v < 12 || v > 29;
}
// The shortest way to a place, in steps of 2
function route(goal) {
  const start = (now.y >> 1)*SIZE + (now.x >> 1), before = new Int32Array(SIZE*SIZE).fill(-1), queue = [start];
  before[start] = start;
  for (let at of queue) {
    if (goal(at % SIZE*2, Math.floor(at/SIZE)*2)) {
      const way = [at];
      while (at !== start) way.unshift(at = before[at]);
      return way.map(p => [p % SIZE*2, Math.floor(p/SIZE)*2]);
    }
    for (const step of [1, -1, SIZE, -SIZE]) {
      const p = at + step, x = p % SIZE, y = Math.floor(p/SIZE);
      if (x < 4 || y < 4 || x > 250 || y > 250 || before[p] >= 0 || !open(2*x, 2*y) || !open(2*x + 1, 2*y + 1)) continue;
      before[p] = at;
      queue.push(p);
    }
  }
}
function go(goal, done, most = 900) {
  for (let n = 0; !done() && n < most; n++) {
    const way = route(goal);
    let keys = 0;
    if (way) {
      const [x, y] = way[Math.min(way.length - 1, now.vehicle ? 4 : 3)], dx = x - now.x, dy = y - now.y, far = now.vehicle ? 1 : 0;
      keys = (dx > far ? RIGHT : dx < -far ? LEFT : 0) | (dy > far ? DOWN : dy < -far ? UP : 0);
      if (now.vehicle && dx && dy && frames % 2) keys &= Math.abs(dx) > Math.abs(dy) ? LEFT | RIGHT : UP | DOWN;
    }
    press(keys);
  }
  return done();
}
const near = (x, y, far) => (u, v) => Math.abs(u - x) < far && Math.abs(v - y) < far;
const here = (x, y, far) => near(x, y, far)(now.x, now.y);
const within = b => (x, y) => block(x, y) === b;

read();
go(near(212, 264, 4), () => here(216, 264, 7));                     // the red car
tap(DOOR);
go(near(299, 235, 6), () => now.job > 1);                           // Ada
for (let n = 0; now.job === 2 && n < 6; n++) {
  go(within(now.target), () => map[block(now.x, now.y)] === SHOP);
  for (let i = 0; i < 8; i++) press(0);
  if (now.vehicle) tap(DOOR);
  for (let i = 0; i < 16; i++) press(ROB);
}
if (!now.vehicle) tap(DOOR);
go(within(now.target), () => now.job > 3);                          // the garage
go((x, y) => x < 134, () => now.x < 136);                           // the end of the road, and into the swamp
if (now.vehicle) tap(DOOR);
go(near(80, 214, 5), () => here(80, 214, 8));
tap(DOOR);
go(within(now.target), () => now.job > 5);                          // round the coast
for (let n = 0; now.job === 6 && n < 8; n++) {
  if (now.vehicle) { go(near(404, 150, 8), () => here(404, 150, 14)); tap(DOOR); }
  go(within(now.target), () => map[block(now.x, now.y)] === BANK, 500);
  for (let i = 0; i < 16 && now.job === 6; i++) press(ROB);
}
for (let n = 0; now.job === 7 && n < 12; n++) {
  go(near(404, 150, 8), () => here(404, 150, 9), 200);              // back to the boat, or whatever is left of the plan
  tap(DOOR);
  if (now.vehicle === SHIP) {
    go((x, y) => x < 100 && y < 60, () => now.x < 100 && now.y < 70);
    for (let i = 0; i < 600 && now.stars; i++) press(0);
  }
  if (now.vehicle) tap(DOOR);
  go(within(now.target), () => now.job > 7, 700);
}
press(0);
const { money } = now;
assert.ok(go(within(now.target), () => now.money > money, 1500), "a delivery");
assert.deepEqual(jobs.map(([place], i) => i === 2 ? map[place] : place), [134, 121, SHOP, 101, 98, 156, 93, 21]);   // any shop will do
assert.equal(jobs[7][1], 0);
console.log("The story ends after", frames, "frames");
