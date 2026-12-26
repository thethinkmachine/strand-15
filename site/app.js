const $ = id => document.getElementById(id);
const comma = n => n.toLocaleString("en");

// ---- the first screen: the tapes slide under the 15 heads as a program runs ----
{
  const LABELS = ["Program", "ACC", "Flags", "Operand", "RAM", "Counter", "X", "Stack", "Input", "Output", "Place", "Scratch", "Y", "Code", "Data"];
  const YARN = [["#c4122f", "#fff"], ["#241238", "#fff"], ["#fff", "#241238"], ["#1846c9", "#fff"], ["#ff9db8", "#241238"]];
  const program = assemble(STRAND.programs["sort.asm"]), word = program.word([9, 3, 7, 1, 250, 42]);
  let machine, seen, owed = 0, before = 0, visible = true;
  let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const begin = () => {                        // where the sorting starts, with the numbers in RAM
    machine = new Machine(word);
    machine.run(6000);
    machine.run(1000, FETCH);
    seen = Float64Array.from(machine.head);
  };

  const box = $("strands"), canvas = box.querySelector("canvas"), pen = canvas.getContext("2d");
  const draw = () => {
    const w = box.clientWidth, h = box.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    pen.clearRect(0, 0, w, h);
    const narrow = w < 600, lane = h / 15, tall = lane - 5, cell = narrow ? 20 : 28, middle = Math.round(w * (narrow ? .6 : .5));
    const size = Math.min(tall * .62, narrow ? 12 : 16);
    pen.textBaseline = "middle";
    LABELS.forEach((label, t) => {
      const [back, front] = YARN[t % 5], y = t * lane + 2.5, at = seen[t];
      const x = i => middle + (i - at - .5) * cell, from = Math.max(0, Math.floor(at - middle / cell) - 1), to = Math.ceil(at + (w - middle) / cell) + 1;
      pen.fillStyle = back;
      pen.fillRect(Math.max(0, x(0)), y, w, tall);   // a tape has a left end, and no right end
      pen.font = `600 ${size}px "Martian Mono", ui-monospace, Consolas, monospace`;
      pen.textAlign = "center";
      pen.fillStyle = front;
      const text = machine.read(t, from, to);
      for (let i = from; i < to; i++) {
        pen.globalAlpha = .25;
        pen.fillRect(x(i + 1) - .5, y, 1, tall);
        pen.globalAlpha = 1;
        const s = text[i - from];
        if (s !== BLANK && s !== LEFTEND) pen.fillText(s, x(i) + cell / 2, y + tall / 2 + 1);
      }
      pen.font = `700 ${narrow ? 13 : 15}px "Familjen Grotesk", system-ui, sans-serif`;
      pen.textAlign = "left";
      const left = narrow ? 0 : Math.max(0, (w - 1240) / 2, w * .04) - 10;
      pen.fillStyle = "#f7b618";
      pen.fillRect(0, y - 3, left + (narrow ? 72 : 84), tall + 6);
      pen.fillStyle = "#241238";
      pen.fillText(label, left + 10, y + tall / 2 + 1);
    });
    pen.strokeStyle = "#241238"; pen.lineWidth = 9;
    pen.strokeRect(middle - cell / 2 - 3, 4, cell + 6, h - 8);
    pen.strokeStyle = "#fff"; pen.lineWidth = 4;
    pen.strokeRect(middle - cell / 2 - 3, 4, cell + 6, h - 8);
  };
  const say = () => {
    const line = program.lines[machine.instruction()];
    $("doing").textContent = line ? line.line.replace(/\s+/g, " ") : "";
    $("count").textContent = comma(machine.steps);
  };
  const frame = now => {
    if (!playing || !visible) return;
    const passed = Math.min(now - before, 100);
    before = now;
    owed += passed * .009;                     // 9 moves a second
    if (owed >= 1) {
      machine.run(1);
      owed %= 1;
      if (machine.status !== "ready") begin();
      say();
    }
    machine.head.forEach((h, t) => seen[t] += (h - seen[t]) * Math.min(1, passed * .02));
    draw();
    requestAnimationFrame(frame);
  };
  const play = () => {
    $("hold").textContent = playing ? "Pause" : "Play";
    before = performance.now();
    requestAnimationFrame(frame);
  };
  begin(); say(); draw();
  new ResizeObserver(draw).observe(box);
  document.fonts?.ready.then(draw);
  $("hold").onclick = () => { playing = !playing; play(); };
  new IntersectionObserver(([entry]) => {
    const was = visible;
    visible = entry.isIntersecting;
    if (visible && !was) play();
  }).observe(box);
  play();
}

