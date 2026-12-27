// A repeatable keyboard and pointer trace for the full compiled Turing machine.
// Each interval ends at an empty read. No time or file service is needed.
"use strict";
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const assert = require("node:assert/strict");
const Screen = require("../site/screen.js");
const {createHash} = require("node:crypto");
const file = process.argv[2] || path.join(__dirname,"../site/spindle-data.js");
const boot = vm.runInNewContext(fs.readFileSync(file,"utf8")+"\nBOOT");
const tm = new WebAssembly.Instance(new WebAssembly.Module(Buffer.from(boot.wasm,"base64"))).exports;
// Golden frame digests from d22e1db. Each limit applies to the entire action.
const golden = {
  "Desktop": ["cbaeeb5b9c142ec2", 8000000],
  "Open Notes": ["74268002ccc4d2c1", 4500000],
  "First letter": ["2f846d6dd22dd362", 360000],
  "Next letter": ["020ead22b076894e", 350000],
  "Type 98 more": ["a1a47d9c8afb58e3", 34000000],
  "Take title bar": ["a1a47d9c8afb58e3", 200000],
  "First drag": ["74d268e4031aae90", 250000],
  "Next drag": ["f908452aa627d5e3", 250000],
  "Release": ["f908452aa627d5e3", 50000],
  "Backspace": ["5d946ec257cb28b2", 300000],
  "New line": ["f68f6ef43bb43fc9", 340000],
  "Next line letter": ["18346ad321133e44", 340000],
  "Open Paint": ["4bb0f26c8aacfda2", 4200000],
  "Start stroke": ["518b88a18a4a4473", 410000],
  "Extend stroke": ["f8ee475719145183", 400000],
  "Cross tile": ["731b52c99d9e640c", 800000],
  "Finish stroke": ["731b52c99d9e640c", 50000],
  "Open Calculator": ["38e7a97908563542", 3200000],
  "Digit": ["ada15b9d9075d5b9", 1600000],
  "Multiply": ["10abee1b9172637c", 5100000],
  "Screen-only boot": ["c46854c1bb1efbc7", 8000000],
  "Move pointer": ["9b6035bc2e895bbe", 190000],
};
// The new About badge changes only the three frames where the "3" is visible.
// Preserve the old references for comparison with a supplied Spindle 2 bundle.
if (boot.revision) {
  golden.Desktop = ["b78e6ab2aeac5f69", 6500000];
  golden["Screen-only boot"] = ["4877bdae7c4b0db1", 6500000];
  golden["Move pointer"][0] = "56972c01b8155dcf";
}
let screen;
function start() {
  tm.init(0);
  new Uint8Array(tm.memory.buffer,tm.track(0),1048576).set(Buffer.from(boot.rom));
  new Uint8Array(tm.memory.buffer,tm.media(),32768).fill(0);
  screen = new Screen();
}
function press(...keys) {
  for (const k of keys) {
    if (k !== null) tm.feed(k);
    let status;
    do {
      status=tm.step(300000);
      for(const v of new Uint16Array(tm.memory.buffer,tm.buffer(),tm.take())) screen.number(v);
      assert.ok(tm.ticks()<5e9,"execution budget exceeded");
    } while (!status);
    assert.equal(status,1);
  }
}
function bench(name,action) {
  const before=tm.ticks(), ops=tm.ops();
  action();
  const hash=createHash("sha256").update(Buffer.from(screen.picture?.pixels || [])).digest("hex").slice(0,16);
  const [expected,limit]=golden[name];
  assert.equal(hash,expected,name+" frame");
  if (!process.argv[2]) assert.ok(tm.ticks()-before<=limit,name+" transition budget exceeded");
  delete golden[name];
  console.log(name.padEnd(23),String(tm.ticks()-before).padStart(11),String(tm.ops()-ops).padStart(7),hash);
}
const mouse=(x,y,button=1)=>press(130,x,y,button);
const click=(x,y)=>{mouse(x,y);mouse(x,y,0)};
const type=s=>{for(const c of s)press(Screen.typed(c))};
const bootDesk=()=>{start();press(null,257)};
console.log("Operation                     Moves     Ops  Picture");
start();
bench("Desktop",()=>press(null,257));
bench("Open Notes",()=>click(10,68));
bench("First letter",()=>type("a"));
bench("Next letter",()=>type("b"));
bench("Type 98 more",()=>type("xy".repeat(49)));
bench("Take title bar",()=>mouse(49,22));
bench("First drag",()=>mouse(50,23));
bench("Next drag",()=>mouse(51,24));
bench("Release",()=>mouse(51,24,0));
bench("Backspace",()=>press(127));
bench("New line",()=>press(32));
bench("Next line letter",()=>type("z"));
bootDesk();
bench("Open Paint",()=>click(10,91));
bench("Start stroke",()=>mouse(60,60));
bench("Extend stroke",()=>mouse(62,60));
bench("Cross tile",()=>mouse(82,60));
bench("Finish stroke",()=>mouse(82,60,0));
bootDesk();
bench("Open Calculator",()=>click(42,114));
bench("Digit",()=>type("6"));
bench("Multiply",()=>type("*7="));
start();
bench("Screen-only boot",()=>press(null,0));
bench("Move pointer",()=>press(4));
assert.deepEqual(Object.keys(golden),[]);
if (boot.revision && !process.argv[2]) {
  const pulse=fs.readFileSync(path.join(__dirname,"examples/pulse.s3"),"utf8").trim();
  assert.ok(fs.readFileSync(path.join(__dirname,"../site/spindle.js"),"utf8").includes(pulse));
  Object.assign(golden,{
    "Write Pulse": ["e3b0c44298fc1c14", 350000000],
    "Compile Pulse": ["e3b0c44298fc1c14", 650000000],
    "Launch Pulse": ["ea6d8237ece158f5", 110000000],
    "Pulse click": ["253db664251b08be", 13500000],
    "Pulse click again": ["8e72dad8182bc82a", 13500000],
  });
  start();press(null,256);
  bench("Write Pulse",()=>type("write p '"+pulse+"'\n"));
  bench("Compile Pulse",()=>type("app p pulse\n"));
  bench("Launch Pulse",()=>type("./pulse\n"));
  bench("Pulse click",()=>click(88,68));
  bench("Pulse click again",()=>click(76,68));
  assert.deepEqual(Object.keys(golden),[]);
}
