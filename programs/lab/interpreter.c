// A STRAND-15 guest on STRAND-15. Input is the actual "strand15 word"
// string, including its header and binary inputs. OUT displays decimal.
#width 20
word code[1024], value[1024], mode[1024], emitted[4096], stack[512];
word addresses[512], ram[512], count, size, input[256], ni, ri, pc, sp;
word acc, x, y, mask, width, order, carry, c, pos, loading, len, steps;
word op, v, addr, m, w, b, taken;
void num(word n){if(n>=10)num(n/10);out('0'+n%10);}
void fail(){say("Guest format or resource error\n");halt();}
word get(){
    if(loading){if(pos>=len)return '!';return emitted[pos++];}
    return in();
}
void append(word symbol){if(len>=4096)fail();emitted[len++]=symbol;}
word binary(){
    word z=0;
    if(c!='0' && c!='1')fail();
    while(c=='0'||c=='1'){z=z*2+c-'0';c=get();}
    return z;
}
void decode(word start){
    word a;
    size=start;c=get();
    while(c!='!'){
        if(size>=1024 || c==EOF)fail();
        a=c;code[size]=a;
        if(get()!='#')fail();
        c=get();mode[size]=0;
        if(a=='&'||a=='e'||a=='w'){value[size]=c;c=get();}
        else if(c=='x'||c=='*'){
            mode[size]=c;value[size]=0;c=get();
        }else{
            if(c=='@'||c=='y'||c=='+'||c=='-'){mode[size]=c;c=get();}
            if(c=='#')value[size]=0;else value[size]=binary();
        }
        if(c!='#')fail();
        c=get();size++;
    }
}
word memory(word a){
    word j;
    for(j=0;j<count;j++)if(addresses[j]==a)return j;
    if(count==512)fail();
    addresses[count]=a;return count++;
}
void push(word a){if(sp==512)fail();stack[sp++]=a;}
word pop(){if(!sp)fail();return stack[--sp];}
void main(){
    if(get()!='^')fail();
    order=get();if(get()!='#')fail();
    c=get();
    while(c=='0'||c=='1'){
        acc=2*acc+c-'0';width++;mask=2*mask+1;c=get();
    }
    if(!width || width>16 || c!='#')fail();
    decode(0);
    c=get();
    while(c!=EOF && c>32){
        if(ni>=256)fail();
        input[ni++]=binary()&mask;
        if(c!=';')break;
        c=get();
    }
    while(pc<size){
        if(steps++>=20000){say("Guest step limit\n");return;}
        op=code[pc];v=value[pc];m=mode[pc];pc++;
        addr=v;
        if(m=='*')addr=x;
        if(m=='y')addr=(y+v)&mask;
        if(m=='x')v=x;
        if((m=='@'||m=='*'||m=='y') && op!='T')v=ram[memory(addr)];
        if(m=='+')v=pc+v;
        if(m=='-')v=pc-1-v;
        if(op=='I')acc=v;
        else if(op=='T')ram[memory(addr)]=acc;
        else if(op=='A'||op=='a'){
            w=acc+v+(op=='a' && carry);carry=w>mask;acc=w&mask;
        }else if(op=='S'||op=='s'){
            w=v+(op=='s' && carry);carry=acc<w;acc=(acc-w)&mask;
        }else if(op=='m')acc=(acc*v)&mask;
        else if(op=='N')acc&=v;
        else if(op=='O')acc|=v;
        else if(op=='X')acc^=v;
        else if(op=='C')order=acc==v?'=':(acc<v?'g':'f');
        else if(op=='<'){carry=acc>>(width-1);acc=(acc<<1)&mask;}
        else if(op=='>'){carry=acc&1;acc>>=1;}
        else if(op=='U')x=acc;
        else if(op=='V')acc=x;
        else if(op=='i')x=(x+1)&mask;
        else if(op=='d')x=(x-1)&mask;
        else if(op=='t')y=acc;
        else if(op=='u')acc=y;
        else if(op=='y')y=(y+v)&mask;
        else if(op=='p')push(acc);
        else if(op=='q')acc=pop()&mask;
        else if(op=='K'){push(pc);pc=v;}
        else if(op=='R'){if(!sp)break;pc=pop();}
        else if(op=='W')pc=x;
        else if(op=='Z')break;
        else if(op=='?'){carry=ri==ni;if(!carry)acc=input[ri++];}
        else if(op=='.'){num(acc);out(' ');}
        else if(op=='&')out(v=='/'?10:v);
        else if(op=='r')acc=tape_get();
        else if(op=='v')tape_put(acc);
        else if(op==']')tape_right();
        else if(op=='[')carry=tape_left();
        else if(op=='e'||op=='w'){append(v);if(op=='w')append('#');}
        else if(op=='b'){
            for(b=width;b;b--)append('0'+((acc>>(b-1))&1));
            append('#');
        }else if(op=='l'){
            if(v>size)break;
            loading=1;pos=0;pc=v;decode(pc);len=0;
        }else if(op=='P'||op=='B'||op=='Q'||op=='G'||op=='H'||op=='Y'){
            taken=op=='P'||(op=='B'&&order=='=')||(op=='Q'&&order!='=')||
                  (op=='G'&&order!='g')||(op=='H'&&order=='g')||(op=='Y'&&carry);
            if(taken)pc=v;
        }else fail();
    }
    say("\nGuest instructions ");num(steps);say("   ACC ");num(acc);out(10);
}
