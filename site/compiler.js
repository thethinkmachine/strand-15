// The editor: C to assembly to a machine word, and back. The Python in compiler-worker.js does the work.
(() => {
const $ = id => document.getElementById("own-" + id);
const comma = n => n.toLocaleString("en");
const FACTORIAL = `#width 16
word factorial(word n) {
    if (n < 2) return 1;
    return n * factorial(n - 1);
}

void main() {
    word i;
    for (i = 1; i <= 8; i++)
        out(factorial(i));
}
`;
const SHOUT = `#width 16
// Reads letters, and writes them back in capitals.
void main() {
    word c;
    say("You said: ");
    while ((c = in()) != EOF) {
        if (c >= 'a' && c <= 'z') c -= 'a' - 'A';
        out(c);
    }
    say("!\\n");
}
`;
const SORT = `#width 16
word list[64], n;

void sort() {
    word i, j, x;
    for (i = 1; i < n; i++) {
        x = list[i];
        for (j = i; j > 0 && list[j - 1] > x; j--)
            list[j] = list[j - 1];
        list[j] = x;
    }
}

void main() {
    word i, x;
    while ((x = in()) != EOF && n < 64) list[n++] = x;
    sort();
    for (i = 0; i < n; i++) out(list[i]);
}
`;
const TRIANGLE = `#width 16
// picture 64 x 64
void main() {
    word x, y;
    for (y = 0; y < 64; y++)
        for (x = 0; x < 64; x++)
            out(!(x & y));
}
`;
const RIPPLES = `#width 16
// picture 48 x 48
// Each word is a colour: 5 bits of red, 6 of green and 5 of blue.
word colours[16];

void main() {
    word i, x, y, time, dx, far;
    for (i = 0; i < 8; i++) {
        colours[i] = (i*3 << 11) + (i*2 << 5) + 12 + i*2;
        colours[15 - i] = colours[i];
    }
    for (time = 16; time; time--)
        for (y = 0; y < 48; y++)
            for (x = 0; x < 48; x++) {
                dx = x - 24;
                far = dx*dx + (y - 24)*(y - 24);
                out(colours[((far >> 5) + time) & 15]);
            }
}
`;
const EXAMPLES = [
  { name: "Sierpiński’s triangle", text: TRIANGLE },
  { name: "Ripples, animated", text: RIPPLES },
  { name: "Factorials", text: FACTORIAL },
  { name: "Sort numbers", text: SORT, input: "9 3 7 1 250 42" },
  { name: "Shout", text: SHOUT, input: "hello, tape", letters: true },
  { name: "SAT solver, from the lab", text: LAB.sat.source, input: LAB.sat.sample.replaceAll("\n", " "), letters: true },
  { name: "Snake, to play and change", text: ARCADE["snake.c"].source, live: true },
  { name: "Falling sand, to play and change", text: LAB.sand.source, input: "aaaa......dddddddd2", letters: true, live: true },
  { name: "Mandelbrot, from the lab", text: LAB.mandel.source, input: LAB.mandel.sample, letters: true },
  { name: "A mystery machine word", text: "^f#0000000000000000#y#110#K#110111#Z#0#I#0#T#100#I#10000#T#101#I#@10#<#0#T#10#I#@100#a#@100#Y#+10#C#@11#H#+110#S#@11#T#100#I#@10#A#1#T#10#P#+1#T#100#I#@101#S#1#T#101#C#0#Q#111#I#@10#R#0#I#10#T#y1#I#y0#p#0#I#y1#m#y1#T#0#q#0#C#@0#H#+1110#I#y0#T#10#I#y1#T#11#K#11#I#@100#C#0#Q#+10#I#0#R#0#I#y1#A#1#T#y1#P#-10101#I#1#R#0#I#10#T#y0#I#y0#C#111100#G#+1101#I#y0#T#y1#y#1#K#11101#y#1111111111111111#C#0#B#+10#I#y0#.#0#I#y0#A#1#T#y0#P#-1111#R#0#!", view: "source" },
];

let worker, loaded = false, loading = null, asked = 0, result = null, view = "assembly", timer, cpu, run = 0;

const kindOf = text => {
  const start = text.replace(/^(\s|;.*|\/\/.*)+/, "");
  if (start.startsWith("^")) return "word";
  return /^(\.[a-z]|[A-Za-z_]\w*:|[A-Za-z]+(\s+[#*'\dXxYy]|\s*$))/m.test(start.split("\n")[0]) && !/^(word|int|void|const)\b/.test(start) ? "assembly" : "c";
};
const KINDS = { c: "C", assembly: "Assembly", word: "Machine word" };

function say(text, wrong = false) {
  $("status").textContent = text;
  $("status").classList.toggle("wrong", wrong);
}

function load() {
  return loading ??= new Promise((done, fail) => {
    if (location.protocol === "file:") throw Error("a page opened as a file may not start it, so serve the folder with python -m http.server");
    say("Downloading Python for your browser, about 6 MB. This happens once.");
    worker = new Worker("compiler-worker.js", { type: "module" });
    worker.onmessage = ({ data }) => {
      if (data.ready) { loaded = true; done(); return; }
      if (data.id === undefined) { fail(Error(data.failed)); return; }
      if (data.id === asked) show(data);
    };
    worker.onerror = event => { event.preventDefault(); fail(Error(event.message || "the download did not work")); };
    worker.postMessage({ files: PYTHON });
  }).catch(error => {
    worker.terminate();
    loading = null;                                     // so that Compile tries again
    throw error;
  });
}

async function compile() {
  clearTimeout(timer);
  const id = ++asked, text = $("source").value;
  if (!text.trim()) { result = null; render(); say("There is nothing to compile yet."); return; }
  $("compile").disabled = !loaded;
  try {
    await load();
    if (id !== asked) return;
    say("Compiling");
    worker.postMessage({ id, kind: kindOf(text), text });
  } catch (error) {
    say("Python could not be loaded: " + error.message + (location.protocol === "file:" ? "." : ". Check the connection and press Compile again."), true);
  } finally { $("compile").disabled = false; }
}

function show(data) {
  if (data.error || data.failed) {
    const line = /^line (\d+)/.exec(data.error ?? "");
    say(data.error ? data.error[0].toUpperCase() + data.error.slice(1) : "The compiler stopped: " + data.failed, true);
    result = null;
    render();
    if (line) mark(+line[1]);
    return;
  }
  result = { ...data, kind: kindOf($("source").value) };
  say(`${comma(data.size)} instructions, ${comma(data.word.length)} symbols on the program tape.`);
  render();
}

function render() {
  for (const button of $("views").children) button.setAttribute("aria-pressed", button.dataset.view === view);
  const text = result?.[view], listing = $("listing"), origins = view === "assembly" ? result?.origins : null;
  listing.classList.toggle("wrap", view === "word");
  $("copy").disabled = !text;
  $("word").disabled = !result;
  $("run").disabled = !result;
  $("edit").hidden = !text || view === "word" || result.kind === (view === "source" ? "c" : "assembly") && view === "assembly";
  $("note").textContent = !result ? "" : view === "source"
    ? result.refused ? "No C for this one: " + result.refused + ". The assembly is exact."
      : "Worked out from the machine code alone, so names and comments are gone. It compiles to exactly the same instructions."
    : view === "word" ? "What goes on the program tape. Paste one on the left to take it apart."
    : origins ? "Click a line to find the C it came from. Move through the C to see what each line became." : "";
  if (view === "word" || !text) listing.textContent = text ?? "";
  else listing.replaceChildren(...text.trimEnd().split("\n").map((line, i) => {
    const row = document.createElement("span");
    row.textContent = line;
    if (origins?.[i]) row.dataset.line = origins[i];
    return row;
  }));
  listing.scrollTop = 0;
  follow();
}

// ---- which line became what ----

function follow(scroll = true) {
  if (view !== "assembly" || !result?.origins) return;
  const line = $("source").value.slice(0, $("source").selectionStart).split("\n").length, listing = $("listing");
  let first;
  for (const row of listing.children) {
    const on = +row.dataset.line === line;
    row.classList.toggle("on", on);
    if (on) first ??= row;
  }
  if (first && scroll) listing.scrollTop = first.offsetTop - listing.offsetTop - listing.clientHeight / 3;
}

function mark(line) {                                   // select a line of the source
  const box = $("source"), lines = box.value.split("\n");
  const from = lines.slice(0, line - 1).reduce((n, text) => n + text.length + 1, 0);
  box.setSelectionRange(from, from + (lines[line - 1] ?? "").length);
  box.scrollTop = (line - 1) * parseFloat(getComputedStyle(box).lineHeight) - box.clientHeight / 3;
}

$("listing").onclick = event => {
  const row = event.target.closest("[data-line]");
  if (!row || String(getSelection())) return;
  mark(+row.dataset.line);
  follow(false);
};
for (const name of ["click", "keyup"]) $("source").addEventListener(name, () => follow());

// ---- running it ----

let output = null, position = 0, latest = true, replay, ticking, queue = [], drawn = 0, wake = null;
// A program for the screen of docs/screen.md has its own keys, and goes on by itself when it sets a pace
let keys = new Screen.Keyboard(), onward = null, going = true, shown = 0;

const letters = () => $("reads").value === "letters";
const live = () => Boolean(cpu) && $("ends").value === "wait";
const values = text => letters() ? [...text].map(c => c.codePointAt(0)) : text.split(/[\s,]+/).filter(Boolean).map(n => {
  if (!/^(0x[0-9a-f]+|\d+)$/i.test(n)) throw Error(`${n} is not a whole number.`);
  return BigInt(n);
});

function rest() {                                       // stop whatever moves by itself
  clearInterval(replay); clearInterval(ticking); clearTimeout(onward);
  replay = ticking = onward = null;
  $("replay").textContent = "Replay"; $("play").textContent = "Play";
}
function stop() {
  run++; cpu = null; wake = null; queue = []; keys.clear();
  rest();
  $("run").textContent = "Run";
  controls();
}
function controls() {
  const on = live();
  $("send").hidden = $("play").hidden = $("pad").hidden = $("hint").hidden = !on;
  for (const name of ["reads", "ends", "engine"]) $(name).disabled = Boolean(cpu);
  $("hint").textContent = screen() ? "Click the screen and use the arrows, Space, Enter, letters and digits."
    : letters() ? "Click the screen and type. The arrows send w, a, s and d, and Play sends a dot again and again."
    : "Click the screen and use the arrows, which send 1 up, 2 right, 3 down and 4 left, or type a digit. Play sends 0 again and again.";
}

const screen = () => Boolean(output) && ($("writes").value === "screen" || $("writes").value === "auto" && !Output.sizeIn($("source").value) && output.screen.meant);
const paced = () => live() && screen() && output.screen.pace > 0;
// The next turn of a program that goes on by itself, when its picture has been up for long enough
function ahead() {
  $("play").textContent = "Pause";
  clearTimeout(onward);
  onward = setTimeout(() => { onward = null; if (wake && paced()) { latest = true; queue.push(keys.next()); wake(); } }, Math.max(0, output.screen.pace - (performance.now() - shown)));
}

function start() {
  if (cpu) { stop(); $("stats").textContent = "Stopped."; return; }
  const mine = ++run, tm = $("engine").value === "tm", waits = $("ends").value === "wait";
  let read = 0;
  output = new Output(); position = 0; latest = true; going = true; shown = performance.now();
  try {
    const [code, data] = result.word.split("!");
    const word = code + "!" + [...(data ? [data] : []), ...values($("input").value).map(n => n.toString(2))].join(";");
    cpu = tm ? new Machine(word, waits) : new FastCPU(word, waits);
  } catch (error) { stop(); $("stats").textContent = error.message; return; }
  $("run").textContent = "Stop";
  controls();
  if (waits) $("screen").focus({ preventScroll: true });
  const count = () => tm ? comma(cpu.steps) + " moves" : comma(cpu.instructions) + " instructions";
  const collect = end => {
    if (tm) {
      const head = cpu.head[TAPE.OUTPUT];
      output.add(cpu.read(TAPE.OUTPUT, read, head), end);
      read = head;
    } else { output.add(cpu.output, end); cpu.output = ""; }
  };
  const turn = () => {
    if (mine !== run) return;
    wake = null;
    try {
      if (cpu.status === "waiting") shown = performance.now();
      const end = performance.now() + 12;
      do {
        if (cpu.status === "waiting" && queue.length) cpu.feed(tm ? queue.shift() : Number(queue.shift()));
        if (cpu.status === "ready") cpu.run(20000);
      } while ((cpu.status === "ready" || queue.length && cpu.status === "waiting") && performance.now() < end);
    } catch (error) { stop(); $("stats").textContent = error.message; return; }
    const busy = cpu.status === "ready" || cpu.status === "waiting" && queue.length;
    collect(!busy);
    const full = output.text.length > 2e6;
    if (busy && !full) {
      $("stats").textContent = "Running: " + count();
      if (performance.now() - drawn > 80) draw();
      setTimeout(turn);
      return;
    }
    draw();
    if (cpu.status === "waiting" && !full) {
      $("stats").textContent = "Waiting for you after " + count() + ".";
      wake = turn;
      controls();
      if (paced() && going) ahead();
      else if (screen()) { $("play").textContent = "Play"; if (keys.queue.length) { queue.push(keys.next()); turn(); } }
      return;
    }
    $("stats").textContent = (full ? "Stopped, that is a lot of output: " : cpu.status === "halted" ? "Finished after " : `Ended (${cpu.status}) after `) + count() + ".";
    stop();
    if (!waits && (size() || screen()) && !$("timeline").hidden && !matchMedia("(prefers-reduced-motion: reduce)").matches) movie();
  };
  draw();
  turn();
}

function send(list) {
  if (!live()) return;
  clearInterval(replay); replay = null;
  latest = true;
  if (queue.length < 200) queue.push(...list);
  wake?.();
}
const KEYS = { ArrowUp: ["w", 1], ArrowRight: ["d", 2], ArrowDown: ["s", 3], ArrowLeft: ["a", 4], Enter: ["\n"] };
function press(key) {
  if (screen()) {
    const n = Screen.key(key);
    if (n === undefined) return false;
    keys.press(n);
    if (onward === null && wake) { latest = true; queue.push(keys.next()); wake(); }
    return true;
  }
  const [letter, digit] = KEYS[key] ?? (key.length === 1 ? [key, /\d/.test(key) ? +key : undefined] : []);
  const value = letters() ? letter?.codePointAt(0) : digit;
  if (value === undefined) return false;
  if (queue.length < 3) send([value]);
  return true;
}

// ---- showing what it wrote ----

function size() {
  const told = Output.sizeIn($("source").value);
  if (told) return told;
  if ($("writes").value !== "picture") return null;
  const [w, h, more] = ["w", "h", "more"].map(name => Math.floor(+$(name).value));
  return w > 0 && h > 0 && w <= 1024 && h <= 1024 && more >= 0 ? [w, h, more] : [16, 16, 0];
}

function draw() {
  drawn = performance.now();
  const picked = $("writes").value, area = size(), told = Boolean(Output.sizeIn($("source").value));
  $("size").hidden = picked !== "picture" || told;
  const canvas = $("canvas"), pre = $("output");
  let kind = !output ? "text" : picked === "auto" ? output.guess(area) : picked;
  const frames = output?.frames(kind, area) ?? 1;
  if (latest) {                                         // a picture that is only just begun would flicker
    position = frames - 1;
    if (kind === "picture" && position && output.words.length % (area[0] * area[1] + area[2])) position--;
  }
  position = Math.min(position, frames - 1);
  const frame = output?.frame(kind, area, position) ?? "";
  if (kind === "tiles" && !Output.grid(frame)) kind = "text";
  canvas.hidden = kind !== "picture" && kind !== "tiles" && !(kind === "screen" && frame.picture);
  pre.hidden = !canvas.hidden;
  canvas.classList.toggle("fill", kind === "picture" || kind === "screen");
  let caption = "";
  if (kind === "picture") caption = Output.picture(canvas, frame, area, output.top);
  else if (kind === "screen") {
    if (frame.picture) { Screen.paint(canvas, frame.picture); caption = frame.text.trim().replace(/\n+| {2,}/g, " · "); }
    else pre.textContent = frame.text;
  }
  else if (kind === "tiles") caption = Output.tiles(canvas, frame);
  else if (kind === "numbers" && !/[^\d\s]/.test(frame) && output.words.length <= 2000) pre.replaceChildren(...frame.trim().split(/\s+/).filter(Boolean).map(n => {
    const box = document.createElement("b");
    box.textContent = n;
    return box;
  }));
  else pre.textContent = frame.length > 100000 ? "…" + frame.slice(-100000) : frame;
  if (!pre.hidden) pre.scrollTop = cpu ? pre.scrollHeight : 0;
  canvas.setAttribute("aria-label", "What the program drew" + (caption ? ": " + caption : ""));
  $("caption").textContent = caption;
  $("timeline").hidden = frames < 2;
  $("position").max = frames - 1;
  $("position").value = position;
  $("frame").textContent = `${comma(position + 1)} of ${comma(frames)}`;
}

$("position").oninput = () => { rest(); latest = false; position = +$("position").value; draw(); };
function movie() {
  rest();
  latest = false; position = 0; draw();
  $("replay").textContent = "Stop";
  replay = setInterval(() => {
    position = (position + 1) % (+$("position").max + 1);
    draw();
  }, screen() && output.screen.pace || 110);
}
$("replay").onclick = () => { if (replay) rest(); else movie(); };
$("send").onclick = () => {
  try { send(values($("input").value + (letters() ? "\n" : ""))); $("input").value = ""; } catch (error) { $("stats").textContent = error.message; }
};
$("input").onkeydown = event => { if (event.key === "Enter") { if (live()) $("send").onclick(); else if (!cpu && result) start(); } };
$("play").onclick = () => {
  if (screen()) {                                       // the program says how fast
    going = onward === null;
    rest();
    if (going && wake) { if (paced()) ahead(); else { queue.push(0); wake(); } }
    $("screen").focus({ preventScroll: true });
    return;
  }
  if (ticking) { rest(); return; }
  rest();
  $("play").textContent = "Pause";
  ticking = setInterval(() => { if (!queue.length && wake) send([letters() ? 46 : 0]); }, 160);
  $("screen").focus({ preventScroll: true });
};
$("screen").onkeydown = event => {
  if (event.ctrlKey || event.altKey || event.metaKey || !live()) return;
  if (event.repeat && screen()) event.preventDefault();
  else if (press(event.key)) event.preventDefault();
};
const letGo = event => keys.release(Screen.key(event.key));
document.addEventListener("keyup", letGo);
window.addEventListener("blur", () => keys.clear());
for (const button of $("pad").children) button.onclick = () => { press(button.dataset.key); keys.release(Screen.key(button.dataset.key)); };
$("writes").onchange = () => {
  if ($("writes").value === "picture" && output && !$("w").value) {
    const side = Math.max(1, Math.round(Math.sqrt(Math.min(output.words.length, 1 << 20))));
    $("w").value = $("h").value = side; $("more").value = 0;
  }
  latest = true;
  draw();
};
for (const name of ["w", "h", "more"]) $(name).oninput = () => { latest = true; draw(); };
$("reads").onchange = controls;
// Nothing plays where nobody can see it
new IntersectionObserver(entries => { if (!entries.at(-1).isIntersecting && (ticking || replay || onward !== null)) { going = false; rest(); } }).observe($("screen"));

// ---- the page ----

function edited() {
  stop();
  $("run").disabled = true;                            // until this version is compiled
  const empty = !$("source").value.trim(), kind = kindOf($("source").value);
  $("kind").textContent = empty ? "C, assembly or a machine word" : KINDS[kind];
  $("source").wrap = kind === "word" ? "soft" : "off";
  clearTimeout(timer);
  if (loaded) timer = setTimeout(compile, 400);
}

function choose(i) {
  const example = EXAMPLES[i];
  $("source").value = example.text;
  $("source").setSelectionRange(0, 0);
  $("source").scrollTop = 0;
  $("input").value = example.input ?? "";
  $("reads").value = example.letters ? "letters" : "numbers";
  $("ends").value = example.live ? "wait" : "end";
  $("writes").value = "auto";
  $("w").value = $("h").value = $("more").value = $("stats").textContent = "";
  output = null;
  view = example.view ?? "assembly";
  result = null;
  render();
  edited();
  draw();
}

$("example").replaceChildren(...EXAMPLES.map((example, i) => new Option(example.name, i)));
$("example").onchange = event => choose(event.target.value);
$("source").oninput = edited;
$("compile").onclick = compile;
$("run").onclick = start;
for (const button of $("views").children) button.onclick = () => { view = button.dataset.view; render(); };
$("copy").onclick = async () => {
  try { await navigator.clipboard.writeText(result[view]); $("copy").textContent = "Copied"; } catch { $("copy").textContent = "Select it"; }
  setTimeout(() => $("copy").textContent = "Copy", 1500);
};
$("word").onclick = () => downloadWord("program", result.word);
$("edit").onclick = () => {
  const area = Output.sizeIn($("source").value);        // only a comment, so it has to be put back
  const note = area ? `${view === "source" ? "//" : ";"} picture ${area[0]} x ${area[1]}${area[2] ? " + " + area[2] : ""}\n` : "";
  $("source").value = note + result[view];
  $("source").setSelectionRange(0, 0);
  $("source").scrollTop = 0;
  view = view === "source" ? "assembly" : "source";
  edited();
};
choose(0);
say("Press Compile to start. The first time downloads Python, about 6 MB.");
})();
