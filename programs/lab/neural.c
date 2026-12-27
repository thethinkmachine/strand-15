// XOR from three threshold units. Teacher labels for the two hidden gates
// and the output are used only during training. Weights start at zero.
#width 16
word bias[3], left[3], right[3];
word epoch, changes, x, y, i, h, k;
word predict(word j, word a, word b) {
    return bias[j] + left[j]*a + right[j]*b < 32768;
}
void teach(word j, word a, word b, word label) {
    word delta = label - predict(j,a,b);
    if (delta) {
        changes++;
        left[j] += delta*a;
        right[j] += delta*b;
        bias[j] += delta;
    }
}
void report() {
    for (i=0; i<4; i++) {
        x=i>>1; y=i&1;
        out('0'+predict(2,predict(0,x,y),predict(1,x,y)));
    }
    out(10);
}
void main() {
    say("XOR  00 01 10 11\nBefore  "); report();
    for (epoch=0; epoch<60; epoch++) {
        changes=0;
        for (i=0; i<4; i++) {
            x=i>>1; y=i&1;
            teach(0,x,y,x|y);
            teach(1,x,y,1-x*y);
            h=predict(0,x,y); k=predict(1,x,y);
            teach(2,h,k,x^y);
        }
        if (!changes) break;
        say("Epoch   "); report();
    }
    say("Learned "); report();
    say("Test pairs\n");
    while (1) {
        x=in(); if (x==EOF) break;
        y=in(); if (y==EOF) break;
        if (x>='0') x-='0';                              // a key, or a plain number
        if (y>='0') y-='0';
        if (x>1 || y>1) break;
        out('0'+x); out('0'+y); say(" -> ");
        out('0'+predict(2,predict(0,x,y),predict(1,x,y))); out(10);
    }
}
