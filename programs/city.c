// Grand Tape Auto VI. An open city by the sea, seen from above, for two partners in crime. A parody.
// It draws on the screen and reads the keyboard of docs/screen.md. The arrows move, Space shoots or robs, E gets in or out,
// Q changes places, F is focus, and Enter starts again.
// The first frame has all the pictures, kept as shapes. After that a frame is the view, the 4 x 3 blocks in it, and a place,
// a shape and a colour for everything that moves. A shape leaves out the colour of what is painted, so a car has the one it is placed in.
#width 16
// Blocks of the map
const SAND = 1; const SWAMP = 2; const PARK = 3; const SHOP = 8; const GARAGE = 9; const BANK = 10; const HOSPITAL = 11; const BRIDGE = 12;
// Pictures of what moves
const COP = 2; const SHIP = 4; const WALK = 6; const ADA = 8; const GATOR = 10; const HELI = 11; const BANG = 13; const LYING = 14;
const STAR = 15; const PIN = 17; const LETTERS = 18; const NONE = 999;
const ICE = 38; const RED = 42; const BLUE = 50; const PAINT = 54; const TEAL = 62; const PINK = 63; const WHITE = 65; const TAN = 66;
// The ones used most come first, because the RAM head has to walk between them.
word n, e, a, b, cx, cy, gx, gy, k, q, t, d, state, face, kind, ink, flip, offx, offy, X, Y, tick, no, cell, type, stars, ride, slow, seen, down, seed, i, p;
word near[12];                            // the blocks in view
word on[11], ex[11], ey[11], to[11], hue[11], free[11];   // 0 parked, 1-3 traffic, 4-5 police, 6-7 people or alligators, 8 a boat, 9 the partner, 10 a bang
word px, py, vx, vy, dir, coat, key, held, tap, heat, quiet, event, grab, hits, wait, both;   // place and speed in eighths, speeds 128 too high
word hp, focus, money, fans, job, who, robbing, closed, target, drop, camx, camy, fade, sent, corner, wet, go, act, focusing, was, said;
word goals[] = {134, 0, 37, 101, 98, 156, 93, 21, 21};
// 0 sea, 1 beach, 2 swamp, 3 park, 4-7 houses, 8 shop, 9 garage, 10 bank, 11 hospital, 12 bridge, 13 a hotel
word map[] = {
     2,  2,  2,  2,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,
     2,  2,  2,  2,  3, 13,  5,  6,  7,  4,  5,  1,  0,  0,  0,  0,
     2,  2,  2,  2,  5,  8,  7,  4,  6,  5,  4,  1,  0,  0,  0,  0,
     2,  2,  2,  2,  4,  5,  7,  6,  7,  7, 11,  1,  0,  0,  0,  0,
     2,  2,  2,  2,  3,  4,  7,  6,  7,  7,  4,  1,  0,  4,  6,  0,
     2,  2,  2,  2,  5,  8,  4,  7,  7,  5,  4, 12, 12, 10,  4,  0,
     2,  2,  2,  2,  4,  9,  5,  4,  6,  7,  5,  1,  0,  3,  5,  0,
     2,  2,  2,  2,  3,  5,  6,  5,  4,  8,  3,  1,  0,  0,  0,  0,
     2,  2,  2,  2,  4,  6,  8,  4,  5,  6,  6,  1,  0,  0,  0,  0,
     2,  2,  2,  2,  5,  3,  4,  7,  6,  5,  4,  1,  0,  0,  0,  0,
     2,  2,  2,  2,  6,  5,  9,  4,  5,  8,  4,  1,  0,  0,  0,  0,
     2,  2,  2,  2,  3,  3,  4,  5,  6,  8,  5,  1,  0,  0,  0,  0,
     2,  2,  2,  2,  1,  1,  1,  1,  1,  1,  1,  1,  0,  0,  0,  0,
     2,  2,  2,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,
     2,  2,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,
     0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0};
word halted[] = {0, 1, 2, 3, 4, 5, NONE};
word rejected[] = {6, 4, 7, 4, 8, 3, 4, 5, NONE};
// ---- drawn by scripts/draw_city.py ----
const GROUND = 35; const COLOURS = 66; const DRAWN = 1704;
word palette[] = {
    0x4a4b, 0xff0c, 0xde58, 0xbd55, 0x2cca, 0x664d, 0x9b49, 0x1d59, 0x14b7, 0x8f5d,
    0xff14, 0xf651, 0x4c4c, 0x3b8b, 0xa5ab, 0x6e0c, 0x556a, 0xfcf8, 0xcb52, 0x76d9,
    0x3cd3, 0xff11, 0xccc9, 0x9c9b, 0x5a94, 0xf79d, 0xad15, 0x6b2f, 0xd758, 0x7d50,
    0x471d, 0xfb8b, 0x39a9, 0xfd90, 0xc44c, 0xdfdf, 0xf992, 0x475f, 0xb39f, 0x57f2,
    0xfc86, 0xf988, 0xffff, 0x20c6, 0xff96, 0xed91, 0x4964, 0xfe88, 0x3909, 0x431f,
    0x6506, 0x320c, 0x3ad4, 0xfa0e, 0x2658, 0xfe86, 0xffdf, 0x829c, 0xfc04, 0x339e,
    0x668c, 0x2698, 0xfa94, 0xf79f, 0xffdf, 0xc58e};
