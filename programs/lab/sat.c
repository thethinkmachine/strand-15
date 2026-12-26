// DPLL with unit propagation. Input n, m then m zero-terminated clauses.
// Literal -k means NOT k (two's complement). Up to 15 variables.
#width 16
word yes[128], no[128], n, m, nodes, units, answer;
void num(word n){if(n>=10)num(n/10);out('0'+n%10);}
// Signed ASCII integers avoid the ambiguity between EOF and a -1 input word.
word token,negative;
word readnum(){
    word v=0;
    while(token<=32)token=in();
    negative=token=='-';
    if(negative)token=in();
    if(token<'0'||token>'9'){say("Expected an integer\n");halt();}
    while(token>='0' && token<='9'){
        v=v*10+token-'0';token=in();
        if(v>128){say("Number too large\n");halt();}
    }
    return negative?-v:v;
}
word solve(word pos,word neg){
    word i, unbound, choice, changed, bit;
    nodes++;
    while(1){
        changed=0;choice=0;
        for(i=0;i<m;i++){
            // A clause holding both x and NOT x is always satisfied.
            if((yes[i]&pos)||(no[i]&neg)||(yes[i]&no[i]))continue;
            unbound=(yes[i]|no[i])&~(pos|neg);
            if(!unbound)return 0;
            bit=unbound&-unbound;
            if(bit==unbound){
                if(yes[i]&bit)pos|=bit;else neg|=bit;
                units++;changed=1;
            }else choice=bit;
        }
        if(!changed)break;
    }
    if(!choice){answer=pos;return 1;}
    return solve(pos|choice,neg)||solve(pos,neg|choice);
}
void main(){
    word i,c,bit;
    n=readnum();m=readnum();
    if(n>15 || m>128){say("Too large\n");return;}
    for(i=0;i<m;i++){
        while(1){
            c=readnum();if(!c)break;
            bit=c>=32768?-c:c;
            if(!bit || bit>n){say("Bad literal\n");return;}
            if(c>=32768)no[i]|=1<<(bit-1);else yes[i]|=1<<(bit-1);
        }
    }
    if(solve(0,0)){
        say("SAT\n");
        for(i=0;i<n;i++){out('x');num(i+1);out('=');out('0'+((answer>>i)&1));out(' ');}
        out(10);
    }else say("UNSAT\n");
    say("Search nodes ");num(nodes);say("  Unit steps ");num(units);out(10);
}
