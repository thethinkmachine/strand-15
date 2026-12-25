/* Run a multi-tape Turing machine from a table of rules. Compiled by turing.py when there is a C compiler. */
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#define TAPES 16
typedef unsigned __int128 Key; /* the state, then 7 bits for each symbol read */
typedef struct { Key key; int32_t to; uint8_t used, write[TAPES]; int8_t move[TAPES]; } Rule;
typedef struct { Rule *rules; uint64_t mask; int tapes; int64_t cells; uint8_t *tape[TAPES]; int64_t end[TAPES]; } Machine;

static uint64_t hash(Key k) {
    uint64_t h = (uint64_t)k * 0x9E3779B97F4A7C15ull ^ (uint64_t)(k >> 64) * 0xC2B2AE3D27D4EB4Full;
    return h ^ (h >> 29);
}

/* each row: state, next state, symbols read, symbols written, moves */
Machine *machine_new(int tapes, int count, const int32_t *rows, int64_t cells) {
    Machine *m = calloc(1, sizeof *m);
    uint64_t size = 1;
    while (size < (uint64_t)count * 8) size <<= 1;
    m->rules = calloc(size, sizeof(Rule));
    m->mask = size - 1; m->tapes = tapes; m->cells = cells;
    for (int t = 0; t < tapes; t++) m->tape[t] = calloc(cells, 1);
    for (int i = 0; i < count; i++) {
        const int32_t *row = rows + (size_t)i * (2 + 3 * tapes);
        Key k = row[0];
        for (int t = 0; t < tapes; t++) k = k << 7 | row[2 + t];
        uint64_t at = hash(k) & m->mask;
        while (m->rules[at].used) at = (at + 1) & m->mask;
        Rule *r = &m->rules[at];
        r->used = 1; r->key = k; r->to = row[1];
        for (int t = 0; t < tapes; t++) { r->write[t] = row[2 + tapes + t]; r->move[t] = row[2 + 2 * tapes + t]; }
    }
    return m;
}

void machine_free(Machine *m) {
    for (int t = 0; t < m->tapes; t++) free(m->tape[t]);
    free(m->rules); free(m);
}

/* *state goes in as the first state and comes out as the last, or -1 if a head left the tape */
int64_t machine_run(Machine *m, const uint8_t *word, int64_t length, int *state, int halt, int64_t max) {
    int64_t head[TAPES] = {0}, steps = 0;
    if (length >= m->cells) { *state = -1; return 0; }
    for (int t = 0; t < m->tapes; t++) { memset(m->tape[t], 0, m->end[t]); m->end[t] = 1; }
    memcpy(m->tape[0], word, length); m->end[0] = length + 1;
    while (*state != halt && steps < max) {
        Key k = *state;
        for (int t = 0; t < m->tapes; t++) k = k << 7 | m->tape[t][head[t]];
        uint64_t at = hash(k) & m->mask;
        while (m->rules[at].used && m->rules[at].key != k) at = (at + 1) & m->mask;
        if (!m->rules[at].used) return steps;
        const Rule *r = &m->rules[at];
        for (int t = 0; t < m->tapes; t++) {
            m->tape[t][head[t]] = r->write[t];
            head[t] += r->move[t];
            if (head[t] < 0 || head[t] >= m->cells) { *state = -1; return steps; }
            if (head[t] >= m->end[t]) m->end[t] = head[t] + 1;
        }
        *state = r->to; steps++;
    }
    return steps;
}

const uint8_t *machine_tape(Machine *m, int t) { return m->tape[t]; }
int64_t machine_tape_length(Machine *m, int t) { return m->end[t]; }