// ---- the machine ----
{
  const BEAVER = "4  1 1 2 1 0 2  1 0 1 0 0 3  1 1 0 1 0 4  1 1 4 0 1 1";
  const SUM = "; the sum of the input\n.width 16\n.var total\nnext:   IN              ; the carry is set when there is no more\n        BCS done\n        ADD total\n        STA total\n        JMP next\ndone:   LDA total\n        OUT\n";
  const EXAMPLES = [
    { name: "Sort numbers", file: "sort.asm", input: "9 3 7 1 250 42" },
    { name: "Add numbers", source: SUM, input: "10 20 30" },
    { name: "Primes below 50", file: "primes.asm", input: "" },
    { name: "Towers of Hanoi", file: "hanoi.asm", input: "3" },
    { name: "Rule 110", file: "rule110.asm", input: "" },
    { name: "Language tour", file: "tour.c", input: "", text: true, note: "Quicksort, recursion and pointers, compiled from the C-like tour.c. Best at full speed." },
    { name: "Universal machine", file: "universal.c", input: BEAVER, text: true, note: "Another Turing machine, running on this one. The input is the 4-state busy beaver." },
    { name: "Operating system", file: "os.c", input: STRAND.osExample.split("\n\n")[0].replaceAll("\n", " / ") + " / ", letters: true, text: true,
      note: "Reads assembly as text, assembles it on the machine itself and runs it. In the input, / is a new line." },
  ];
  const SPEEDS = [["4 moves a second", 4], ["30 a second", 30], ["400 a second", 400], ["10,000 a second", 1e4], ["1 million a second", 1e6], ["As fast as it goes", Infinity]];
  const NAMES = ["Program", "ACC", "Flags", "Operand", "RAM", "Counter", "X", "Stack", "Input", "Output", "Place", "Scratch", "Y", "Code", "Data"];

  let example = EXAMPLES[0], program, machine, running = false, dirty = false, owed = 0, before = 0, typing;

  $("program").innerHTML = EXAMPLES.map((e, i) => `<option value="${i}">${e.name}</option>`).join("");
  $("tapes").innerHTML = NAMES.map((name, t) =>
    `<div class="tape" title="${STRAND.tapes[t][1]}"><span class="label">${name}</span><div class="cells"><span><span></span></span><b></b><span></span></div></div>`).join("");
  const rows = [...$("tapes").children].map(row => {
    const [left, head, right] = row.lastChild.children;
    return { row, left: left.firstChild, head, right };
  });
  const shown = s => s.replaceAll("_", "·").replaceAll("(", "|");

  function show() {
    const touched = machine.touched(), [state, block] = STRAND.states[machine.state], around = 60;
    rows.forEach(({ row, left, head, right }, t) => {
      const h = machine.head[t];
      left.textContent = shown(machine.read(t, Math.max(0, h - around), h));
      head.textContent = shown(machine.read(t, h, h + 1));
      right.textContent = shown(machine.read(t, h + 1, h + around));
      row.classList.toggle("touched", touched.includes(t));
    });
    $("moves").textContent = comma(machine.steps);
    // a register is only worth reading while its head is at rest
    for (const [id, t] of [["acc", TAPE.ACC], ["x", TAPE.X], ["y", TAPE.Y]])
      if (machine.head[t] === 0 && machine.steps) $(id).textContent = machine.number(t) ?? "–";
    const line = program.lines[machine.instruction()];
    $("now").textContent = machine.status === "halted" ? `Halted after ${comma(machine.instructions)}`
      : block === "Start" ? "Setting up" : line ? line.line.replace(/\s+/g, " ") : "Written by the program";
    $("state").textContent = machine.status === "stuck" ? `Stuck: ${state}` : state === "HALT" ? "HALT" : `${block}: ${state}`;
    const output = readable(machine.content(TAPE.OUTPUT), example.text);
    if ($("output").textContent !== output) {
      $("output").textContent = output;
      $("output").scrollTop = 1e6;
    }
    const over = machine.status === "halted" || machine.status === "stuck";
    if (over) running = false;
    $("go").textContent = running ? "Pause" : over ? "Run again" : "Run";
    $("move").disabled = $("instruction").disabled = over;
  }

  function restart() {
    running = false;
    try {
      const text = $("input").value;
      const input = example.letters ? [...text.replace(/ *\/ */g, "\n")].map(c => c.codePointAt(0))
        : text.split(/[\s,]+/).filter(Boolean).map(n => {
          if (!/^(0x[0-9a-f]+|\d+)$/i.test(n)) throw Error(`Input: ${n} is not a whole number`);
          return BigInt(n);
        });
      const next = assemble($("source").value);
      machine = new Machine(next.word(input));
      program = next;
      dirty = false;
      $("error").textContent = "";
      link();
      for (const id of ["acc", "x", "y"]) $(id).textContent = "0";
    } catch (error) {
      $("error").textContent = error.message;
      $("go").textContent = "Run";
      return false;
    }
    show();
    return true;
  }

  // Opens the program and input as they were last assembled
  let wanted = 0;
  async function link() {
    const mine = ++wanted, word = machine.start;
    $("studio").href = "https://github.com/thethinkmachine/strand-15/blob/main/machine/strand15.automasm";
    const href = await studioLink(word, example.name);
    if (mine === wanted) $("studio").href = href;
  }

  function choose(i) {
    example = EXAMPLES[i];
    $("source").value = example.source ?? STRAND.programs[example.file];
    $("source").scrollTop = 0;
    $("input").value = example.input;
    $("note").textContent = example.note ?? "";
    restart();
  }

  function frame(now) {
    if (!running) return;
    const speed = SPEEDS[$("speed").value][1], passed = Math.min(now - before, 100);
    before = now;
    if (speed === Infinity) {
      for (const end = performance.now() + 11; machine.status === "ready" && performance.now() < end;) machine.run(20000);
    } else {
      owed += speed * passed / 1000;
      machine.run(Math.floor(owed));
      owed %= 1;
    }
    show();
    requestAnimationFrame(frame);
  }

  $("go").onclick = () => {
    if (running) { running = false; show(); return; }
    if ((dirty || machine.status !== "ready") && !restart()) return;
    running = true; owed = 1; before = performance.now();
    show();
    requestAnimationFrame(frame);
  };
  const step = work => () => {
    if (dirty && !restart()) return;
    running = false;
    work();
    show();
  };
  $("move").onclick = step(() => machine.run(1));
  $("instruction").onclick = step(() => machine.run(1e6, FETCH));
  $("restart").onclick = restart;
  $("studio").onclick = () => {
    if (dirty) restart();
    navigator.clipboard?.writeText(machine.start).then(() => {
      $("studio-note").textContent = "Program copied. In AutomataStudio, paste it into “Word to run”.";
    }, () => {});
  };
  $("program").onchange = event => choose(event.target.value);
  for (const id of ["source", "input"]) $(id).oninput = () => {
    dirty = true; running = false;
    clearTimeout(typing);
    typing = setTimeout(() => dirty && restart(), 600);
    $("go").textContent = "Run";
    $("move").disabled = $("instruction").disabled = false;
  };
  const speedName = () => {
    $("speed-name").textContent = SPEEDS[$("speed").value][0];
    $("speed").setAttribute("aria-valuetext", SPEEDS[$("speed").value][0]);
  };
  $("speed").oninput = speedName;
  speedName();
  choose(0);
  while (machine.head[TAPE.OUTPUT] < 14) machine.run(50);   // open in the middle of the work
  show();
}

