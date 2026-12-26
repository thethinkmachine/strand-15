// Runs the repository's own compiler and decompiler, which are Python, away from the page so that it stays responsive.
// Pyodide is Python built for WebAssembly. It is about 6 MB, and is only fetched when somebody compiles something.
import { loadPyodide } from "https://cdn.jsdelivr.net/npm/pyodide@314.0.8/pyodide.mjs";

const ANSWER = `
import json
from cpu.assembler import AssemblyError, assemble
from cpu.compiler import CompileError, compile_with_lines
from cpu.decompiler import DecompileError, decompile, disassemble, read_word

def answer(kind, text):
    result = {"origins": None}
    try:
        if kind == "c":
            result["assembly"], result["origins"] = compile_with_lines(text)
            program = assemble(result["assembly"])
        elif kind == "word":
            program = read_word(text)
            result["assembly"] = disassemble(program)
        else:
            program = assemble(text)
            result["assembly"] = text
        result["word"] = program.word()
        result["size"] = len(program.code)
    except (AssemblyError, CompileError, DecompileError) as error:
        return json.dumps({"error": str(error)})
    except RecursionError:
        return json.dumps({"error": "this is nested too deeply to compile here"})
    try:
        result["source"] = decompile(text if kind == "assembly" else program)
    except DecompileError as error:
        result["refused"] = str(error)
    return json.dumps(result)
`;

let ready;
async function start(files) {
  const python = await loadPyodide();
  python.FS.mkdirTree("/home/pyodide/cpu");
  for (const [name, text] of Object.entries(files)) python.FS.writeFile("/home/pyodide/" + name, text);
  python.runPython(ANSWER);
  return python.globals.get("answer");
}

onmessage = async ({ data }) => {
  try {
    if (data.files) { ready = start(data.files); await ready; postMessage({ ready: true }); return; }
    const answer = await ready;
    postMessage({ id: data.id, ...JSON.parse(answer(data.kind, data.text)) });
  } catch (error) {
    postMessage({ id: data.id, failed: String(error.message ?? error).trim().split("\n").at(-1) });
  }
};