word pictures[] = {
    43, 19, 0x8000, 0x0fff, 0xa11c, 0x0009, 0x915e, 0x0005, 0x9242, 0x0006, 0xa3ae, 0x0009, 0x93f0, 0x0005, 0x94d4, 0x0006,
    0xa60c, 0x0009, 0x964e, 0x0005, 0x976a, 0x0006, 0xa89e, 0x0009, 0x98e0, 0x0005, 0x99c4, 0x0006, 0xab30, 0x0009, 0x9b72, 0x0005,
    0x9c56, 0x0006, 0xad8e, 0x0009, 0x9dd0, 0x0005, 0x9eec, 0x0006, 31, 0xb000, 0x0fff, 0xc188, 0x004d, 0xc3a8, 0x004b, 0xcb04,
    0x0049, 0xce24, 0x004f, 0xc54f, 0x0186, 0x050f, 0x2184, 0x054e, 0x2106, 0xb511, 0x2180, 0xb5ce, 0x2006, 0xc8ed, 0x0186, 0x48ad,
    0x1184, 0x48ec, 0x1106, 0xb8af, 0x2180, 0xb96c, 0x2006, 0x259a, 0x11c3, 0x6ab5, 0x21c3, 0x7ba1, 0x0141, 0x5b1e, 0x0047, 0x5a61,
    0x0181, 0x6a9f, 0x0005, 0x5b9e, 0x0041, 0x5ba4, 0x0041, 0x6b21, 0x0001, 0x7237, 0x0141, 0x51b4, 0x0047, 0x50f7, 0x0181, 0x6135,
    0x0005, 0x5234, 0x0041, 0x523a, 0x0041, 0x61b7, 0x0001, 15, 0xd000, 0x0fff, 0xe204, 0x01d5, 0xe6a2, 0x0257, 0xeb88, 0x0219,
    0xf19e, 0x0140, 0xf121, 0x01c0, 0xf1e4, 0x0100, 0xf78c, 0x0180, 0xf70f, 0x0200, 0xfc30, 0x0180, 0xfbb3, 0x0200, 0x1516, 0x1084,
    0x13ac, 0x1085, 0x1e28, 0x1084, 0x2292, 0x1043, 50, 0x1000, 0x04ff, 0x1500, 0x0ad3, 0x3514, 0x0aeb, 0x4514, 0x002b, 0x4514,
    0x0ac0, 0x4fd4, 0x002b, 0x453f, 0x0ac0, 0x225c, 0x0045, 0x2268, 0x0045, 0x2274, 0x0045, 0x2709, 0x0141, 0x2a09, 0x0141, 0x2d09,
    0x0141, 0x3055, 0x0042, 0x3155, 0x0042, 0x3355, 0x0042, 0x3455, 0x0042, 0x3541, 0x0081, 0x3545, 0x0081, 0x354d, 0x0081, 0x3551,
    0x0081, 0x0618, 0x18e3, 0x1c9a, 0x104d, 0x16ec, 0x104b, 0xc628, 0x08c2, 0xca58, 0x00a3, 0xa964, 0x128a, 0xf9e6, 0x1186, 0xba69,
    0x2080, 0x781e, 0x0141, 0x579b, 0x0047, 0x56de, 0x0181, 0x671c, 0x0005, 0x581b, 0x0041, 0x5821, 0x0041, 0x679e, 0x0001, 0x78b5,
    0x0141, 0x5832, 0x0047, 0x5775, 0x0181, 0x67b3, 0x0005, 0x58b2, 0x0041, 0x58b8, 0x0041, 0x6835, 0x0001, 0x7d73, 0x0141, 0x5cf0,
    0x0047, 0x5c33, 0x0181, 0x6c71, 0x0005, 0x5d70, 0x0041, 0x5d76, 0x0041, 0x6cf3, 0x0001, 48, 0x1000, 0x04ff, 0x1500, 0x0ad3,
    0x3514, 0x0aeb, 0x4514, 0x002b, 0x4514, 0x0ac0, 0x4fd4, 0x002b, 0x453f, 0x0ac0, 0x225c, 0x0045, 0x2268, 0x0045, 0x2274, 0x0045,
    0x2709, 0x0141, 0x2a09, 0x0141, 0x2d09, 0x0141, 0x3055, 0x0042, 0x3155, 0x0042, 0x3355, 0x0042, 0x3455, 0x0042, 0x3541, 0x0081,
    0x3545, 0x0081, 0x354d, 0x0081, 0x3551, 0x0081, 0x169a, 0x28e4, 0x2618, 0x1663, 0xa618, 0x1023, 0xa618, 0x1640, 0x3c98, 0x1263,
    0x6c58, 0x2023, 0x4cda, 0x2082, 0x4cdf, 0x2082, 0x4ce4, 0x2082, 0x4ce9, 0x2082, 0x4cee, 0x2082, 0x4cf3, 0x2082, 0x4cf8, 0x2082,
    0x4e1a, 0x2082, 0x4e1f, 0x2082, 0x4e24, 0x2082, 0x4e29, 0x2082, 0x4e2e, 0x2082, 0x4e33, 0x2082, 0x4e38, 0x2082, 0xa79f, 0x1291,
    0xf7e0, 0x120f, 0xb862, 0x2004, 0xb929, 0x2004, 0x0a9c, 0x2084, 0x0aa4, 0x2084, 0x3734, 0x1104, 52, 0x1000, 0x04ff, 0x1500,
    0x0ad3, 0x3514, 0x0aeb, 0x4514, 0x002b, 0x4514, 0x0ac0, 0x4fd4, 0x002b, 0x453f, 0x0ac0, 0x225c, 0x0045, 0x2268, 0x0045, 0x2274,
    0x0045, 0x2709, 0x0141, 0x2a09, 0x0141, 0x2d09, 0x0141, 0x3055, 0x0042, 0x3155, 0x0042, 0x3355, 0x0042, 0x3455, 0x0042, 0x3541,
    0x0081, 0x3545, 0x0081, 0x354d, 0x0081, 0x3551, 0x0081, 0x169a, 0x28e4, 0x4618, 0x1663, 0xa618, 0x1023, 0xa618, 0x1640, 0x5c98,
    0x1263, 0x5c58, 0x2023, 0x4cda, 0x2082, 0x4cdf, 0x2082, 0x4ce4, 0x2082, 0x4ce9, 0x2082, 0x4cee, 0x2082, 0x4cf3, 0x2082, 0x4cf8,
    0x2082, 0x4e1a, 0x2082, 0x4e1f, 0x2082, 0x4e24, 0x2082, 0x4e29, 0x2082, 0x4e2e, 0x2082, 0x4e33, 0x2082, 0x4e38, 0x2082, 0xa71c,
    0x105b, 0xa81c, 0x105b, 0x599e, 0x1186, 0xaa20, 0x1082, 0x7ab3, 0x0141, 0x5a30, 0x0047, 0x5973, 0x0181, 0x69b1, 0x0005, 0x5ab0,
    0x0041, 0x5ab6, 0x0041, 0x6a33, 0x0001, 46, 0x1000, 0x04ff, 0x1500, 0x0ad3, 0x3514, 0x0aeb, 0x4514, 0x002b, 0x4514, 0x0ac0,
    0x4fd4, 0x002b, 0x453f, 0x0ac0, 0x225c, 0x0045, 0x2268, 0x0045, 0x2274, 0x0045, 0x2709, 0x0141, 0x2a09, 0x0141, 0x2d09, 0x0141,
    0x3055, 0x0042, 0x3155, 0x0042, 0x3355, 0x0042, 0x3455, 0x0042, 0x3541, 0x0081, 0x3545, 0x0081, 0x354d, 0x0081, 0x3551, 0x0081,
    0x169a, 0x28e4, 0x6618, 0x1663, 0xa618, 0x1023, 0xa618, 0x1640, 0x7c98, 0x1263, 0x6c58, 0x2023, 0x4cda, 0x2082, 0x4cdf, 0x2082,
    0x4ce4, 0x2082, 0x4ce9, 0x2082, 0x4cee, 0x2082, 0x4cf3, 0x2082, 0x4cf8, 0x2082, 0x4e1a, 0x2082, 0x4e1f, 0x2082, 0x4e24, 0x2082,
    0x4e29, 0x2082, 0x4e2e, 0x2082, 0x4e33, 0x2082, 0x4e38, 0x2082, 0x771c, 0x11c9, 0xa75d, 0x1047, 0x27ac, 0x21c7, 0x782e, 0x10c3,
    0x2a5c, 0x2055, 60, 0x1000, 0x04ff, 0x1500, 0x0ad3, 0x3514, 0x0aeb, 0x4514, 0x002b, 0x4514, 0x0ac0, 0x4fd4, 0x002b, 0x453f,
    0x0ac0, 0x225c, 0x0045, 0x2268, 0x0045, 0x2274, 0x0045, 0x2709, 0x0141, 0x2a09, 0x0141, 0x2d09, 0x0141, 0x3055, 0x0042, 0x3155,
    0x0042, 0x3355, 0x0042, 0x3455, 0x0042, 0x3541, 0x0081, 0x3545, 0x0081, 0x354d, 0x0081, 0x3551, 0x0081, 0x169a, 0x28e4, 0x8618,
    0x13e3, 0xa618, 0x1023, 0xa618, 0x13c0, 0x9a18, 0x14e3, 0x79d8, 0x2023, 0x4a5a, 0x2082, 0x4a5f, 0x2082, 0x4a64, 0x2082, 0x4a69,
    0x2082, 0x4a6e, 0x2082, 0x4a73, 0x2082, 0x4a78, 0x2082, 0x4b9a, 0x2082, 0x4b9f, 0x2082, 0x4ba4, 0x2082, 0x4ba9, 0x2082, 0x4bae,
    0x2082, 0x4bb3, 0x2082, 0x4bb8, 0x2082, 0x4cda, 0x2082, 0x4cdf, 0x2082, 0x4ce4, 0x2082, 0x4ce9, 0x2082, 0x4cee, 0x2082, 0x4cf3,
    0x2082, 0x4cf8, 0x2082, 0x4e1a, 0x2082, 0x4e1f, 0x2082, 0x4e24, 0x2082, 0x4e29, 0x2082, 0x4e2e, 0x2082, 0x4e33, 0x2082, 0x4e38,
    0x2082, 0x971e, 0x12d7, 0x87a0, 0x11d3, 0xa7e6, 0x1141, 0xa7ec, 0x1141, 0xa868, 0x1043, 54, 0x1000, 0x04ff, 0x1500, 0x0ad3,
    0x3514, 0x0aeb, 0x4514, 0x002b, 0x4514, 0x0ac0, 0x4fd4, 0x002b, 0x453f, 0x0ac0, 0x225c, 0x0045, 0x2268, 0x0045, 0x2274, 0x0045,
    0x2709, 0x0141, 0x2a09, 0x0141, 0x2d09, 0x0141, 0x3055, 0x0042, 0x3155, 0x0042, 0x3355, 0x0042, 0x3455, 0x0042, 0x3541, 0x0081,
    0x3545, 0x0081, 0x354d, 0x0081, 0x3551, 0x0081, 0x169a, 0x28e4, 0xa618, 0x1663, 0xa618, 0x1023, 0xa618, 0x1640, 0xbc98, 0x1263,
    0x5c58, 0x2023, 0x4cda, 0x2082, 0x4cdf, 0x2082, 0x4ce4, 0x2082, 0x4ce9, 0x2082, 0x4cee, 0x2082, 0x4cf3, 0x2082, 0x4cf8, 0x2082,
    0x4e1a, 0x2082, 0x4e1f, 0x2082, 0x4e24, 0x2082, 0x4e29, 0x2082, 0x4e2e, 0x2082, 0x4e33, 0x2082, 0x4e38, 0x2082, 0x571c, 0x239b,
    0xc79e, 0x2297, 0x8820, 0x2003, 0x8823, 0x2080, 0x88e0, 0x2003, 0x88e0, 0x20c0, 0x89a0, 0x2003, 0x8827, 0x20c0, 0x88e7, 0x2003,
    0x882a, 0x2180, 0x682e, 0x2180, 0x6831, 0x2180, 0x68ee, 0x2003, 50, 0x1000, 0x04ff, 0x1500, 0x0ad3, 0x3514, 0x0aeb, 0x4514,
    0x002b, 0x4514, 0x0ac0, 0x4fd4, 0x002b, 0x453f, 0x0ac0, 0x225c, 0x0045, 0x2268, 0x0045, 0x2274, 0x0045, 0x2709, 0x0141, 0x2a09,
    0x0141, 0x2d09, 0x0141, 0x3055, 0x0042, 0x3155, 0x0042, 0x3355, 0x0042, 0x3455, 0x0042, 0x3541, 0x0081, 0x3545, 0x0081, 0x354d,
    0x0081, 0x3551, 0x0081, 0x169a, 0x28e4, 0xb618, 0x1663, 0xa618, 0x1023, 0xa618, 0x1640, 0xcc98, 0x1263, 0x9c58, 0x2023, 0x4cda,
    0x2082, 0x4cdf, 0x2082, 0x4ce4, 0x2082, 0x4ce9, 0x2082, 0x4cee, 0x2082, 0x4cf3, 0x2082, 0x4cf8, 0x2082, 0x4e1a, 0x2082, 0x4e1f,
    0x2082, 0x4e24, 0x2082, 0x4e29, 0x2082, 0x4e2e, 0x2082, 0x4e33, 0x2082, 0x4e38, 0x2082, 0xc71e, 0x1397, 0x98a2, 0x218d, 0x97e5,
    0x20c8, 0x4827, 0x3044, 0xca23, 0x2083, 0xca2b, 0x2083, 0x6772, 0x2041, 0x5834, 0x2041, 0x88f2, 0x2041, 48, 0x1000, 0x04ff,
    0x1500, 0x0ad3, 0x3514, 0x0aeb, 0x4514, 0x002b, 0x4514, 0x0ac0, 0x4fd4, 0x002b, 0x453f, 0x0ac0, 0x225c, 0x0045, 0x2268, 0x0045,
    0x2274, 0x0045, 0x2709, 0x0141, 0x2a09, 0x0141, 0x2d09, 0x0141, 0x3055, 0x0042, 0x3155, 0x0042, 0x3355, 0x0042, 0x3455, 0x0042,
    0x3541, 0x0081, 0x3545, 0x0081, 0x354d, 0x0081, 0x3551, 0x0081, 0x169a, 0x28e4, 0xd618, 0x1663, 0xa618, 0x1023, 0xa618, 0x1640,
    0xec98, 0x1263, 0x8c58, 0x2023, 0x4cda, 0x2082, 0x4cdf, 0x2082, 0x4ce4, 0x2082, 0x4ce9, 0x2082, 0x4cee, 0x2082, 0x4cf3, 0x2082,
    0x4cf8, 0x2082, 0x4e1a, 0x2082, 0x4e1f, 0x2082, 0x4e24, 0x2082, 0x4e29, 0x2082, 0x4e2e, 0x2082, 0x4e33, 0x2082, 0x4e38, 0x2082,
    0xe722, 0x13cf, 0x07a5, 0x3049, 0x07a5, 0x3141, 0x08e5, 0x3049, 0x08ed, 0x3141, 0x0a25, 0x3049, 0x0729, 0x33c1, 44, 0x1000,
    0x04ff, 0x1500, 0x0ad3, 0x3514, 0x0aeb, 0x4514, 0x002b, 0x4514, 0x0ac0, 0x4fd4, 0x002b, 0x453f, 0x0ac0, 0x225c, 0x0045, 0x2268,
    0x0045, 0x2274, 0x0045, 0x2709, 0x0141, 0x2a09, 0x0141, 0x2d09, 0x0141, 0x3055, 0x0042, 0x3155, 0x0042, 0x3355, 0x0042, 0x3455,
    0x0042, 0x3541, 0x0081, 0x3545, 0x0081, 0x354d, 0x0081, 0x3551, 0x0081, 0x169a, 0x28e4, 0xa618, 0x1663, 0xa618, 0x1023, 0xa618,
    0x1640, 0xbc98, 0x1263, 0xac58, 0x2023, 0x4cda, 0x2082, 0x4cdf, 0x2082, 0x4ce4, 0x2082, 0x4ce9, 0x2082, 0x4cee, 0x2082, 0x4cf3,
    0x2082, 0x4cf8, 0x2082, 0x4e1a, 0x2082, 0x4e1f, 0x2082, 0x4e24, 0x2082, 0x4e29, 0x2082, 0x4e2e, 0x2082, 0x4e33, 0x2082, 0x4e38,
    0x2082, 0xb722, 0x23cf, 0xa767, 0x2345, 0xa863, 0x214d, 27, 0x8000, 0x0fff, 0xa11c, 0x0009, 0x915e, 0x0005, 0x9242, 0x0006,
    0xa3ae, 0x0009, 0x93f0, 0x0005, 0x94d4, 0x0006, 0xa60c, 0x0009, 0x964e, 0x0005, 0x976a, 0x0006, 0xa89e, 0x0009, 0x98e0, 0x0005,
    0x99c4, 0x0006, 0xab30, 0x0009, 0x9b72, 0x0005, 0x9c56, 0x0006, 0xad8e, 0x0009, 0x9dd0, 0x0005, 0x9eec, 0x0006, 0x1000, 0x04ff,
    0x3500, 0x007f, 0x9580, 0x00bf, 0x3000, 0x003f, 0x2244, 0x0045, 0x2254, 0x0045, 0x2264, 0x0045, 0x2274, 0x0045, 49, 0x1000,
    0x04ff, 0x1500, 0x0ad3, 0x3514, 0x0aeb, 0x4514, 0x002b, 0x4514, 0x0ac0, 0x4fd4, 0x002b, 0x453f, 0x0ac0, 0x225c, 0x0045, 0x2268,
    0x0045, 0x2274, 0x0045, 0x2709, 0x0141, 0x2a09, 0x0141, 0x2d09, 0x0141, 0x3055, 0x0042, 0x3155, 0x0042, 0x3355, 0x0042, 0x3455,
    0x0042, 0x3541, 0x0081, 0x3545, 0x0081, 0x354d, 0x0081, 0x3551, 0x0081, 0x169a, 0x28e4, 0xc618, 0x2663, 0xa618, 0x1023, 0xa618,
    0x1640, 0x9c98, 0x1263, 0x5c58, 0x2023, 0x4cda, 0x2082, 0x4cdf, 0x2082, 0x4ce4, 0x2082, 0x4ce9, 0x2082, 0x4cee, 0x2082, 0x4cf3,
    0x2082, 0x4cf8, 0x2082, 0x4e1a, 0x2082, 0x4e1f, 0x2082, 0x4e24, 0x2082, 0x4e29, 0x2082, 0x4e2e, 0x2082, 0x4e33, 0x2082, 0x4e38,
    0x2082, 0x571c, 0x2202, 0x58df, 0x20c2, 0x59a2, 0x2082, 0x58e5, 0x20c2, 0x5728, 0x2202, 0x672e, 0x2048, 0x67b1, 0x2202, 0x69ee,
    0x2048, 0, 19, 0x8000, 0x0fff, 0xa12d, 0x0009, 0x916f, 0x0005, 0x9253, 0x0006, 0xa38b, 0x0009, 0x93cd, 0x0005, 0x94e9,
    0x0006, 0xa61d, 0x0009, 0x965f, 0x0005, 0x9743, 0x0006, 0xa8af, 0x0009, 0x98f1, 0x0005, 0x99d5, 0x0006, 0xab0d, 0x0009, 0x9b4f,
    0x0005, 0x9c6b, 0x0006, 0xad9f, 0x0009, 0x9de1, 0x0005, 0x9ec5, 0x0006, 13, 0xc044, 0x2347, 0xf005, 0x73c5, 0xf084, 0x72c7,
    0x4105, 0x3085, 0x42c5, 0x3045, 0xd005, 0x2001, 0xd009, 0x2001, 0xa3c5, 0x2001, 0xa3c9, 0x2001, 0xc0c3, 0x2080, 0xc0cc, 0x2080,
    0xc283, 0x2080, 0xc28c, 0x2080, 13, 0xc101, 0x21cd, 0xf140, 0x714f, 0xf102, 0x71cb, 0x4149, 0x3142, 0x4143, 0x3141, 0xd14f,
    0x2040, 0xd24f, 0x2040, 0xa140, 0x2040, 0xa240, 0x2040, 0xc0ca, 0x2002, 0xc30a, 0x2002, 0xc0c3, 0x2002, 0xc303, 0x2002, 16,
    0xc044, 0x2347, 0x0005, 0x43c5, 0x0084, 0x42c7, 0xc044, 0x2087, 0xc344, 0x2047, 0x4105, 0x3085, 0xf204, 0x7047, 0xb207, 0x2041,
    0xd005, 0x2001, 0xd009, 0x2001, 0xa3c5, 0x2001, 0xa3c9, 0x2001, 0xc0c3, 0x2080, 0xc0cc, 0x2080, 0xc283, 0x2080, 0xc28c, 0x2080,
    16, 0xc101, 0x21cd, 0x0140, 0x414f, 0x0102, 0x41cb, 0xc10c, 0x21c2, 0xc101, 0x21c1, 0x4149, 0x3142, 0xf106, 0x71c1, 0xb1c6,
    0x2041, 0xd14f, 0x2040, 0xd24f, 0x2040, 0xa140, 0x2040, 0xa240, 0x2040, 0xc0ca, 0x2002, 0xc30a, 0x2002, 0xc0c3, 0x2002, 0xc303,
    0x2002, 7, 0xa345, 0x0085, 0xf007, 0x7041, 0xf086, 0x7043, 0xf105, 0x7245, 0xf184, 0x7187, 0x3146, 0x2183, 0x4186, 0x3043,
    7, 0xa140, 0x0142, 0xf1ce, 0x7041, 0xf18c, 0x70c1, 0xf142, 0x7149, 0xf103, 0x71c6, 0x3184, 0x20c6, 0x4188, 0x30c1, 8,
    0x1345, 0x2005, 0x5286, 0x3081, 0x5288, 0x3041, 0xf185, 0x7105, 0xe1c4, 0x2080, 0xe1cb, 0x2080, 0xe0c6, 0x20c3, 0xf086, 0x2043,
    8, 0x1345, 0x2005, 0x5286, 0x3041, 0x5288, 0x3081, 0xf185, 0x7105, 0xe1c4, 0x2080, 0xe1cb, 0x2080, 0xe0c6, 0x20c3, 0xf086,
    0x2043, 10, 0x1345, 0x2005, 0x5286, 0x3081, 0x5288, 0x3041, 0xf185, 0x7105, 0xe1c4, 0x2080, 0xe1cb, 0x2080, 0xe0c6, 0x20c3,
    0xf086, 0x2043, 0xf0c5, 0x2100, 0xf0ca, 0x2100, 10, 0x1345, 0x2005, 0x5286, 0x3041, 0x5288, 0x3081, 0xf185, 0x7105, 0xe1c4,
    0x2080, 0xe1cb, 0x2080, 0xe0c6, 0x20c3, 0xf086, 0x2043, 0xf0c5, 0x2100, 0xf0ca, 0x2100, 10, 0x31c0, 0x3043, 0x3183, 0x30c7,
    0x318a, 0x3005, 0x324a, 0x3005, 0x31ca, 0x3043, 0x018b, 0x3000, 0xe144, 0x1001, 0xe148, 0x1001, 0xe284, 0x1001, 0xe288, 0x1001,
    6, 0xc047, 0x2341, 0x00c5, 0x4185, 0x40c6, 0x3083, 0x0345, 0x4005, 0x2206, 0x3003, 0x4180, 0x200f, 6, 0xc047, 0x2341,
    0x00c5, 0x4185, 0x40c6, 0x3083, 0x0345, 0x4005, 0x2206, 0x3003, 0x4007, 0x2301, 6, 0x9045, 0x2345, 0x9141, 0x214d, 0x90c3,
    0x2249, 0x0105, 0x31c5, 0x0144, 0x3147, 0xb186, 0x20c3, 5, 0xe183, 0x20c2, 0xf182, 0x20c1, 0xf146, 0x7144, 0x518b, 0x3043,
    0x524b, 0x3043, 6, 0x00c7, 0x3041, 0x0146, 0x3043, 0x0183, 0x3049, 0x0205, 0x3045, 0x0284, 0x3042, 0x0289, 0x3042, 6,
    0x10c7, 0x3041, 0x1146, 0x3043, 0x1183, 0x3049, 0x1205, 0x3045, 0x1284, 0x3042, 0x1289, 0x3042, 5, 0x5045, 0x21c5, 0x5084,
    0x2147, 0x5246, 0x2043, 0x52c7, 0x2081, 0xb0c6, 0x20c3, 6, 0xc082, 0x2342, 0xc08a, 0x2342, 0xc202, 0x208a, 0xf043, 0x7342,
    0xf04b, 0x7342, 0xf1c3, 0x708a, 8, 0xc082, 0x2342, 0xc08a, 0x2342, 0xc082, 0x208a, 0xc202, 0x208a, 0xf043, 0x7342, 0xf04b,
    0x7342, 0xf043, 0x708a, 0xf1c3, 0x708a, 4, 0xc082, 0x2342, 0xc342, 0x208a, 0xf043, 0x7342, 0xf303, 0x708a, 4, 0xc082,
    0x208a, 0xc086, 0x2342, 0xf043, 0x708a, 0xf047, 0x7342, 8, 0xc082, 0x2342, 0xc082, 0x208a, 0xc202, 0x2048, 0xc342, 0x208a,
    0xf043, 0x7342, 0xf043, 0x708a, 0xf1c3, 0x7048, 0xf303, 0x708a, 8, 0xc082, 0x2342, 0xc082, 0x2088, 0xc342, 0x2088, 0xc10a,
    0x2242, 0xf043, 0x7342, 0xf043, 0x7088, 0xf303, 0x7088, 0xf0cb, 0x7242, 10, 0xc082, 0x2342, 0xc082, 0x208a, 0xc08a, 0x21c2,
    0xc202, 0x2088, 0xc289, 0x2142, 0xf043, 0x7342, 0xf043, 0x708a, 0xf04b, 0x71c2, 0xf1c3, 0x7088, 0xf24a, 0x7142, 6, 0xc08a,
    0x2342, 0xc342, 0x208a, 0xc282, 0x20c2, 0xf04b, 0x7342, 0xf303, 0x708a, 0xf243, 0x70c2, 6, 0xc082, 0x2342, 0xc082, 0x208a,
    0xc342, 0x208a, 0xf043, 0x7342, 0xf043, 0x708a, 0xf303, 0x708a};
