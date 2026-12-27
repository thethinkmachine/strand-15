// Sunrift | a flying survey of a small island
// python -m cpu run programs/sunrift.c --text --text-input "mfww"
// w/s forward/back, a/d strafe, q/e turn, r/f tilt, i/k fly,
// m mine, p place, 1-4 material. Find all three sunstones.
// With the input 36, a seed and a scale from 1 to 4, it draws on the screen of docs/screen.md.
#width 20
const SIGN = 524288;
const NONE = 65535;
word px, py, pz, yaw, pitch, held, found, seed;
word hit, before, target, action, key, video, halfW, halfH, focal, aspect;
word sine[] = {0,6,8,6,0,-6,-8,-6};
word step[] = {0,1,1,1,0,-1,-1,-1};
word tilt[] = {-8,-8,-7,-6,-4,-2,0,2,4,6,7,8,8};
word level[] = {0,2,4,6,7,8,8,8,7,6,4,2,0};
word glyph[] = " .:#,=*|OX+H@";
word row, col, u, v, forward, sn, cs, sp, cp;
word dx, dy, dz, ax, ay, az, sx, sy, sz;
word x, y, z, nx, ny, nz, face, cell, id, last;
word ix, iy, h, layer, index, noise;

// RGB565 shades for the arcade. Each row has X, Y and top face colours.
word shades[] = {0x6b30,0x8434,0xa51a, 0x238a,0x344d,0x6651, 0x79e5,0x9ae7,0xcb89,
                 0xc187,0xe289,0xf3ac, 0xe362,0xf5a1,0xf70b};
word colour;
word land[2560]; // x + 16*y + 256*z. Air, shale, moss, cedar, coral, sunstone.

void tree(word base) {
    word j;
    for (j = 0; j < 4; j++) land[base + 256*j] = 3;
    base += 768;
    for (j = 0; j < 3; j++) {
        land[base+j-17] = 4;
        land[base+j-1] = 4;
        land[base+j+15] = 4;
    }
    land[base+256] = 4;
    land[base+255] = 4;
    land[base+257] = 4;
}

void island() {
    for (iy = 0; iy < 16; iy++) {
        for (ix = 0; ix < 16; ix++) {
            index = ix + iy*16;
            noise = ((ix*13 + iy*7 + seed*17) * (iy*5 + ix*7 + 13)) >> 4;
            h = 3;
            if (ix < 5 || ix > 11 || iy > 10) h += noise & 1;
            if (iy > 12) h += 1 + ((noise >> 3) & 1);
            if (ix == 0 || ix == 15 || iy == 0) h = 1 + (noise & 1);
            for (layer = 0; layer < h; layer++) land[index + layer*256] = 1;
            land[index + (h-1)*256] = 2;
        }
    }
    // The freestanding crown has a three-cell span.
    for (layer = 3; layer < 5; layer++) {
        land[6 + 10*16 + 256*layer] = 1;
        land[10 + 10*16 + 256*layer] = 1;
    }
    for (layer = 6; layer <= 10; layer++) land[layer + 10*16 + 256*5] = 2;
    tree(3 + 7*16 + 256*3);
    tree(13 + 7*16 + 256*3);
    tree(4 + 13*16 + 256*4);
    tree(13 + 13*16 + 256*5);
    land[8 + 6*16 + 256*3] = 5;
    land[3 + 10*16 + 256*4] = 5;
    land[13 + 11*16 + 256*4] = 5;
}

// Text goes in pieces, each with its length in front
void text(word length) { out(15); out(length); }
void number(word n) { if (n > 9) { text(1); out('1'); n -= 10; } text(1); out('0' + n); }
void name(word block) {
    if (block == 0) { text(3); say("air"); }
    if (block == 1) { text(5); say("shale"); }
    if (block == 2) { text(4); say("moss"); }
    if (block == 3) { text(5); say("cedar"); }
    if (block == 4) { text(5); say("coral"); }
    if (block == 5) { text(10); say("a sunstone"); }
}
void status() {
    text(14); out(12); say("Sunstones "); out('0' + found); say("/3");
    text(9); say("  Facing ");
    if (yaw < 2 || yaw == 7) { text(1); out('N'); }
    if (yaw > 2 && yaw < 6) { text(1); out('S'); }
    if (yaw && yaw < 4) { text(1); out('E'); }
    if (yaw > 4) { text(1); out('W'); }
    text(5); say("  At "); number(px); text(1); out(','); number(py); text(1); out(','); number(pz);
    text(9); say("\nHolding "); name(held); text(1); out(10);
    if (action == 0) { text(7); say("Aim at "); name(target); }
    if (action == 1) { text(5); say("Mined"); }
    if (action == 2) { text(7); say("Placed "); name(held); }
    if (action == 3) { text(18); say("No space or target"); }
    if (action == 4) { text(7); say("Blocked"); }
    if (found == 3) { text(21); say("\nAll sunstones found!"); }
}