// ---- the maze ----
{
  const COLOURS = {    // the letter's background, and the letter: as in scripts/film_maze.py
    ".": ["#131826", "#303a54"], ":": ["#261e19", "#584638"], "%": ["#d6783e", "#ffbe82"],
    "=": ["#96522e", "#ce8454"], "+": ["#783c2a", "#b0644a"], "-": ["#542e26", "#885240"],
  };
  const COLS = 32, ROWS = 16, program = assemble(STRAND.programs["maze3d.asm"]);
  const machine = new Machine(program.word(), true);
  const view = $("view").getContext("2d"), map = $("map").getContext("2d");
  const address = name => Number(program.names.get(name));
  const keys = [];
  let drawn = 0, busy = false, began = 0;

  view.font = "600 34px 'Martian Mono', ui-monospace, Consolas, monospace";
  view.textAlign = "center"; view.textBaseline = "middle";

  // Paint the letters as they arrive on the output tape
  function paint() {
    const end = machine.head[TAPE.OUTPUT], w = 960 / COLS, h = 960 / ROWS, size = (COLS + 1) * ROWS + 1;
    for (const letter of machine.read(TAPE.OUTPUT, drawn, end)) {
      const at = drawn++ % size, x = at % (COLS + 1), y = Math.floor(at / (COLS + 1));
      if (letter === "/") continue;
      view.fillStyle = COLOURS[letter][0];
      view.fillRect(x * w, y * h, w, h);
      view.fillStyle = COLOURS[letter][1];
      view.fillText(letter, (x + .5) * w, (y + .5) * h);
    }
  }

  function chart() {
    const ram = machine.content(TAPE.RAM).split(",").slice(1), word = name => parseInt(ram[address(name)] || "0", 2);
    const c = 30, walls = address("map");
    map.clearRect(0, 0, 480, 480);
    for (let i = 0; i < 256; i++) {
      map.fillStyle = ram[walls + i]?.endsWith("1") ? "#7a0719" : "#f7b618";
      map.fillRect(i % 16 * c, (i >> 4) * c, c, c);
    }
    const x = word("px") / 4096 * c, y = word("py") / 4096 * c, angle = word("ang") * Math.PI / 8;
    map.fillStyle = "#241238";
    map.beginPath();
    map.moveTo(x + 20 * Math.cos(angle), y + 20 * Math.sin(angle));
    map.lineTo(x + 12 * Math.cos(angle + 2.4), y + 12 * Math.sin(angle + 2.4));
    map.lineTo(x + 12 * Math.cos(angle - 2.4), y + 12 * Math.sin(angle - 2.4));
    map.fill();
  }

  function work() {
    for (const end = performance.now() + 11; machine.status === "ready" && performance.now() < end;) machine.run(20000);
    paint();
    $("walked").textContent = busy && machine.status === "ready" ? `Drawing: ${comma(machine.steps - began)} moves` : `This view took ${comma(machine.steps - began)} moves`;
    if (machine.status === "ready") { requestAnimationFrame(work); return; }
    chart();
    busy = false;
    next();
  }
  function next() {
    if (busy || !keys.length) return;
    machine.feed(keys.shift());
    began = machine.steps;
    busy = true;
    work();
  }
  function press(key) {
    if (keys.length < 2) keys.push(key);
    next();
  }
  document.querySelectorAll(".pad button").forEach(button => button.onclick = () => press(+button.dataset.key));
  $("view").addEventListener("keydown", event => {
    const key = { ArrowUp: 1, ArrowLeft: 2, ArrowRight: 3 }[event.key];
    if (!key) return;
    event.preventDefault();
    press(key);
  });
  busy = true;
  requestAnimationFrame(work);
}

