// node scripts/check_lab.cjs [--tapes] [name ...]
// The short checks use the instruction interpreter. --tapes also executes
// every transition in the chosen samples and compares complete output.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const files = ["data","engine","cpu","lab-data"];
const src = files.map(f => fs.readFileSync("site/" + f + ".js", "utf8")).join("\n");
const {LAB, Machine, FastCPU, TAPE, assemble} = vm.runInNewContext(src + "\n({LAB, Machine, FastCPU, TAPE, assemble})");
const args = process.argv.slice(2);
const names = args.filter(arg => !arg.startsWith("--"));
const tapes = args.includes("--tapes");
assert.equal(Object.keys(LAB).length,21);
for (const name of names.length ? names : Object.keys(LAB)) {
  const item = LAB[name], program = assemble(item.assembly);
  for (const text of [item.sample,item.alt]) {
    const inputs = item.kind === "numbers" ? text.trim().split(/\s+/).map(n=>Number(n)&65535) :
      [...text+(item.live && !item.keys && !text.endsWith("\n")?"\n":"")].map(c=>c.codePointAt(0));
    const word = program.word(inputs);
    const fast = new FastCPU(word,item.live);
    fast.run(30000000);
    assert.ok(["waiting","halted"].includes(fast.status),name+" "+fast.status);
    assert.ok(fast.output.length>0,name);
    if (tapes && text === item.sample) {
      const tm = new Machine(word,item.live);
      const limit = Number(process.env.TM_LIMIT || 50000000000);
      while (tm.status==="ready" && tm.steps<limit) tm.run(1000000);
      if (tm.status==="ready") {
        console.log(name,"unfinished",tm.steps,tm.instructions,"of",fast.instructions);
        process.exitCode=1;
        continue;
      }
      assert.equal(tm.status,fast.status,name);
      assert.equal(tm.instructions,fast.instructions+Number(tm.status==="waiting"),name);
      assert.equal(tm.read(TAPE.OUTPUT,0,tm.head[TAPE.OUTPUT]),fast.output,name);
      console.log(name,fast.instructions,"instructions",tm.steps,"moves");
    } else if (!tapes) console.log(name,fast.status,fast.instructions);
  }
}

// A clean finish must require steering, and be attainable at speed.
if (!names.length || names.includes("race")) {
  const program = assemble(LAB.race.assembly);
  function drive(keys) {
    const cpu = new FastCPU(program.word([...keys].map(c => c.charCodeAt(0))), true);
    cpu.run(10000000);
    assert.equal(cpu.status, "halted");
    return cpu.output.replace(/([01]+);/g, (_, v) => String.fromCharCode(parseInt(v, 2)));
  }
  assert.match(drive(".".repeat(96)), /Wrecked/);
  assert.match(drive("wdwaawwwwddwaawwwddwaawwww"), /Turn 26  Dist 96  Speed 4  Hull 4\nFinish!/);
}
