// A tour of the language: sorting, recursion, pointers, arrays and printing numbers.
//   strand15 run programs/tour.c --text
#width 16
word a[] = {34, 7, 23, 32, 5, 62, 32, 7, 2, 78, 25};
const N = 11;
word fact(word n) { if (n < 2) return 1; return n * fact(n - 1); }
word fib(word n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }
void swap(word p, word q) { word t = *p; *p = *q; *q = t; }
void sort(word lo, word hi) {        // quicksort, both ends included
  if (lo >= hi) return;
  word m = lo, i;
  for (i = lo; i < hi; i++) if (a[i] < a[hi]) { swap(&a[i], a + m); m++; }
  swap(a + m, a + hi);
  if (m > lo) sort(lo, m - 1);
  sort(m + 1, hi);
}
void number(word n) { if (n > 9) number(n / 10); out('0' + n % 10); }
word power(word b, word e) { word r = 1; while (e) { if (e & 1) r *= b; b *= b; e >>= 1; } return r; }
void main() {
  word i, loc[4];
  sort(0, N - 1);
  for (i = 0; i < N; i++) { number(a[i]); say(" "); }
  say("\nfact "); number(fact(8)); say(" fib "); number(fib(12)); say(" pow "); number(power(3, 9));
  for (i = 0; i < 4; ++i) loc[i] = 1 << i * 3;
  loc[2] += 5; say(" loc "); number(loc[0] + loc[1] + loc[2] + loc[3]);
  say(" logic "); number((3 > 2 && !(1 == 2)) + (5 <= 5) * 2 + ((7 ^ 2) >> 1) * 10 + (~0 == 65535 ? 100 : 0));
  i = 5; say(" post "); number(i++ * 10 + i); number(i-- - 1); number(-1 / 1000);
  while (1) { if (++i > 9) break; if (i % 2) continue; out('x'); }
}
