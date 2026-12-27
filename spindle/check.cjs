// Compare the independent site CPU, table-driven machine and compiled rules.
"use strict";
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const assert = require("node:assert/strict");
const source = ["data", "engine", "cpu", "spindle-data"].map(
  name => fs.readFileSync(path.join(__dirname, "../site", name+".js"), "utf8")
).join("\n");
const { FastCPU, Machine, BOOT, TAPE } = vm.runInNewContext(
  source+"\n({FastCPU,Machine,BOOT,TAPE})"
);
const tm = new WebAssembly.Instance(new WebAssembly.Module(Buffer.from(BOOT.wasm, "base64"))).exports;
// Typed on the keyboard of docs/screen.md
const typed = text => [...text].map(c => c===" " ? 16 : c==="\n" ? 32 : c.charCodeAt(0));
function reset(rom, disk) {
  tm.init(0);
  new Uint8Array(tm.memory.buffer, tm.track(0), 1048576).set(Buffer.from(rom));
  new Uint8Array(tm.memory.buffer, tm.media(), 32768).set(disk || Buffer.alloc(32768));
}
function diskImage() {
  return Buffer.from(new Uint8Array(tm.memory.buffer, tm.save(), 32768));
}
function test(name, values, reference, disk) {
  reset(BOOT.rom, disk);
  const cpu = new FastCPU(BOOT.rom, true);
  const ref = reference ? new Machine(BOOT.rom, true) : null;
  if(disk) for (let i=0;i<disk.length*8;i++) if (disk[i>>3] & (1<<(i&7))) cpu.cells.add(i);
  let output = [];
  for(const v of [null, ...values]) {
    if (v!==null) { cpu.feed(v);tm.feed(v);ref?.feed(v); }
    cpu.run(10000000);
    let status=0;
    while(!status){
      status=tm.step(200000);
      output.push(...new Uint16Array(tm.memory.buffer,tm.buffer(),tm.take()));
      assert.ok(tm.ticks()<40000000000, name+" limit");
    }
    assert.equal(status,cpu.status==="waiting"?1:2,name);
    assert.equal(tm.ops(),cpu.instructions+Number(status===1),name);
    if(ref){
      while(ref.status==="ready")ref.run(2000000);
      assert.equal(ref.steps,tm.ticks(),name+" transition count");
      assert.equal(ref.state,tm.control(),name+" state");
      for(let i=0;i<15;i++)assert.equal(ref.head[i],tm.position(i),name+" tape "+i);
      assert.equal(ref.read(TAPE.OUTPUT,0,ref.head[TAPE.OUTPUT]),cpu.output,name+" symbols");
    }
  }
  assert.deepEqual(output, cpu.output.split(";").filter(Boolean).map(v=>parseInt(v,2)),name);
  const image=diskImage();
  for(let i=0;i<image.length*8;i++)assert.equal(!!(image[i>>3] & (1<<(i&7))),cpu.cells.has(i));
  console.log(name, cpu.instructions, "instructions",tm.ticks(),"transitions");
  return image;
}
test("UX", [256],true);
test("Desktop", [257],true);
test("On its own", [0,120,51,4,0],true);
test("Shell",[256,...typed("calc 6 * 7\n")],true);
if(process.argv.includes("--full")){
  // Compare the optimized edit and focus paths at every read, including
  // partial pointer packets. No clock or host-specific service is involved.
  test("Notes and windows",[0,51,...typed("hello\nxy"),127,129,129,128,52,
    130,60,60,1,130,62,60,1,130,82,60,1,130,82,60,0,128],true);
  const disk = test("TapeFS",[256,...typed("write first strand\ncat first\nshutdown\n")],false);
  test("Remount",[256,...typed("cat first\nshutdown\n")],false,disk);
  test("Compiler",[256,...typed("write src 'int main(){return 7*6;}'\ncc src res\n./res\nshutdown\n")],false);
}