// ---- up to here ----

// Far jumps along the program tape cost the most, so everything that happens in each frame is in main, and
// what is rare is in functions before it, the rarest first.
// The page under the picture. Letters go in pieces, each with its length in front. n is the number: an argument would be far away in RAM.
void digit() {
    d = '0'; while (n >= q) { n -= q; d++; }
    if (d > '0') i = 1;
    if (i) { out(15); out(1); out(d); }
}
void number() {
    i = 0;
    if (n > 99) { q = 10000; digit(); q = 1000; digit(); q = 100; digit(); }
    q = 10; digit();
    out(15); out(1); out('0' + n);
}
void status() {
    out(15); out(1); out(12);
    if (job == 0) { out(15); out(41); say("Get into the red car: press E next to it."); }
    else if (job == 1) { out(15); out(32); say("Pick up your partner at the pin."); }
    else if (job == 2) { out(15); out(83); say("Rob a 24H shop, like the one at the pin. Stop there, get out with E and hold Space."); }
    else if (job == 3) { out(15); out(57); say("Lose the police. Respray your car at the garage, or hide."); }
    else if (job == 4) { out(15); out(69); say("Wade into the swamp and take the airboat with E. Mind the alligators."); }
    else if (job == 5) { out(15); out(45); say("Take the boat round to the beach in the east."); }
    else if (job == 6) { out(15); out(27); say("Rob the bank on the island."); }
    else if (job == 7) { out(15); out(34); say("Get to the VI hotel with no stars."); }
    else if (job == 8) { out(15); out(64); say("The story is over, but the city never halts. Deliver to the pin."); }
    if (was == 1) { out(15); out(10); say("\nJob done!"); }
    else if (was == 2) { out(15); out(32); say("\nYou took it. The owner saw you."); }
    else if (was == 3) { out(15); out(8); say("\nCrunch!"); }
    else if (was == 4) { out(15); out(23); say("\nThe police rammed you."); }
    else if (was == 5) { out(15); out(20); say("\nShots fired at you."); }
    else if (was == 6) { out(15); out(22); say("\nAn alligator bit you."); }
    else if (was == 7) { out(15); out(28); say("\nHey! That was a pedestrian."); }
    else if (was == 8) { out(15); out(6); say("\nBang!"); }
    else if (was == 9) { out(15); out(48); say("\nHALTED. Off to the hospital, which is not free."); }
    else if (was == 10) { out(15); out(51); say("\nREJECTED. The police kept a quarter of your money."); }
    else if (was == 11) { out(15); out(14); say("\nYou split up."); }
    else if (was == 12) { out(15); out(21); say("\nGive me the money..."); }
    else if (was == 13) { out(15); out(24); say("\nYou robbed it! Now run."); }
    else if (was == 14) { out(15); out(41); say("\nA new colour. Nobody is looking for you."); }
    else if (was == 15) { out(15); out(42); say("\nThat was the big one. Tape City is yours."); }
    else if (was == 16) { out(15); out(17); say("\nDelivered! +$250"); }
    else if (was == 17) { out(15); out(16); say("\nTogether again."); }
    out(15); out(2); say("\n$"); n = money; number(); if (money) { out(15); out(1); out('0'); }
    out(15); out(8); say("  Stars "); n = stars; number(); out(15); out(9); say("  Health "); n = hp; number(); out(15); out(8); say("  Focus "); n = focus; number();
    if (who) { out(15); out(4); say("\nAda"); if (both) { out(15); out(7); say(" and Al"); } }
    else { out(15); out(3); say("\nAl"); if (both) { out(15); out(8); say(" and Ada"); } }
    out(15); out(2); say("  "); n = fans; number(); out(15); out(10); say(" followers");
    // Which way to the pin, in blocks
    a = (target & 15) - (X >> 5); b = (target >> 4) - (Y >> 5);
    if (a || b) { out(15); out(5); say("  Pin"); }
    if (a & 0x8000) { out(15); out(1); out(' '); n = -a; number(); out(15); out(5); say(" west"); } else if (a) { out(15); out(1); out(' '); n = a; number(); out(15); out(5); say(" east"); }
    if (b & 0x8000) { out(15); out(1); out(' '); n = -b; number(); out(15); out(6); say(" north"); } else if (b) { out(15); out(1); out(' '); n = b; number(); out(15); out(6); say(" south"); }
}

