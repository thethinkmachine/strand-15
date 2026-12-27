// 16-bit execution engine for the freestanding target.
static int bitpos;
static word device_read(void);
static void flush(void);
static word tape_get(void),tape_left(void);
static void tape_put(word n),tape_right(void);
typedef struct {byte op,mode; word value;} Op;
static Op code[65536];
static word regs[65536],calls[65536];
static unsigned len,emitted_length;
static byte extra[CELLS];
static void emit(byte c){if(emitted_length>=CELLS-1)status=3;else extra[emitted_length++]=c;}
static void emitop(byte c){emit(c);emit('#');}
static void emitw(word n){for(int i=15;i>=0;i--)emit('0'+((n>>i)&1));emit('#');}
static void decode(const byte *p,unsigned at){
    len=at;
    while(*p && *p!='!' && len<65535){
        byte op=*p++,mode=0;
        if(*p++!='#'){status=3;return;}
        word v=0;
        if(op=='e'||op=='w'||op=='&')v=*p++;
        else{
            if(*p!='0'&&*p!='1')mode=*p++;
            while(*p=='0'||*p=='1')v=2*v+(*p++-'0');
        }
        if(*p++!='#'){status=3;return;}
        if(mode=='+')v=len+1+v;
        if(mode=='-')v=len-v;
        code[len++]=(Op){op,mode,v};
    }
}
static word interpret(unsigned pc){
    word acc=0,x=0,y=0,order='f',carry=0;
    unsigned sp=0;
    while(pc<len && !status){
        Op ins=code[pc++];
        word m=ins.mode,v=ins.value;
        word addr=m=='*'?x:m=='y'?y+v:v;
        if(m=='x')v=x;
        else if(m=='@'||m=='*'||m=='y')v=regs[addr];
        instructions++;
        unsigned w;
        switch(ins.op){
        case 'I':acc=v;break;case 'T':regs[addr]=acc;break;
        case 'a':case 'A':w=acc+v+(ins.op=='a'&&carry);carry=w>65535;acc=w;break;
        case 's':case 'S':w=v+(ins.op=='s'&&carry);carry=acc<w;acc-=w;break;
        case 'm':acc*=(unsigned)v;break;case 'X':acc^=v;break;case 'N':acc&=v;break;case 'O':acc|=v;break;
        case 'C':order=acc==v?'=':acc<v?'g':'f';break;
        case '<':carry=acc>>15;acc<<=1;break;case '>':carry=acc&1;acc>>=1;break;
        case 'U':x=acc;break;case 'V':acc=x;break;case 'i':x++;break;case 'd':x--;break;
        case 't':y=acc;break;case 'u':acc=y;break;case 'y':y+=v;break;
        case 'p':if(sp==65536)goto bad;calls[sp++]=acc;break;
        case 'q':if(!sp)goto bad;acc=calls[--sp];break;
        case 'K':if(sp==65536)goto bad;calls[sp++]=pc;pc=v;break;
        case 'R':if(!sp)return acc;pc=calls[--sp];break;
        case 'W':pc=x;break;case 'Z':return acc;
        case 'P':pc=v;break;case 'B':if(order=='=')pc=v;break;case 'Q':if(order!='=')pc=v;break;
        case 'G':if(order!='g')pc=v;break;case 'H':if(order=='g')pc=v;break;case 'Y':if(carry)pc=v;break;
        case '?':flush();acc=device_read();carry=0;break;case '.':out(acc);break;
        case 'r':acc=tape_get();break;case 'v':tape_put(acc);break;
        case '[':carry=tape_left();break;case ']':tape_right();break;
        case 'e':emit(v);break;case 'w':emitop(v);break;case 'b':emitw(acc);break;
        case 'l':extra[emitted_length]=0;decode(extra,v);pc=v;emitted_length=0;break;
        default:goto bad;
        }
        if(nout>4000)flush();
    }
    return acc;
bad:status=3;return 0;
}
static word run(void){extra[emitted_length]=0;decode(extra,0);emitted_length=0;return interpret(0);}
static void fastboot(void){
    const byte *p=(const byte*)rom;
    while(*p++!='#'){}
    while(*p++!='#'){}
    decode(p,0);interpret(0);
}
