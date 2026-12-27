// Append-only tape filesystem. One byte names. Records are
// 1 live name[8] (1 byte[8])* 0. A zero in the next header means end.
// No file size, offset or directory index is held in a machine word.
#width 16
word cmd,name,ch,found;
// A key of docs/screen.md as a letter, which is shown
word key(){
    word c=in();
    if(c==16)c=' ';else if(c==32)c=10;
    if(c!=EOF)out(c);
    return c;
}
void bit(word b){tape_put(b);tape_right();}
word readbit(){word b=tape_get();tape_right();return b;}
void put(word v){word i;for(i=0;i<8;i++){bit(v);v>>=1;}}
word get(){word i,b=0;for(i=0;i<8;i++)b|=readbit()<<i;return b;}
void scan(){
    word live,id,i,show;
    found=0;
    while(!tape_left()){}
    while(readbit()){
        live=readbit();id=get();show=0;
        if(live && cmd=='L'){out(id);out(' ');}
        if(live && id==name && cmd!='L'){
            found=1;show=cmd=='R';
            if(cmd=='D'||cmd=='W'){
                for(i=0;i<9;i++)tape_left();
                tape_put(0);
                for(i=0;i<9;i++)tape_right();
            }
        }
        while(readbit()){
            ch=get();if(show)out(ch);
        }
        if(show)out(10);
    }
    tape_left();
}
// The rest of the line, up to Enter. Nothing is done before that.
void rest(){while(ch!=10 && ch!=EOF)ch=key();}
void main(){
    say("Use W R D L\n");
    while(1){
        cmd=key();if(cmd==EOF)return;
        if(cmd<=32)continue;
        if(cmd>='a' && cmd<='z')cmd-=32;                 // some keyboards have no capitals
        ch=cmd;name=0;
        if(cmd!='L')name=ch=key();
        if(name==EOF)return;
        if(cmd=='L'){rest();say("Files  ");scan();out(10);}
        else if(name<=32 || (cmd!='W' && cmd!='D' && cmd!='R')){rest();say("Use W R D L\n");}
        else if(cmd=='W'){
            scan();
            bit(1);bit(1);put(name);
            ch=key();if(ch==' ')ch=key();
            while(ch!=EOF && ch!=10){bit(1);put(ch);ch=key();}
            bit(0);tape_put(0);
            say("Saved ");out(name);out(10);
        }else{
            rest();scan();
            if(!found)say("Missing\n");
            else if(cmd=='D')say("Removed\n");
        }
    }
}