void random() { seed = seed*25173 + 13849; q = seed >> 7; }

void crime(word much, word what) { heat += much; if (heat > 55) heat = 55; event = what; quiet = 0; fans += much; }
void hurt(word much, word what) {
    if (down) return;
    if (hp > much) { hp -= much; event = what; }
    else { hp = 0; down = 1; }
}
void next(word pay) { money += pay; fans += 25; job++; event = 1; }

// Something new comes in, just out of view
void enter() {
    random();
    a = X & 0xffe0; b = Y & 0xffe0;
    if (q & 1) { if (q & 2) a += 64; else a -= 64; if (q & 4) b += 32; }
    else { if (q & 2) b += 64; else b -= 64; if (q & 4) a += 32; }
    if (e == 8 && job == 4) { a = 64; b = 192; }       // the airboat of the fifth job
    if (a > 479 || b > 479) return;
    find(); state = 1;
    if (e < 6) {
        if (t < PARK || t == BRIDGE) return;
        k = 2; a += 2; b += 2; if (q & 8) { a += 6; b += 6; k = 0; }
        hue[e] = PAINT + (q >> 4 & 7); free[e] = 0;
        if (e == 5 && stars > 4) state = 2;
    } else if (e == 8) {
        if (t && t != SWAMP) return;
        a += 16; b += 22; k = 1; hue[e] = WHITE; if (t) hue[e] = TAN;
    } else {
        if (t == 0 || t == BRIDGE) return;
        if (t == SWAMP) state = 2;
        a += 11; b += 11; hue[e] = PAINT + (q >> 4 & 7);
    }
    if (a - X + 45 < 91 && b - Y + 35 < 71) if (e != 8 || job != 4) return;
    on[e] = state; ex[e] = a; ey[e] = b; to[e] = k;
}

