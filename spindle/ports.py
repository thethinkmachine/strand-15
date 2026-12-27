"""Reuse the lab algorithms without a second implementation of chess or XOR."""

import re


def ports(root):
    chess = (root.parent / "programs/chess.c").read_text()
    # State is lazy-initialized on first launch. Keep array bases addressable
    # by both the S15 compiler and the native build.
    rules = chess[chess.index("word valid(") : chess.index("void square(")]
    rules = re.sub(r"\bcommit\b", "apply", rules)
    chess = (
        """
word board[128];
word moved[128];
word king[9];
word order[8];
word cost[7];
word dirs[8];
word leaps[8];
word side,ep,half,ply,promotion,bestA,bestB,pick,matchstate;
"""
        + rules
    )
    neural = (root.parent / "programs/lab/neural.c").read_text()
    net = neural[neural.index("word predict(") : neural.index("void report(")]
    net = net.replace("return bias[j] + left[j]*a + right[j]*b < 32768;", "word z=bias[j] + left[j]*a + right[j]*b;return z<32768;")
    return (
        chess
        + """
word bias[3];
word left[3];
word right[3];
word epoch,changes;
"""
        + net
    )
