// A link that opens the machine in AutomataStudio, with a program to run on it. The whole document
// travels in the link, after #share=, so nothing is uploaded.

const STUDIO = "https://automatastudio.pages.dev/";

// The machine as an AutomataStudio document: what `automata convert` makes of machine/strand15.automasm
function studioDocument(word, label) {
  const show = s => ({ [BLANK]: "⊔", [LEFTEND]: "⊢" }[s] ?? s);
  const names = [...new Set(STRAND.states.map(([, block]) => block))];
  const blockOf = STRAND.states.map(([, block]) => names.indexOf(block));
  const leaves = new Set();
  const transitions = STRAND.rules.map((line, i) => {
    const [from, to, read, written, moves] = line.split(" ");
    if (blockOf[from] !== blockOf[to]) leaves.add(+from);
    const symbols = [...read].map(show);
    return { id: `t${i + 1}`, from: `s${+from + 1}`, to: `s${+to + 1}`, symbol: symbols[0], tapeSyms: symbols,
      tapeWrites: [...written].map(show), tapeDirs: [...moves].map(m => m === "." ? "S" : m) };
  });
  const tape = [...new Set(STRAND.rules.flatMap(line => [...line.split(" ").slice(2, 4).join("")]))]
    .filter(s => s !== BLANK && s !== LEFTEND).sort();
  return {
    format: "automata-studio/workspace", schema: 2, machine: "MTM",
    config: { twoWayTape: false, sym: { eps: "ε", any: "Σ", blank: "⊔", leftMarker: "⊢", rightMarker: "⊣", stackBottom: "Z", lambda: "λ" } },
    sigma: tape.filter(s => s !== ","), stackAlpha: [...tape, "⊔"], outputAlpha: [], tapeCount: STRAND.tapes.length,
    states: STRAND.states.map(([name, block], i) => ({ id: `s${i + 1}`, name: `${block}/${name}`, blockId: `b${blockOf[i] + 1}` })),
    transitions, startId: `s${STRAND.start + 1}`, accepts: [`s${HALT + 1}`],
    blocks: names.map((name, b) => ({ id: `b${b + 1}`, name, parent: null, entry: `s${blockOf.indexOf(b) + 1}`,
      exits: STRAND.states.flatMap(([label], i) => blockOf[i] === b && leaves.has(i) ? [{ id: `s${i + 1}`, label }] : []) })),
    meta: { title: "STRAND-15", blurb: STRAND.about, inputs: word ? [{ w: word, label }] : [] },
  };
}

async function studioLink(word, label) {
  const json = new Blob([JSON.stringify(studioDocument(word, label))]);
  const packed = await new Response(json.stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer();
  let text = "";
  for (const byte of new Uint8Array(packed)) text += String.fromCharCode(byte);
  return `${STUDIO}#share=z.${btoa(text).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")}`;
}