// The palette for a new time of day: noon, sunset, night, sunrise
void shine() {
    p = palette;
    for (i = 0; i < COLOURS; i++) {
        n = *p; p++;
        if (i < GROUND) {
            if (fade & 1) n = (n & 0xf800) + ((n >> 1) & 0x03ef) + ((n >> 2) & 0x01e7);
            else if (fade & 2) n = (n >> 1) & 0x7bef;
        } else if (i == GROUND) if (fade & 3) n = 0xfe8e;
        out(3); out(i + 1); out(((n >> 11)*527 + 23) >> 6); out(((n >> 5 & 63)*259 + 33) >> 6); out(((n & 31)*527 + 23) >> 6);
    }
}

void park() { on[0] = ride; ex[0] = X; ey[0] = Y; to[0] = dir; hue[0] = coat; ride = 0; vx = 128; vy = 128; }
void place() { px = a << 3; py = b << 3; X = a; Y = b; vx = 128; vy = 128; }

void swap() {
    if (both) { both = 0; on[9] = 1; ex[9] = X; ey[9] = Y; }
    else {
        // To where the other one is. A vehicle stays behind.
        if (ride) park();
        a = ex[9]; b = ey[9]; ex[9] = X; ey[9] = Y; place();
        for (e = 1; e < 9; e++) on[e] = 0;
    }
    who = 1 - who; wait = 100; event = 11;
    // The police can only follow one of them
    if (heat > 7) heat -= 8; else heat = 0;
}

