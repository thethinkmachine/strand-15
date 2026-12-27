// Drift Circuit. Left and right steer, up and down change the speed, and every turn is one step along the road.
// It writes a page of text and reads the keyboard of docs/screen.md.
#width 16
word n, bush, middle, t, row, center, width, car, crash, x, right, key, speed, pos, fuel, lane, turns;
word bend[]={0,1,2,3,4,4,4,3,2,1,0,-1,-2,-3,-4,-4,-4,-4,-3,-2,-1,0,1,2,2,2,1,0,0,0,0,0};
void num(word n){if(n>=10)num(n/10);out('0'+n%10);}
void draw(){
    // The whole page is one piece. Its length, and any second digits
    out(15);out(473+(turns>9)+(pos>9));out(12);
    say("   .-^^-.      .-^^-.    .-^^-.\n");
    for(row=0;row<12;row++){
        t=pos+10-row;center=16+bend[t&31];width=2+row/3;
        if(row==10){
            // The row with the car, which can also be off the road.
            for(x=0;x<33;x++){
                if(x+1>=car && x<=car+1){
                    if(crash)out('X');else if(x==car)out('^');else out('o');
                }else if(x+width==center || x==center+width)out('|');
                else if(x+width<center || x>center+width)out((x+7*t)%17?' ':'*');
                else if(x==center && (t&2))out(':');
                else out('.');
            }
        }else{
            // Runs of grass and road. There is a bush every 17 places.
            middle=(t&2)?':':'.';
            bush=17-(7*t+16)%17;
            for(n=center-width;n;n--){bush--;if(bush)out(' ');else{out('*');bush=17;}}
            out('|');
            for(n=width-1;n;n--)out('.');
            out(middle);
            for(n=width-1;n;n--)out('.');
            out('|');
            right=center+width+1;
            bush=17-(right+7*t+16)%17;
            for(n=33-right;n;n--){bush--;if(bush)out(' ');else{out('*');bush=17;}}
        }
        out(10);
    }
    say("Turn ");num(turns);say("  Dist ");num(pos);say("  Speed ");num(speed);say("  Hull ");num(fuel);out(10);
    out(0);
}
void main(){
    car=16;fuel=4;speed=1;
    out(16);out(1);out(420);
    draw();
    while(fuel && pos<96){
        key=in();if(key==EOF)return;
        if(key&1 && car>1)car--;
        if(key&2 && car<31)car++;
        if(key&4 && speed<4)speed++;
        if(key&8 && speed>1)speed--;
        turns++;crash=0;
        for(lane=0;lane<speed;lane++){
            pos++;center=16+bend[pos&31];
            if(car+3<center || car>center+3){
                fuel--;crash=1;speed=1;car=center;break;
            }
            if(pos==96)break;
        }
        draw();
    }
    out(15);out(8);
    if(fuel)say("Finish!\n");else say("Wrecked\n");
    out(0);
}
