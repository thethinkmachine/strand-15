// Tiny kernel. Four isolated user processes, timer-driven round robin at
// bytecode boundaries, private pages, immutable images, tape-backed files.
// Input is a shell script, one command per line. No host file access.
#width 16
word line[256], image[512], mem[64], ip[4], ptr[4], alive[4], name[4], jumps[512];
word stack[128], tick, current, cursor, which, n, c, id, size, data[256];
word writeCmd[]="write", listCmd[]="ls", catCmd[]="cat", rmCmd[]="rm", psCmd[]="ps";
word spawnCmd[]="spawn", runCmd[]="run", killCmd[]="kill", helpCmd[]="help", exitCmd[]="exit";
void num(word v){if(v>9)num(v/10);out('0'+v%10);}
void help(){
    say("write a text | cat a | ls | rm a\nspawn a | ps | run 50 | kill 0 | exit\n");
    say("Code: digits + - < > [ ] . ! @file :file\n");
}
word match(word p){
    cursor=0;
    while(*p)if(line[cursor++]!=*p++)return 0;
    if(line[cursor] && line[cursor]!=' ')return 0;
    while(line[cursor]==' ')cursor++;
    return 1;
}
word arg(){
    word v=0;
    while(line[cursor]>='0' && line[cursor]<='9')v=v*10+line[cursor++]-'0';
    return v;
}
void putbit(word b){tape_put(b);tape_right();}
word getbit(){word b=tape_get();tape_right();return b;}
void putbyte(word x){word i;for(i=0;i<8;i++){putbit(x);x>>=1;}}
word getbyte(){word i,x=0;for(i=0;i<8;i++)x|=getbit()<<i;return x;}
// On tape: present, active, file name, length, contents. Replacements
// tombstone the old record. Reads operate on the kernel's transfer buffer.
word disk(word op,word file){
    word live,tag,len,i,x,found=0;
    while(!tape_left()){}
    while(getbit()){
        live=getbit();tag=getbyte();len=getbyte();
        if(live && op=='l'){out(tag);say("  ");num(len);say(" bytes\n");}
        if(live && file==tag){
            found=1;
            if(op=='w'||op=='d'){
                for(i=0;i<17;i++)tape_left();
                tape_put(0);
                for(i=0;i<17;i++)tape_right();
            }
            if(op=='r')size=len;
        }
        for(i=0;i<len;i++){
            x=getbyte();if(file==tag && live && op=='r')data[i]=x;
        }
    }
    if(op=='w'){
        tape_left();putbit(1);putbit(1);putbyte(file);putbyte(size);
        for(i=0;i<size;i++)putbyte(data[i]);
        tape_put(0);return 1;
    }
    return found;
}
void spawn(word file){
    word p,i,b,j,sp=0;
    for(p=0;p<4 && alive[p];p++){}
    if(p==4){say("No free slot\n");return;}
    if(!disk('r',file)){say("No file\n");return;}
    if(size>127){say("Image too large\n");return;}
    b=p*128;
    for(i=0;i<size;i++){
        image[b+i]=data[i];
        if(data[i]=='[')stack[sp++]=b+i;
        if(data[i]==']'){
            if(!sp){say("Loop error\n");return;}
            j=stack[--sp];jumps[j]=b+i;jumps[b+i]=j;
        }
        if((data[i]=='@'||data[i]==':') && (i+1>=size || data[i+1]<'a' || data[i+1]>'z')){
            say("File operand missing\n");return;
        }
    }
    if(sp){say("Loop error\n");return;}
    image[b+size]=0;
    for(i=0;i<16;i++)mem[16*p+i]=0;
    ip[p]=b;ptr[p]=0;name[p]=file;alive[p]=1;
    say("Started PID ");num(p);out(10);
}
void prefix(word p){out('[');num(p);say("] ");}
void dispatch(word p){
    word ins=image[ip[p]++], addr=16*p+ptr[p],i;
    if(!ins){alive[p]=0;prefix(p);say("exit\n");return;}
    if(ins>='0' && ins<='9')mem[addr]=ins-'0';
    else if(ins=='+')mem[addr]++;
    else if(ins=='-')mem[addr]--;
    else if(ins=='<')ptr[p]=(ptr[p]-1)&15;
    else if(ins=='>')ptr[p]=(ptr[p]+1)&15;
    else if(ins=='[' && !mem[addr])ip[p]=jumps[ip[p]-1]+1;
    else if(ins==']' && mem[addr])ip[p]=jumps[ip[p]-1]+1;
    else if(ins=='.'){prefix(p);num(mem[addr]);out(10);}
    else if(ins=='!'){prefix(p);out(mem[addr]&255);out(10);}
    else if(ins=='@'){
        prefix(p);
        if(disk('r',image[ip[p]++])){
            for(i=0;i<size;i++)out(data[i]);
        }else say("No file");
        out(10);
    }else if(ins==':'){
        data[0]=mem[addr]&255;size=1;disk('w',image[ip[p]++]);
    }else if(ins!='[' && ins!=']' && ins!=' '){alive[p]=0;prefix(p);say("illegal instruction\n");}
}
void schedule(word budget){
    word j;
    while(budget--){
        for(j=0;j<4 && !alive[current];j++)current=(current+1)&3;
        if(j==4)break;
        dispatch(current);
        tick++;current=(current+1)&3;
    }
}
void ps(){
    word j,free=4;
    say("Clock ");num(tick);say("\nPID FILE PC ACC\n");
    for(j=0;j<4;j++)if(alive[j]){
        free--;num(j);say("   ");out(name[j]);say("    ");num(ip[j]-128*j);
        say("  ");num(mem[16*j+ptr[j]]);out(10);
    }
    num(free*16);say(" user words free\n");
}
void main(){
    say("TINY KERNEL   4 slots   tape mounted\n");help();
    while(1){
        n=0;say("$ ");
        while(1){
            c=in();if(c==EOF||c==32)break;                // Enter, and Space is 16: docs/screen.md
            if(c==16)c=' ';
            if(c==127 && n){n--;out(8);}
            if(n<255 && c>=32 && c<127){line[n++]=c;out(c);}
        }
        if(!n && c==EOF)break;
        out(10);
        if(!n)continue;
        line[n]=0;
        if(match(exitCmd))break;
        if(match(helpCmd))help();
        else if(match(psCmd))ps();
        else if(match(listCmd))disk('l',0);
        else if(match(runCmd)){id=arg();schedule(id?id:100);}
        else if(match(killCmd)){
            id=arg();if(id<4 && alive[id]){alive[id]=0;say("Stopped\n");}else say("No task\n");
        }else{
            if(match(writeCmd))which='w';
            else if(match(catCmd))which='r';
            else if(match(rmCmd))which='d';
            else if(match(spawnCmd))which='s';
            else {say("Unknown command\n");continue;}
            id=line[cursor++];
            if(id<'a'||id>'z'){say("Use one letter a-z\n");continue;}
            if(which=='s')spawn(id);
            if(which=='w'){
                if(cursor<n && line[cursor]==' ')cursor++;
                size=0;while(cursor<n)data[size++]=line[cursor++];
                disk('w',id);
            }
            if(which=='r'||which=='d'){
                if(!disk(which,id))say("No file\n");
                else if(which=='r'){for(id=0;id<size;id++)out(data[id]);out(10);}
            }
        }
    }
    say("Shutdown\n");
}