void door() {
    if (ride) {
        a = X; b = Y; park();
        // Step out to the side
        a += 5; step(); if (no) { a -= 10; step(); } if (!no) place();
        return;
    }
    for (e = 0; e < 9; e++) if (on[e] && e != 6 && e != 7) {
        if (ex[e] - X + 10 < 21 && ey[e] - Y + 10 < 21) if (e != 5 || on[5] == 1) {
            coat = hue[e]; dir = to[e]; ride = 1; hits = 0;
            if (e == 8) ride = SHIP; else if (!e) ride = on[0]; else { event = 2; heat += 4; quiet = 0; }
            if (e > 3 && e < 6) { ride = COP; coat = BLUE; heat += 6; }
            a = ex[e]; b = ey[e]; place(); on[e] = 0;
            return;
        }
    }
}

void begin() {
    for (e = 0; e < 11; e++) on[e] = 0;
    a = 201; b = 267; place(); dir = 1; ride = 0; hp = 20; focus = 60; money = 0; fans = 12;
    heat = 0; quiet = 0; stars = 0; who = 0; both = 0; job = 0; event = 0; robbing = 0; closed = 0; grab = 0;
    down = 0; wait = 0; drop = 0; tick = 0; held = 0; focusing = 0; was = 0; said = 1; target = 134; hits = 0; fade = 0; slow = 0;
    on[0] = 1; ex[0] = 216; ey[0] = 264; to[0] = 1; hue[0] = PAINT;
    on[9] = 1; ex[9] = 299; ey[9] = 235; 
}

// A shop or a bank, and someone on foot who asks for money
void rob() {
    robbing++; event = 12;
    if (robbing < 13) return;
    robbing = 0; closed = 200;
    a = 30; b = 18; if (t == BANK) { a = 500; b = 44; }
    if (both) a += a;
    money += a; crime(b, 13);
    if (job == 2 && t == SHOP || job == 6 && t == BANK) { job++; target = goals[job]; }
}
void respray() { heat = 0; ride = 1; random(); coat = PAINT + (q & 7); event = 14; if (money > 10) money -= 10; }

// The city is theirs. Deliveries go on for ever.
void deliver() {
    if (cell == drop) { money += 25; fans += 10; event = 16; drop = 0; }
    while (!drop) { random(); n = q & 255; if (map[n] > PARK && map[n] < SHOP) drop = n; }
    target = drop;
}
// The jobs, one after another. at: in the target block
void jobs() {
    if (job == 0) next(5);
    else if (job == 1) next(10);
    else if (job == 3 || job == 4) next(20);
    else { if (job == 7) { next(0); event = 15; } money += 100; if (job == 5) next(0); }
    target = goals[job]; if (job == 4) on[8] = 0;
}
// Out for a moment, and then back at the hospital with less money
void lie() {
    down++; event = 9; if (hp) event = 10;
    if (down < 25) return;
    down = 0; hp = 20; heat = 0; stars = 0; grab = 0; ride = 0; money -= money >> 2;
    a = 331; b = 107; place(); for (e = 1; e < 9; e++) on[e] = 0;
}
// Other blocks come into view
void blocks() {
    corner = n; p = map + n; wet = 0;
    for (n = 0; n < 12; n++) {
        near[n] = *p; if (!*p) wet = 1;
        p++; if ((n & 3) == 3) p += 12;
    }
}
void ripple() { for (n = 0; n < 12; n++) { if (near[n] == 0) near[n] = 15; else if (near[n] == 15) near[n] = 0; } }
// HALTED or REJECTED, in big letters
void sign() {
    a = 104; p = halted; k = RED; if (hp) { a = 88; p = rejected; k = ICE; }
    out(2); out(k);
    for (; *p != NONE; p++) { out(12); out(16 + LETTERS + *p); out(a); out(118); out(0); a += 16; }
}
void send() {
    if (!sent) {
        // Each picture is a list of boxes: the place and the size in 6 bits each, and the colour in what is left
        sent = 1; out(1); out(160); out(120); out(16); out(1); out(50);
        p = pictures; n = *p; p++;
        for (k = 0; k < n; k++) {
            q = k < 16 ? 64 : 16;
            out(10); out(k); out(q); out(q); q = NONE;
            for (i = *p++; i; i--) {
                a = *p; p++; b = *p; p++;
                d = (a >> 12) + ((b >> 12) << 4);
                if (d == 127) d = 0;
                if (d != q) { out(2); out(d); q = d; }
                out(6); out(a & 63); out(a >> 6 & 63); out((b & 63) + 1); out((b >> 6 & 63) + 1);
            }
            out(11);
        }
    }
    fade = tick >> 9; shine();
}

void bang() { on[10] = 5; ex[10] = cx; ey[10] = cy; on[e] = 0; state = 0; }

