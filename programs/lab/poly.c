// Degrees and coefficients (constant first) for P and Q, then evaluation point.
// Arithmetic wraps modulo 65536. Display uses signed representatives.
#width 16
word p[16], q[16], r[31], x, a, b, i, j;
void num(word v){if(v>=10)num(v/10);out('0'+v%10);}
void signed(word v){if(v>=32768){out('-');v=-v;}num(v);}
word readpoly(word dest){
    word n=in(),k;
    if(n>15){say("Degree must be 0 to 15\n");halt();}
    for(k=0;k<=n;k++)dest[k]=in();
    return n;
}
void show(word f, word n){
    word k=n+1,c,any=0,v=0;
    while(k){
        k--;c=f[k];v=v*x+c;
        if(!c)continue;
        if(c>=32768){if(any)say(" - ");else out('-');c=-c;}
        else if(any)say(" + ");
        if(c!=1 || !k)num(c);
        if(k)out('x');
        if(k>1){out('^');num(k);}
        any=1;
    }
    if(!any)out('0');
    say("   at ");signed(x);say(" = ");signed(v);out(10);
}
void main(){
    a=readpoly(p);b=readpoly(q);x=in();
    say("P      ");show(p,a);say("Q      ");show(q,b);
    for(i=0;i<16;i++)r[i]=p[i]+q[i];
    say("P + Q  ");show(r,15);
    for(i=0;i<16;i++)r[i]=p[i]-q[i];
    say("P - Q  ");show(r,15);
    for(i=0;i<16;i++)r[i]=0;
    for(i=0;i<=a;i++)for(j=0;j<=b;j++)r[i+j]+=p[i]*q[j];
    say("P * Q  ");show(r,a+b);
    r[0]=0;
    for(i=1;i<=a;i++)r[i-1]=i*p[i];
    say("P'     ");show(r,a?a-1:0);
}
