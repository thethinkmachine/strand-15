// Use the desktop with a mouse and keyboard, on the site's CPU, and check that no app loses a file.
"use strict";
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const assert = require("node:assert/strict");
const source = ["data", "engine", "cpu", "spindle-data"].map(
  name => fs.readFileSync(path.join(__dirname, "../site", name+".js"), "utf8")
).join("\n");
const { FastCPU, BOOT } = vm.runInNewContext(source+"\n({FastCPU,BOOT})");
const NOW = [2027, 2, 3, 4, 5, 6];
const NOTES = [10, 68], PAINT = [10, 91], SHELL = [10, 45], SAVE = [46, 34];

// A computer: `glyphs` are the letters drawn since the last call to sh or look
function computer(cells = []) {
  const cpu = new FastCPU(BOOT.rom, true);
  for (const bit of cells) cpu.cells.add(bit);
  let skip = 0, mask = null, text = "", glyphs = [];
  function run() {
    for (;;) {
      cpu.run(1e7);
      const words = cpu.output.split(";").filter(Boolean).map(v => parseInt(v, 2));
      cpu.output = "";
      const time = [];
      for (const v of words) {
        if (mask !== null) { glyphs.push(mask*65536+v); mask = null; }
        else if (skip) skip--;
        else if (v >= 32768 && v < 32784) skip = 2;
        else if (v >= 33024 && v < 33040) skip = 1;
        else if (v >= 36864 && v < 37120) mask = v-36864;
        else if (v === 65530) time.push(...NOW);
        else if (v < 128) text += String.fromCharCode(v);
      }
      if (!time.length) return;
      for (const v of time) { cpu.feed(v); cpu.run(1e7); }
    }
  }
  const key = v => { assert.equal(cpu.status, "waiting"); cpu.feed(v); run(); };
  run();
  key(1);
  const os = {
    cpu, key,
    type: s => { for (const c of s) key(c.charCodeAt(0)); },
    click: ([x, y]) => { key(32768+160*y+x); key(262); },
    // Leave the desktop, run shell commands, come back. The last answer is returned.
    sh: (...lines) => {
      os.click(SHELL);
      let answer;
      for (const line of lines) { text = ""; os.type(line+"\n"); answer = text.slice(line.length+1).replace(/\n?[#$] $/, "").trim(); }
      os.type("startx\n");
      return answer;
    },
    look: action => { glyphs = []; action(); return glyphs; }
  };
  return os;
}
const reboot = os => computer(os.cpu.cells);

let os = computer();
os.click(NOTES); os.type("hello world"); os.click(SAVE);
os.sh("edit log", "hi", "."); os.click(SAVE);
assert.equal(os.sh("cat memo"), "hello world", "the shell's editor must not shorten the note");

os.sh("rm memo", "write plan important"); os.click(SAVE);
assert.equal(os.sh("cat plan"), "important", "a note whose file is gone must not take over a new file");
assert.equal(os.sh("cat memo"), "hello world");
os.sh("rm memo", "write memo mine"); os.click(SAVE);
assert.equal(os.sh("cat memo"), "mine");
assert.equal(os.sh("cat memo1"), "hello world");

os = reboot(os);
os.click(NOTES); os.type("!"); os.click(SAVE);
assert.equal(os.sh("cat memo"), "mine!", "Notes must open the note it is going to save");
os.sh("write memo "+"x".repeat(200));
os = reboot(os);
os.click(NOTES); os.type("new"); os.click(SAVE);
assert.equal(os.sh("cat memo").length, 200, "a note too long for Notes must stay whole");
assert.equal(os.sh("cat memo2"), "new");
console.log("Notes keeps every file");

os = computer();
os.click(PAINT); os.click([60, 60]); os.click([125, 34]);
const drawn = os.sh("hex sketch");
assert.notEqual(drawn, "");
os = reboot(os);
os.click(PAINT); os.click([80, 60]); os.click([125, 34]);
assert.ok(os.sh("hex sketch").startsWith(drawn), "Paint must open the sketch it is going to save");
console.log("Paint keeps the sketch");

const studio = os => { os.click(SHELL); os.type("studio\n"); };
os = computer();
os.sh("write main.c "+"y".repeat(120), "write main mydata", "write app mine");
studio(os); os.key(10); os.key(10);
assert.equal(os.sh("cat main.c").length, 120, "a source too long for Code Studio must stay whole");
assert.equal(os.sh("cat main"), "mydata");
assert.equal(os.sh("cat app"), "mine");
assert.equal(os.sh("cat main1.c"), "int main(){return 6*7;}");
assert.equal(os.sh("./main1"), "ACC 42");
assert.equal(os.sh("ls"), "main.c main app main1.c main1", "building twice must not make more files");
os = computer();
os.sh("write main.c 'int main(){return 9;}'");
studio(os); os.key(10);
assert.equal(os.sh("cat main.c"), "int main(){return 9;}", "Code Studio must open the source it is going to save");
assert.equal(os.sh("./main"), "ACC 9");
console.log("Code Studio keeps every file");

os = computer();
os.click(NOTES);
const seen = new Map();
for (let c = 33; c < 127; c++) {
  const last = os.look(() => { os.key(c); }).at(-1);
  assert.notEqual(last, 0, "no picture for "+String.fromCharCode(c));
  const lower = String.fromCharCode(c).toUpperCase();
  assert.ok((seen.get(last) ?? lower) === lower, lower+" looks like "+seen.get(last));
  seen.set(last, lower);
  os.key(8);
}
console.log("The font has every character");

os = computer();
assert.equal(os.sh("date"), "2027/02/03 04:05:06");
os = computer();
os.click([10, 113]);
const month = os.look(() => os.click([102, 53]));      // Calendar
const digit = c => [...seen].find(([, name]) => name === c)[0];
const wanted = [..."2/2027"].map(digit).join();
assert.ok(month.filter(Boolean).join().includes(wanted), "Calendar must open on this month");
console.log("The date has a day, and Calendar opens on it");