void shoot() {
    fans++; k = 0; d = 40;
    for (e = 1; e < 8; e++) if (on[e]) {
        gx = ex[e] - X + 128; gy = ey[e] - Y + 128;
        if (dir == 0) { n = 128 - gy; a = gx; } else if (dir == 1) { n = gx - 128; a = gy; }
        else if (dir == 2) { n = gy - 128; a = gx; } else { n = 128 - gx; a = gy; }
        if (n < d && a - 122 < 13) { d = n; k = e; }
    }
    if (!k) { if (!heat) heat = 4; return; }
    e = k; cx = ex[e]; cy = ey[e];
    if (e < 6) {
        // A car takes three
        hits++;
        if (hits < 3) { on[10] = 2; ex[10] = cx; ey[10] = cy; if (e > 3) crime(3, 0); return; }
        hits = 0; if (e > 3) money += 5;
    }
    n = 9; if (e > 5) if (on[e] == 2) n = 0;
    bang(); crime(n, 8);
}

// The block at a, b
void find() {
    n = ((b >> 5) << 4) + (a >> 5);
    if (n != cell) { cell = n; type = map[n]; }
    t = type;
}

// Go straight for the one who is played, n at a time
void chase() {
    a = cx; b = cy;
    if (gx > 128 + n) { a -= n; face = 3; } else if (gx < 128 - n) { a += n; face = 1; }
    if (gy > 128 + n) { b -= n; if (gy > 134) face = 0; } else if (gy < 128 - n) { b += n; if (gy < 122) face = 2; }
}

// At a crossing, one way leads up or down and the other to a side. d is the wish, k the other one.
void way() {
    a = cx; b = cy; no = 1;
    if (d == 0) { if ((b & 31) == 8) { no = 0; return; } b -= 32; find(); if (t > SWAMP) no = t == BRIDGE; }
    else if (d == 1) { if ((a & 31) == 2) { no = 0; return; } a += 32; find(); no = t < PARK; }
    else if (d == 2) { if ((b & 31) == 2) { no = 0; return; } find(); if (t != BRIDGE) { b += 32; find(); no = t < PARK; } }
    else { if ((a & 31) == 8) { no = 0; return; } a -= 32; find(); no = t < PARK; }
}
void turn() {
    k = 2; if (a == 8) k = 0;
    d = 3; if (b == 8) d = 1;
    seed = seed*25173 + 13849; q = seed >> 7;
    if (e > 3) {
        // The police turn towards you
        q = 0;
        if (k) { if (gy < 122) q = 1; } else if (gy > 134) q = 1;
        if (gx - 120 > 16) { if (d == 1 && gx < 128 || d == 3 && gx > 128) q = q & (n ^ tick); }
    }
    else if (q & 6) q = face != k;
    else q = 1;
    if (q & 1) { n = k; k = d; d = n; }
    way(); if (no) d = k;
    face = d;
}

void law() {
    if (!stars && gx - 80 > 96) { state = 0; return; }
    if (stars) if (gx - 82 < 93 && gy - 90 < 77) seen = 1;
    if (stars > 2) if (gx - 100 < 57 && gy - 100 < 57) { random(); if ((q & 31) == 0) hurt(1, 5); }
    if (state == 2) { n = 3; chase(); cx = a; cy = b; return; }
    if (stars) {
        if (gx - 122 < 13 && gy - 122 < 13) {
            if (ride) { if (!(tick & 15)) hurt(1, 4); }
            else { grab += 2; if (grab > 30) if (!down) down = 1; }
            return;
        }
        if (gx - 112 < 33 && gy - 112 < 33) free[e] = 1;
        if (free[e]) {
            n = 2; if (stars > 3) n = 3;
            chase(); q = b;
            b = cy; drive(); if (!no) cx = a;
            a = cx; b = q; drive(); if (!no) cy = b;
            return;
        }
    }
    go = 1;
}

void bite() {
    if (ride) return;
    if (tick & 1) if (gx - 98 < 61 && gy - 98 < 61) { n = 1; chase(); find(); if (t == SWAMP) { cx = a; cy = b; } }
    if (gx - 124 < 9 && gy - 124 < 9 && !(tick & 15)) hurt(2, 6);
}

// Can a car, or the one who is played, be at a, b?
void drive() {
    find();
    no = 0;
    if (t == BRIDGE) no = (b & 31) > 9;
    else if (t == 0 || t == SWAMP) no = 1;
    else if (t > PARK) if ((a & 31) - 1 > 8) no = (b & 31) - 1 > 8;
}
void step() {
    if (ride) if (ride != SHIP) { drive(); return; }
    find();
    cx = a & 31; cy = b & 31; no = 0;
    if (ride) { if (t == SAND) no = 1; else if (t > SWAMP) { no = 1; if (t == BRIDGE) no = cy < 11; } }
    else if (t > PARK && t != BRIDGE) if (cx > 11 && cx < 30) if (cy > 11) no = cy < 30;
}

