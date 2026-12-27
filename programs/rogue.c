// Lantern Deep. The arrows move or attack. Find gold and descend three floors.
// It writes a page of text and reads the keyboard of docs/screen.md.
#width 16
word i, j, p, c, d, hero, hp, seed, next, turn, gold, floor;
const END='z';
word map[241];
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
    // The whole page is one piece: 1 for a new page, 252 for the map, 22 for the line under it, and any second digits
    out(15);out(275+(hp>9)+(gold>9));out(12);
    d=map[hero];map[hero]='@';p=map;
    for(i=12;i;i--){
        for(j=5;j;j--){out(*p++);out(*p++);out(*p++);out(*p++);}
        out(10);
    }
    map[hero]=d;
    say("HP ");num(hp);say("  Gold ");num(gold);say("  Floor ");num(floor);out(10);
    out(0);
}
void main(){
    hp=16;seed=5;map[240]=END;level();draw();
    while(hp){
        c=in();if(c==EOF)return;
        if(c>31)continue;
        if(c&4)d=-20;else if(c&8)d=20;else if(c&1)d=-1;else if(c&2)d=1;else continue;
        next=hero+d;if(map[next]=='#')continue;
        turn++;
        if(map[next]=='g'){map[next]='.';gold++;}
        else{
            hero=next;
            if(map[hero]=='$')gold++;
            if(map[hero]=='!' && hp<20)hp+=3;
            if(map[hero]=='>'){
                if(floor==3){draw();out(15);out(21+(gold>9));say("Escaped with ");num(gold);say(" gold!\n");out(0);return;}
                level();draw();continue;
            }
            map[hero]='.';
        }
        // Each goblin takes at most one action, pursuing along one axis.
        // One that moves ahead of the search is a G until the search gets there, so it does not move twice.
        // Everything else on the map is below G, and the last word of it ends the search.
        p=map+21;
        while(1){
            while(*p<'G')p++;
            if(*p==END)break;
            if(*p=='G')*p='g';
            else if(hp){
                i=p-map;
                if(hero%20==i%20 || (hero/20!=i/20 && rnd()<128))j=hero>i?i+20:i-20;
                else j=hero%20>i%20?i+1:i-1;
                if(j==hero)hp--;
                else if(map[j]=='.'){map[j]=j>i?'G':'g';*p='.';}
            }
            p++;
        }
        draw();
    }
    out(15);out(23);say("The lantern goes dark.\n");out(0);
}
