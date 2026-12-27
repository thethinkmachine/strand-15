// Use the desktop with a mouse and keyboard, on the site's CPU, and check that no app loses a file.
"use strict";
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const assert = require("node:assert/strict");
const source = ["data", "engine", "cpu", "spindle-data"].map(
  name => fs.readFileSync(path.join(__dirname, "../site", name+".js"), "utf8")
).join("\n");
const Screen = require("../site/screen.js");
const { FastCPU, BOOT } = vm.runInNewContext(source+"\n({FastCPU,BOOT})");
const NOW = [2027, 2, 3, 4, 5, 6];
const NOTES = [10, 68], PAINT = [10, 91], SHELL = [10, 45], SAVE = [46, 34];

const BACKSPACE = 127, ESCAPE = 128, MOUSE = 130, [LEFT, RIGHT, UP, DOWN, SPACE, ENTER] = [1, 2, 4, 8, 16, 32];

// Reads every letter that is drawn as well: `glyphs` are the ones since the last call to look
class Reader extends Screen {
  glyphs = [];
  put(part, at, deep) {
    if (part.command === 12 && part.numbers[0] < 128) this.glyphs.push(part.numbers[0]);
    super.put(part, at, deep);
  }
  // What shape number n looks like
  look(n) {
    const one = new Screen();
    Object.assign(one, { shapes: this.shapes, colours: this.colours });
    for (const v of [1, 4, 6, 2, 1, 12, n, 0, 0, 0]) one.number(v);
    return String(one.squares.map(v => v ? 1 : 0));
  }
}
// A computer. Without a boot word it is one with nothing around it but a screen and a keyboard.
function computer(cells = [], boot = 257) {
  const cpu = new FastCPU(BOOT.rom, true), screen = new Reader();
  for (const bit of cells) cpu.cells.add(bit);
  let time = [];
  screen.onown = command => { if (command === 1008) time = [...NOW]; };
  function run() {
    for (;;) {
      cpu.run(1e7);
      screen.add(cpu.output);
      cpu.output = "";
      if (!time.length) return;
      cpu.feed(time.shift());
    }
  }
  const key = (...values) => { for (const v of values) { assert.equal(cpu.status, "waiting"); cpu.feed(v); run(); } };
  run();
  key(boot);
  const os = {
    cpu, key, screen,
    type: s => { for (const c of s) key(c===" " ? SPACE : c==="\n" ? ENTER : c.charCodeAt(0)); },
    click: ([x, y]) => key(MOUSE, x, y, 1, MOUSE, x, y, 0),
    // Hold an arrow until the pointer has gone n squares: 1, 2, 4, 6, 8 and then 8 at a time
    tap: (arrow, times = 1) => { for (let i = 0; i < times; i++) key(arrow); key(0); },
    // Leave the desktop, run shell commands, come back. The last answer is returned.
    sh: (...lines) => {
      os.click(SHELL);
      let answer;
      for (const line of lines) {
        const before = screen.text.length;
        os.type(line+"\n");
        answer = screen.text.slice(before+line.length+1).replace(/\n?[#$] $/, "").trim();
      }
      os.type("startx\n");
      return answer;
    },
    picture: () => Buffer.from(screen.picture.pixels),
    look: action => { screen.glyphs = []; action(); return screen.glyphs; }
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
studio(os); os.key(ENTER, ENTER);
assert.equal(os.sh("cat main.c").length, 120, "a source too long for Code Studio must stay whole");
assert.equal(os.sh("cat main"), "mydata");
assert.equal(os.sh("cat app"), "mine");
assert.equal(os.sh("cat main1.c"), "int main(){return 6*7;}");
assert.equal(os.sh("./main1"), "ACC 42");
assert.equal(os.sh("ls"), "main.c main app main1.c main1", "building twice must not make more files");
os = computer();
os.sh("write main.c 'int main(){return 9;}'");
studio(os); os.key(ENTER);
assert.equal(os.sh("cat main.c"), "int main(){return 9;}", "Code Studio must open the source it is going to save");
assert.equal(os.sh("./main"), "ACC 9");
console.log("Code Studio keeps every file");

os = computer();
const seen = new Map();
for (let c = 33; c < 127; c++) {
  const letter = String.fromCharCode(c);
  if (letter !== letter.toUpperCase()) continue;             // drawn as capitals
  const picture = os.screen.look(c);
  assert.ok(picture.includes("1"), "no picture for "+letter);
  assert.ok(!seen.has(picture), letter+" looks like "+seen.get(picture));
  seen.set(picture, letter);
}
os.click(NOTES);
assert.ok(String.fromCharCode(...os.look(() => os.type("Hi, all"))).includes("HI"));
console.log("The font has every character");

os = computer();
assert.equal(os.sh("date"), "2027/02/03 04:05:06");
os = computer();
os.click([10, 113]);
const month = os.look(() => os.click([102, 53]));      // Calendar
assert.ok(String.fromCharCode(...month).includes("2/2027"), "Calendar must open on this month");
console.log("The date has a day, and Calendar opens on it");

// Nothing around it: no clock, no mouse, nobody who sends a boot word. The keyboard does everything.
os = computer([], 0);
assert.equal(os.screen.picture.h, 120, "the desktop must come up by itself");
assert.equal(os.screen.pace, 0, "and then wait for a key");
const still = os.picture();
os.tap(UP);
assert.ok(!os.picture().equals(still), "an arrow must move the pointer");
os.tap(DOWN);
assert.ok(os.picture().equals(still), "and leave nothing behind");
os.key(UP);
assert.ok(os.screen.pace > 0, "a held arrow goes on");
os.key(0);
assert.equal(os.screen.pace, 0, "and one that is let go does not");
os.key(DOWN);
// From 80, 100 to the Notes icon at 15, 67
os.tap(LEFT, 10); os.tap(UP, 6); os.tap(UP, 3);
os.key(SPACE);
os.type("a b\nc");
os.key(BACKSPACE);
os.type("d");
os.key(ESCAPE);
os.type("t");                                                 // the shell
os.type("date\n");
assert.match(os.screen.text, /2026\/01\/01/, "with no clock the date must not wait for one");
os.type("startx\n");
const note = os.look(() => os.type("3"));
assert.ok(String.fromCharCode(...note).includes("A BD"), "Space and Enter must type in Notes");
os = computer([], 0);
os.type("3");
for (const c of "one two three four five\nsix, seven") {
  os.type(c);
  const typed = os.picture();
  os.tap(DOWN); os.tap(UP);
  assert.ok(os.picture().equals(typed), "a typed letter must look the same when the window is drawn again");
}
os = computer([], 0);
os.type("x4");                                                // Paint
os.tap(UP, 5);
os.key(SPACE); os.tap(RIGHT, 12); os.key(SPACE);
const line = os.picture();
os.tap(LEFT, 9); os.tap(RIGHT, 9);
assert.ok(os.picture().equals(line), "the pointer must not rub out the drawing");
os.type("t");
os.type("spawn nothing\nwrite red 9[.-]\nspawn red\n");
assert.equal(os.screen.pace, 300, "a job asks for the time to go on");
for (let i = 0; i < 40 && os.screen.pace; i++) os.key(0);
assert.equal(os.screen.pace, 0, "until it is done");
assert.ok(os.screen.text.includes("8\n7\n6\n"));
console.log("With nothing but a screen and a keyboard everything works");

// A menu is transient. Three applications under it must all be recoverable.
os = computer();
os.click(NOTES);os.type("draft");
const firstNote=os.picture();
os.click(PAINT);os.click([60,60]);
const firstPainting=os.picture();
os.click([42,114]);os.type("6*7=");
const product=os.picture();
os.click([134,22]); // minimize Calculator
assert.ok(os.picture().equals(firstPainting));
os.click([140,4]); // SPINDLE restores the minimized window
assert.ok(os.picture().equals(product));
os.key(ESCAPE);
assert.ok(os.picture().equals(firstPainting));
os.key(ESCAPE);
assert.ok(os.picture().equals(firstNote));
os.type(" saved");os.click(SAVE);
assert.equal(os.sh("cat memo"),"draft saved");
console.log("Window order and unsaved work survive minimize, restore and close");

os=computer();
os.click(NOTES);
os.type("one\ntwo\nthree\nfour\nfive\nsix");
const sixRows=os.picture();
const bottom=String.fromCharCode(...os.look(()=>os.type("\n")));
assert.ok(!bottom.includes("ONE") && bottom.includes("SIX"));
os.key(BACKSPACE);
assert.ok(os.picture().equals(sixRows),"deleting a line break should scroll back");
os.click([84,34]);os.click([120,34]); // copy and paste
os.click(SAVE);
assert.equal(os.sh("cat memo"),"one\ntwo\nthree\nfour\nfive\nsix".repeat(2));
console.log("Notes scrolls, reverses and pastes across the viewport");

os=computer([],256);
os.type("echo one\necho two\necho draft");
os.key(UP,UP,ENTER);
assert.ok(os.screen.text.includes("\none\n# "));
os.type("echo mydraft");os.key(UP,UP,DOWN,DOWN,ENTER);
assert.ok(os.screen.text.endsWith("\nmydraft\n# "),"Down should return to the draft");
for (let i=0;i<12;i++) os.type("echo "+String(i).padStart(2,"0")+"x".repeat(94)+"\n");
os.key(UP,UP,ENTER);
assert.ok(os.screen.text.endsWith("\n10"+"x".repeat(94)+"\n# "));
console.log("History preserves the draft and wraps at command boundaries");

// Build an interactive application on tape. Launch two independent copies,
// including one through Files, then close them and reclaim both slots.
os = computer([],256);
os.type("write s 'int main(){int a=2;while(1){clear(a);a=wait()&15;}return 0;}'\napp s paintme\n");
assert.ok(os.screen.text.includes("W3X saved"));
os.type("./paintme\n");
const firstApp = os.picture();
os.type("f");
assert.ok(!os.picture().equals(firstApp));
const changedApp = os.picture();
os.click([10,22]); os.click([52,52]); // second row
assert.equal(os.picture().at(4*(60*160+70)),firstApp.at(4*(60*160+70)));
os.key(ESCAPE,ESCAPE);
assert.ok(os.picture().equals(changedApp));
os.key(ESCAPE);
assert.match(os.sh("free"),/960/);
console.log("Two compiled windows keep separate state and release both process slots");

os = computer();
os.click([12,114]);os.click([107,63]); // Preferences
os.click([82,50]);os.click([55,67]); // colour 3 and Save Layout
const preferred = reboot(os);
assert.notEqual(preferred.picture().at(4*(28*160+36)),computer().picture().at(4*(28*160+36)));
assert.equal(preferred.picture().at(4*(28*160+36)),os.picture().at(4*(22*160+39)));
console.log("Saved title colour survives a cold boot");

os = computer([],256);
os.type("write draft recoverable\nstartx\n");
os.click([10,22]);os.click([137,44]);os.click([102,35]);
assert.match(os.sh("trash"),/draft/);
os.click([10,22]);os.click([80,35]);os.click([72,44]);
assert.equal(os.sh("cat draft"),"recoverable");
console.log("Confirmed deletion and recovery in Files round-trip the payload");

os = computer([],256);
os.type("write a 1[]\nspawn a\nstartx\n");
os.click([74,113]);os.click([62,43]);os.click([48,84]);
assert.match(os.sh("ps"),/ S a/);
os.click([80,84]); // single step remains paused
assert.match(os.sh("ps"),/ S a/);
os.click([124,84]);os.click([108,84]);
assert.match(os.sh("free"),/960/);
console.log("The process monitor pauses, steps and confirms termination");

os = computer();
studio(os);
os.click([126,36]); // Clear
const source3 = "int main(){int a=2;while(1){clear(a);a=wait()&15;}return 0;}";
os.type(source3);
os.click([55,35]); // Build + Run
assert.equal(os.picture().at(4*(60*160+70)),firstApp.at(4*(60*160+70)));
os.type("f");
assert.equal(os.picture().at(4*(60*160+70)),changedApp.at(4*(60*160+70)));
os.key(ESCAPE);
assert.equal(os.sh("cat main.c"),source3);
console.log("Code Studio compiles and opens an interactive application");
