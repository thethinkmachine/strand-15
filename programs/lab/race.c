// Drift Circuit. Every key advances time. A/D steer, W/S throttle, . coasts.
#width 16
word bend[]={0,1,2,3,4,4,4,3,2,1,0,-1,-2,-3,-4,-4,-4,-4,-3,-2,-1,0,1,2,2,2,1,0,0,0,0,0};
word speed, pos, x, row, center, width, car, key, fuel, crash, t, lane, turns;
void num(word n){if(n>=10)num(n/10);out('0'+n%10);}
void draw(){
    say("   .-^^-.      .-^^-.    .-^^-.\n");
    for(row=0;row<12;row++){
        t=pos+10-row;center=16+bend[t&31];width=2+row/3;
        for(x=0;x<33;x++){
            if(row==10 && x+1>=car && x<=car+1){
                if(crash)out('X');else if(x==car)out('^');else out('o');
            }else if(x+width==center || x==center+width)out('|');
            else if(x+width<center || x>center+width)out((x+7*t)%17?' ':'*');
            else if(x==center && (t&2))out(':');
            else out('.');
        }
        out(10);
    }
    say("Turn ");num(turns);say("  Dist ");num(pos);say("  Speed ");num(speed);say("  Hull ");num(fuel);out(10);
}
void main(){
    car=16;fuel=4;speed=1;
    draw();
    while(fuel && pos<96){
        key=in();if(key==EOF)return;
        if(key=='a' && car>1)car--;
        if(key=='d' && car<31)car++;
        if(key=='w' && speed<4)speed++;
        if(key=='s' && speed>1)speed--;
        turns++;crash=0;
        for(lane=0;lane<speed;lane++){
            pos++;center=16+bend[pos&31];
            if(car+3<center || car>center+3){
                fuel--;crash=1;speed=1;car=center;break;
            }
            if(pos==96)break;
        }
        out(12);draw();
    }
    if(fuel)say("Finish!\n");else say("Wrecked\n");
}