void main() {
    seed = 7; cell = NONE; corner = NONE; key = 32; sent = 0;
    while (1) {
        // The one who is played
        // A letter comes alone, and the arrows go on as they were.
        event = 0; slow = 0; act = 0;
        if (key > 32) { act = key; key = held; }
        tap = key & ~held; held = key;
        if (key & 32) begin();
        else {
            tick++;
            if (on[10]) on[10]--;
            if (down) lie();
            else {
                if (act == 'f') focusing = !focusing;
                if (focusing && focus) { focus--; slow = tick & 3; if (!focus) focusing = 0; } else if (focus < 60) if (!(tick & 3)) focus++;
                if (wait) wait--;
                if (act == 'e') door(); else if (act == 'q') { if (!wait) swap(); }
                if (tap & 16) if (ride || closed || t != SHOP && t != BANK) shoot();

                // How fast? In eighths of a pixel, and a vehicle takes a while. t is still the block from the last frame.
                k = 12; if (ride) { k = 30; if (ride == COP) k = 33; } else if (t == 0 || t == SWAMP) k = 6;
                a = 128; b = 128;
                if (key & 4) { b -= k; dir = 0; } if (key & 8) { b += k; dir = 2; }
                if (key & 1) { a -= k; dir = 3; } if (key & 2) { a += k; dir = 1; }
                if (ride) {
                    vx = (vx + vx + vx + a + 2) >> 2; vy = (vy + vy + vy + b + 2) >> 2;
                    if (a == 128) if (vx - 125 < 7) vx = 128;
                    if (b == 128) if (vy - 125 < 7) vy = 128;
                } else { vx = a; vy = b; }
                // First sideways, then up or down
                for (i = 0; i < 2; i++) {
                    k = vx; d = px; if (i) { k = vy; d = py; }
                    if (k != 128) {
                        d += k - 128; a = X; b = Y;
                        if (i) b = d >> 3; else a = d >> 3;
                        n = ((b >> 5) << 4) + (a >> 5);
                        if (n != cell) { cell = n; type = map[n]; }
                        t = type; cx = a & 31; cy = b & 31;
                        no = d < 64 || d > 4000;
                        if (!ride) { if (t > PARK) if (cx > 11) if (cx < 30) if (cy > 11) if (t != BRIDGE) no = cy < 30; }
                        else if (ride == SHIP) { if (t == SAND) no = 1; else if (t > SWAMP) { no = 1; if (t == BRIDGE) no = cy < 11; } }
                        else if (t > PARK) { if (cx - 1 > 8 || t == BRIDGE) if (cy - 1 > 8) no = t != BRIDGE || cy; }
                        else if (t == 0 || t == SWAMP) no = 1;
                        if (!no) { if (i) { py = d; Y = b; } else { px = d; X = a; } }
                        else {
                            // A wall, or the wrong kind of ground
                            if (ride) { if (k - 112 > 32) hurt(1, 3); k = 256 - k; } else k = 128;
                            if (i) vy = k; else vx = k;
                        }
                    }
                }
                if (both) { ex[9] = X; ey[9] = Y; }
                else if (!wait) if (ex[9] - X + 10 < 21) if (ey[9] - Y + 10 < 21) { both = 1; on[9] = 0; event = 17; }
                if (heat) {
                    quiet++;
                    if (quiet > 60) { quiet = 0; if (heat > 8) heat -= 8; else heat = 0; }
                    if (heat > 55) heat = 55;
                } else quiet = 0;
                if (grab) grab--;
                stars = heat >> 3;

                // Blocks that do something
                n = ((Y >> 5) << 4) + (X >> 5);
                if (n != cell) { cell = n; type = map[n]; }
                t = type;
                if (closed) closed--;
                if (t > 7 && t < BRIDGE) {
                    if (t == SHOP || t == BANK) { if (!ride && key & 16 && !closed) rob(); else robbing = 0; }
                    else if (t == HOSPITAL) { if (hp < 20 && !(tick & 3)) hp++; }
                    else if (heat && ride && ride != SHIP) respray();
                }
                // Is this job done?
                if (job < 4) {
                    if (job == 0) { if (ride) jobs(); }
                    else if (job == 1) { if (both) jobs(); else target = (ey[9] >> 5 << 4) + (ex[9] >> 5); }
                    else if (job == 3) { if (heat < 8) jobs(); }
                    else target = goals[2];
                }
                else if (job > 7) deliver();
                else if (job == 4) { if (ride == SHIP) jobs(); }
                else if (cell == target) { if (job == 5 && ride == SHIP || job == 7 && !stars) jobs(); }
            }
        }

        // The view follows, but stays on the map
        camx = 0; if (px > 320) camx = (px >> 2) - 80; if (camx > 864) camx = 864;
        camy = 0; if (py > 240) camy = (py >> 2) - 60; if (camy > 904) camy = 904;
        offx = camx - 64; offy = camy - 64;
        n = ((camy >> 6) << 4) + (camx >> 6);
        if (n != corner) blocks();
        if (wet) if (!(tick & 7)) ripple();
        if (!(tick & 511)) send();
        out(13); out(camx & 63); out(camy & 63);
        out(12); out(near[0]); out(0); out(0); out(0);        out(12); out(near[1]); out(64); out(0); out(0);
        out(12); out(near[2]); out(128); out(0); out(0);        out(12); out(near[3]); out(192); out(0); out(0);
        out(12); out(near[4]); out(0); out(64); out(0);        out(12); out(near[5]); out(64); out(64); out(0);
        out(12); out(near[6]); out(128); out(64); out(0);        out(12); out(near[7]); out(192); out(64); out(0);
        out(12); out(near[8]); out(0); out(128); out(0);        out(12); out(near[9]); out(64); out(128); out(0);
        out(12); out(near[10]); out(128); out(128); out(0);        out(12); out(near[11]); out(192); out(128); out(0);
        out(13); out(72); out(72);

        // Everyone else takes a turn, and those in view go into the frame
        seen = 0;
        for (e = 0; e < 11; e++) {
            state = on[e];
            if (state) {
                cx = ex[e]; cy = ey[e];
                gx = cx - X + 128; gy = cy - Y + 128;
                if (gx > 256 || gy > 256) { if (e) if (e < 9) on[e] = 0; }
                else {
                    face = to[e];
                    if (!slow) if (e) if (e < 8) {
                        go = 0;
                        if (e < 4) {
                            // Traffic waits for people, and gets hit by cars
                            go = 1;
                            if (gx - 121 < 15) if (gy - 121 < 15) {
                                go = 0;
                                if (ride) if (gx - 123 < 11) if (gy - 123 < 11)
                                    if (vx - 112 > 32 || vy - 112 > 32) { hurt(1, 3); vx = 256 - vx; vy = 256 - vy; }
                            }
                        }
                        else if (e < 6) law();
                        else if (state == 2) bite();
                        else if (ride && gx - 124 < 9 && gy - 124 < 9 && (vx - 120 > 16 || vy - 120 > 16)) { bang(); crime(8, 7); }
                        else {
                            // People walk round the block
                            n = cx & 31; k = cy & 31;
                            if (k == 11 && n < 30) { cx++; face = 1; } else if (n == 30 && k < 30) cy++; else if (k == 30 && n > 11) { cx--; face = 3; } else cy--;
                        }
                        if (go) {
                            a = cx & 31;
                            if (a == 2 || a == 8) { b = cy & 31; if (b == 2 || b == 8) turn(); }
                            if (face == 0) cy -= 2; else if (face == 1) cx += 2; else if (face == 2) cy += 2; else cx -= 2;
                        }
                        on[e] = state; ex[e] = cx; ey[e] = cy; to[e] = face;
                    }
                    a = cx + cx - offx; b = cy + cy - offy;
                    if (a - 48 < 192) if (b - 48 < 152) if (state) {
                        kind = face & 1; flip = 0; ink = hue[e];
                        if (face == 2) flip = 2; else if (face == 3) flip = 1;
                        if (e > 3) {
                            if (e < 6) {
                                kind += COP; ink = BLUE; if (stars) { if (tick & 2) ink = RED; } else ink = WHITE;
                                if (state == 2) { kind = HELI + (tick & 1); flip = 0; }
                            }
                            else if (e < 8) { kind = WALK + ((tick >> 1) & 1); if (state == 2) kind = GATOR; if (face != 3) flip = 0; }
                            else if (e == 8) kind += SHIP;
                            else if (e == 9) { kind = ADA; ink = PINK; if (who) { kind = WALK; ink = TEAL; } flip = 0; }
                            else { kind = BANG; flip = 0; }
                        }
                        else if (!e) kind += state & 6;
                        out(2); out(ink); out(12); out(16 + kind); out(a); out(b); out(flip);
                    }
                }
            }
            else if (e) if (e < 9) if (((e ^ tick) & 3) == 0) if (e != 8 || !(tick & 12)) if (e < 4 || e > 5 || e == 4 && stars || stars > 2) enter();
        }
        if (seen) quiet = 0;

        // The one who is played, the pin over the target, and the six stars
        a = (px >> 2) - offx; b = (py >> 2) - offy;
        flip = 0; ink = TEAL; if (who) ink = PINK;
        if (down) { kind = LYING; if (ride) kind = BANG; }
        else if (ride) { kind = (dir & 1) + (ride & 6); ink = coat; if (dir == 2) flip = 2; else if (dir == 3) flip = 1; }
        else {
            kind = WALK; if (who) kind = ADA;
            if (vx != 128 || vy != 128) kind += (tick >> 1) & 1;
            if (dir == 3) flip = 1;
        }
        out(2); out(ink); out(12); out(16 + kind); out(a); out(b); out(flip);
        a = ((target & 15) << 6) + 40 - offx; b = ((target >> 4) << 6) + 36 - offy;
        if (a - 48 < 192 && b - 48 < 152) { if (tick & 4) b += 2; out(12); out(16 + PIN); out(a); out(b); out(0); }
        n = 220 - 72;
        if (!quiet || tick & 2) { for (i = stars; i; i--) { out(12); out(16 + STAR); out(n); out(74); out(0); n += 13; } }
        else n += stars*13;
        for (i = 6 - stars; i; i--) { out(12); out(17 + STAR); out(n); out(74); out(0); n += 13; }
        if (down) sign();
        // What happened stays on the page for a while
        if (event && event != was) { was = event; said = 30; status(); }
        else if (said) { said--; if (!said) { was = 0; status(); } }
        else if (!(tick & 15)) status();
        out(0);
        key = in();
        if (key == EOF) return;
    }
}
