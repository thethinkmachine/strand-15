// Two-symbol debugger. Rules use the same format as universal.c.
// 1 step, 2 run (max 500), 3 STATE breakpoint, 4 undo, 5 flip, 6 inspect.
#width 16
word rules[120], history[512], head, state, steps, bp, n, i, key, k, side;
void num(word x){if(x>=10)num(x/10);out('0'+x%10);}
// Interleave the two halves of a two-way tape. No finite array for cells.
void move(word right){
    if(right!=side){tape_right();tape_right();}
    else if(side){
        tape_left();if(tape_left())side=0;
    }else if(tape_left()){tape_right();side=1;}
    else tape_left();
}
void view(){
    word j;
    say("Step ");num(steps);say("  State ");num(state);say("  ");
    for(j=0;j<7;j++)move(0);
    for(j=0;j<15;j++){
        if(j==7)out('[');
        out('0'+tape_get());
        if(j==7)out(']');
        move(1);
    }
    for(j=0;j<8;j++)move(0);
    if(!state)say("  HALT");
    else if(bp==state)say("  BREAK");
    out(10);
}
void step(){
    word bit=tape_get(), r=(state-1)*6+bit*3;
    history[head]=state*4+bit*2+rules[r+1];
    head=(head+1)&511;
    if(k<512)k++;
    tape_put(rules[r]);move(rules[r+1]);state=rules[r+2];steps++;
}
void main(){
    word j,v;
    state=1;n=in();
    if(!n || n>20)return;
    for(i=0;i<6*n;i++){
        rules[i]=in();
        if(rules[i]>(i%3==2?n:1)){say("Bad rule\n");return;}
    }
    view();
    while(1){
        key=in();if(key==EOF)return;
        if(key>='0')key-='0';                            // a key, or a plain number
        if(key==1 && state)step();
        if(key==2)for(j=0;j<500 && state;j++){step();if(state==bp)break;}
        if(key==3){bp=in();if(bp>='0')bp-='0';}
        if(key==4 && k){
            head=(head-1)&511;k--;v=history[head];
            move(1-(v&1));tape_put(v>>1);state=v>>2;steps--;
        }
        if(key==5){tape_put(1-tape_get());k=0;}
        view();
    }
}
