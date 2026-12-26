// An eight-bit ripple-carry adder. Each full adder is nine NAND gates.
// Operands are interleaved on the data tape before the gate simulation.
#width 16
word gates, a, b, x, y, carry, i, sum, p, q, t, u, bit;
word nand(word l,word r){gates++;return 1-(l&r);}
void num(word n){if(n>9)num(n/10);out('0'+n%10);}
void main(){
    a=in()&255;b=in()&255;
    for(i=0;i<8;i++){
        tape_put(a>>i);tape_right();
        tape_put(b>>i);tape_right();
    }
    while(!tape_left()){}
    say("bit   A B Cin   Sum Cout\n");
    for(i=0;i<8;i++){
        x=tape_get();tape_right();y=tape_get();tape_right();
        out('0'+i);say("     ");out('0'+x);out(' ');out('0'+y);say("  ");out('0'+carry);
        p=nand(x,y);t=nand(nand(p,x),nand(p,y));
        q=nand(t,carry);bit=nand(nand(q,t),nand(q,carry));
        carry=nand(p,q);sum|=bit<<i;
        say("     ");out('0'+bit);say("   ");out('0'+carry);out(10);
    }
    num(a);say(" + ");num(b);say(" = ");num(sum|(carry<<8));say("   NAND gates ");num(gates);out(10);
}
