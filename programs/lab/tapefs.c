// Append-only tape filesystem. One byte names. Records are
// 1 live name[8] (1 byte[8])* 0. A zero in the next header means end.
// No file size, offset or directory index is held in a machine word.
#width 16
word cmd,name,ch,found;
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
// Explain, then drop the rest of the line. The files stay on the tape.
void usage(){
    say("Use W R D L\n");
    while(ch!=10 && ch!=EOF)ch=in();
}
void main(){
    while(1){
        cmd=in();if(cmd==EOF)return;
        if(cmd<=32)continue;
        if(cmd=='L'){say("Files  ");scan();out(10);continue;}
        if(cmd!='W' && cmd!='D' && cmd!='R'){ch=cmd;usage();continue;}
        name=in();if(name==EOF)return;
        if(name<=32){ch=name;usage();continue;}
        scan();
        if(cmd=='W'){
            bit(1);bit(1);put(name);
            ch=in();if(ch==' ')ch=in();
            while(ch!=EOF && ch!=10){bit(1);put(ch);ch=in();}
            bit(0);tape_put(0);
            say("Saved ");out(name);out(10);
        }else if(!found)say("Missing\n");
        else if(cmd=='D')say("Removed\n");
    }
}
