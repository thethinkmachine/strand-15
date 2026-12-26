"""Stage zero only. Once loom.asm exists, the native compiler can rebuild it."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "programs" / "lab"


def compile_loom(source):
    lines = [".width 16", ".var " + " ".join("v" + c for c in "abcdefghijklmnopqrstuvwxyz"), ".array buf 256", "JMP fnM"]
    tokens = iter(source)
    labels = []
    count = 0
    ops = {"+": "ADD", "-": "SUB", "*": "MUL", "&": "AND"}
    for c in tokens:
        if c.isspace():
            continue
        if c == "@":
            lines.append("fn" + next(tokens) + ":")
        elif c == ";":
            lines.append("RET")
        elif c == "$":
            lines.append("HLT")
        elif c == "#":
            digits = ""
            while (d := next(tokens)) != ";":
                digits += d
            lines.extend(["LDA #" + digits, "PUSH"])
        elif c == '"':
            while (s := next(tokens)) != '"':
                lines.extend(["LDA #10" if s == "|" else "LDA #'" + s + "'", "OUT"])
        elif c == ":":
            lines.extend(["POP", "STA v" + next(tokens)])
        elif c.islower():
            lines.extend(["LDA v" + c, "PUSH"])
        elif c.isupper():
            lines.append("CALL fn" + c)
        elif c in ops:
            lines.extend(["POP", "TAX", "POP", ops[c] + " X", "PUSH"])
        elif c == ">":
            lines.extend(["POP", "SHR", "PUSH"])
        elif c == "?":
            lines.extend(["LDA #0", "IN", "PUSH"])
        elif c == ".":
            lines.extend(["POP", "OUT"])
        elif c == "^":
            lines.extend(["POP", "ADD #buf", "TAX", "LDA *X", "PUSH"])
        elif c == "%":
            lines.extend(["POP", "ADD #buf", "TAX", "POP", "STA *X"])
        elif c in "[{":
            count += 1
            label = f"L{count:05o}"
            labels.append(label)
            lines.extend(["POP", "CMP #0", "BNE " + label] if c == "[" else [label + ":"])
        elif c in "]}":
            label = labels.pop()
            lines.extend([label + ":"] if c == "]" else ["POP", "CMP #0", "BNE " + label])
        else:
            raise ValueError(c)
    assert not labels
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    (ROOT / "loom.asm").write_text(compile_loom((ROOT / "loom.loom").read_text()), encoding="utf8")