// ---- the rest ----
{
  const bars = (id, list) => {
    const top = Math.max(...list.map(([, n]) => n));
    $(id).innerHTML = list.map(([name, n]) => `<span>${name}</span><div><i style="width:${n / top * 82}%"></i>${comma(n)}</div>`).join("");
  };
  const blocks = new Map();
  for (const rule of STRAND.rules) {
    const block = STRAND.states[rule.split(" ", 1)[0]][1];
    blocks.set(block, (blocks.get(block) ?? 0) + 1);
  }
  bars("blocks", [...blocks].sort((a, b) => b[1] - a[1]));
  // docs/design.md, "What it costs"
  bars("costs", [["rule110.asm", 71], ["sort.asm", 76], ["primes.asm", 108], ["hanoi.asm", 137], ["tour.c", 203], ["universal.c", 214], ["maze3d.asm", 237], ["os.c", 1030]]);

  const GROUPS = [["Arithmetic and logic", "LDA"], ["The X and Y registers", "TAX"], ["The stack", "PUSH"], ["Jumps and calls", "JMP"],
    ["Input and output", "IN"], ["The endless data tape", "TGET"], ["Programs that write programs", "EMIT"]];
  const names = STRAND.instructions.map(([name]) => name);
  const escape = s => s.replace(/[&<>]/g, c => `&#${c.charCodeAt(0)};`);
  $("set").innerHTML = GROUPS.map(([title, first], g) => {
    const list = STRAND.instructions.slice(names.indexOf(first), GROUPS[g + 1] ? names.indexOf(GROUPS[g + 1][1]) : undefined);
    return `<section><h3>${title}</h3><dl>${list.map(([name, , , does]) => `<dt>${name}</dt><dd>${escape(does)}</dd>`).join("")}</dl></section>`;
  }).join("");

  document.querySelectorAll(".copy").forEach(button => button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(button.nextElementSibling.textContent);
      button.textContent = "Copied";
    } catch { button.textContent = "Select it"; }
    setTimeout(() => button.textContent = "Copy", 1500);
  });
}
