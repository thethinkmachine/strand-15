// Lantern Deep. WASD moves or attacks. Find gold and descend three floors.
#width 16
word i, j, p, c, d, hero, hp, seed, next, turn, gold, floor;
word map[240];
word rnd(){seed=seed*25173+13849;return seed>>8;}
void num(word n){if(n>=10)num(n/10);out('0'+n%10);}
void level(){
    floor++;hero=21;
    for(i=0;i<240;i++){
        map[i]='.';
        if(i<20 || i>=220 || !(i%20) || i%20==19 || rnd()<48)map[i]='#';
    }
    // A guaranteed route across the top and down the right.
    for(i=21;i<=38;i++)map[i]='.';
    for(i=38;i<219;i+=20)map[i]='.';
    for(i=0;i<14+floor;i++){
        while(1){j=rnd();if(j<220 && j>21 && map[j]=='.')break;}
        if(i<7)map[j]='$';else if(i<10)map[j]='!';else map[j]='g';
    }
    map[218]='>';
}
void draw(){
    if(turn)out(12);
    d=map[hero];map[hero]='@';p=map;
    for(i=12;i;i--){
        for(j=5;j;j--){out(*p++);out(*p++);out(*p++);out(*p++);}
        out(10);
    }
    map[hero]=d;
    say("HP ");num(hp);say("  Gold ");num(gold);say("  Floor ");num(floor);out(10);
}
void main(){
    hp=16;seed=5;level();draw();
    while(hp){
        c=in();if(c==EOF)return;
        if(c=='w')d=-20;else if(c=='s')d=20;else if(c=='a')d=-1;else if(c=='d')d=1;else continue;
        next=hero+d;if(map[next]=='#')continue;
        turn++;
        if(map[next]=='g'){map[next]='.';gold++;}
        else{
            hero=next;
            if(map[hero]=='$')gold++;
            if(map[hero]=='!' && hp<20)hp+=3;
            if(map[hero]=='>'){
                if(floor==3){draw();say("Escaped with ");num(gold);say(" gold!\n");return;}
                level();draw();continue;
            }
            map[hero]='.';
        }
        // Each goblin takes at most one action, pursuing along one axis.
        for(i=21;i<219 && hp;i++)if(map[i]=='g'){
            if(hero%20==i%20 || (hero/20!=i/20 && rnd()<128))j=hero>i?i+20:i-20;
            else j=hero%20>i%20?i+1:i-1;
            if(j==hero)hp--;
            else if(map[j]=='.'){map[j]='G';map[i]='.';}
        }
        p=map+21;for(i=198;i;i--){if(*p=='G')*p='g';p++;}
        draw();
    }
    say("The lantern goes dark.\n");
}