// Traverse exact voxel boundaries. From a cell centre the next distances
// along each axis are odd half-units. Compare ratios by cross multiplication.
// A stationary axis is always skipped. Equal crossings prefer X then Y then Z.
void draw() {
    sn = sine[yaw]; cs = sine[(yaw+2)&7];
    sp = tilt[pitch]; cp = level[pitch];
    for (row = 0; row <= 2*halfH; row++) {
        v = (halfH-row)*aspect;
        forward = focal*cp - v*sp;
        dz = (focal*sp + v*cp)*8;
        // A block of pixels for each line, so that a slow machine shows the first picture as it grows
        if (video == 2) { out(14); out(2*halfW + 6); out(0); out(row); out(2*halfW + 1); out(1); out(0); }
        for (col = 0; col <= 2*halfW; col++) {
            u = (col-halfW)*8;
            dx = forward*sn + u*cs;
            dy = forward*cs - u*sn;
            sx = 1; sy = 1; sz = 1;
            ax = dx; ay = dy; az = dz;
            if (dx >= SIGN) { ax = -dx; sx = -1; }
            if (dy >= SIGN) { ay = -dy; sy = -1; }
            if (dz >= SIGN) { az = -dz; sz = -1; }
            x = px; y = py; z = pz;
            nx = 1; ny = 1; nz = 1;
            last = NONE; cell = 0;
            while (1) {
                if (ax && nx*ay <= ny*ax && nx*az <= nz*ax) {
                    x += sx; nx += 2; face = 1;
                    if (x >= 16) break;
                } else if (ay && ny*az <= nz*ay) {
                    y += sy; ny += 2; face = 2;
                    if (y >= 16) break;
                } else {
                    z += sz; nz += 2; face = 3;
                    if (z >= 10) break;
                }
                id = x + 16*y + 256*z;
                cell = land[id];
                if (cell) break;
                last = id;
            }
            if (row == halfH && col == halfW) {
                target = cell;
                hit = cell ? id : NONE;
                before = cell ? last : NONE;
            }
            if (video == 2) {
                if (!cell) {
                    if (dz >= SIGN) colour = 0x64f5;
                    else if (dz > focal*20) colour = 0x751d;
                    else if (dz > focal*8) colour = 0xfcb2;
                    else colour = 0xfe11;
                } else {
                    colour = shades[3*cell + face - 4];
                    if (face == 3 && dz < SIGN) colour = shades[3*cell-3];
                    if ((x+y+z)&1) colour += 0x0821;
                    if (cell == 5 && ((col+row)&3) == 0) colour = 0xffb1;
                }
                out(colour);
            } else if (video) {
                // Colour terminal receives rays and visible surfaces for texturing.
                out(dx); out(dy); out(dz);
                out(cell ? id + 4096*face + 16384*cell : 0);
            } else if (row == halfH && col == halfW) out('+');
            else if (!cell) out(' ');
            else if (cell == 5) out('$');
            else out(glyph[3*cell + 1 - face]);
        }
        if (!video) out(10);
    }
    if (video == 2) { status(); out(0); }
    else if (video) {
        out(px); out(py); out(pz); out(yaw); out(pitch);
        out(held); out(found); out(target); out(action);
    } else {
        say("XYZ "); out('A'+px); out('A'+py); out('0'+pz);
        say("  BLOCK "); out('0'+held);
        say("  AIM "); out('0'+target);
        say("  SUN "); out('0'+found); say(" of 3\n");
    }
}

void command() {
    word a = px, b = py, c = pz, turn = yaw;
    action = 0;
    if (key == 'm') {
        if (hit == NONE) { action = 3; return; }
        if (target == 5) found++;
        land[hit] = 0; action = 1; return;
    }
    if (key == 'p') {
        if (before == NONE) { action = 3; return; }
        land[before] = held; action = 2; return;
    }
    if (key >= '1' && key <= '4') { held = key-'0'; return; }
    if (key == 'q') yaw = (yaw+7)&7;
    if (key == 'e') yaw = (yaw+1)&7;
    if (key == 'r' && pitch < 12) pitch++;
    if (key == 'f' && pitch) pitch--;
    if (key == 'i') c++;
    if (key == 'k') c--;
    if (key == 'w' || key == 's' || key == 'a' || key == 'd') {
        if (key == 's') turn += 4;
        if (key == 'a') turn += 6;
        if (key == 'd') turn += 2;
        a += step[turn&7]; b += step[(turn+2)&7];
        if (a != px && b != py) {
            if (a >= 16 || b >= 16 || land[a+16*py+256*c] || land[px+16*b+256*c]) {
                action = 4; return;
            }
        }
    }
    if (a < 16 && b < 16 && c < 10 && !land[a+16*b+256*c]) {
        px = a; py = b; pz = c;
    } else action = 4;
}

void main() {
    px = 8; py = 2; pz = 4; pitch = 5; held = 1;
    halfW = 24; halfH = 9; focal = 23; aspect = 2;
    key = in();
    // '$', seed, scale
    if (key == '$') {
        video = 2; aspect = 1; seed = in();
        key = in();
        halfW = 12; halfH = 7; focal = 11;
        if (key == 2) { halfW = 24; halfH = 14; focal = 22; }
        if (key == 3) { halfW = 52; halfH = 30; focal = 48; }
        if (key == 4) { halfW = 104; halfH = 60; focal = 96; }
        key = 0;
        out(1); out(2*halfW + 1); out(2*halfH + 1);
    }
    if (key == '@' || key == '#') {
        video = 1; halfW = 104; halfH = 60; focal = 96; aspect = 1;
        seed = in();
        // Compact video for the tape simulator. Scale 1 or 2 keeps the same field of view.
        if (key == '#') {
            halfW = 12; halfH = 7; focal = 11;
            if (in() == 2) { halfW = 24; halfH = 14; focal = 22; }
        }
    }
    if (key == '!') { halfW = 4; halfH = 2; focal = 4; key = in(); }
    if (key == ':') { seed = in(); key = in(); }
    island();
    draw();
    if (video) key = in();
    while (key != EOF) {
        command();
        draw();
        key = in();
    }
}
