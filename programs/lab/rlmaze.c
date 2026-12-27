// Tabular Q learning. Deterministic transitions, alpha=1, gamma=7/8.
// Random starts and exploratory actions, then a greedy rollout from S.
// Input: how many episodes and a seed. With neither it picks its own.
// The picture is that of docs/screen.md.
#width 16
word map[]="###########S..#....##.#.#.##.##.#...#..##.#####.###.......G###########";
word q[280], d[]={1,10,-1,-10}, arrow[]=">V<^";
word seed, episode, steps, s, a, next, i, reward, wins, limit;
word rnd(){seed=seed*25173+13849;return seed>>8;}
word best(word p){
    word j, b=0;
    for(j=1;j<4;j++)if(q[4*p+j]>q[4*p+b])b=j;
    return b;
}
void num(word n){if(n>=10)num(n/10);out(15);out(1);out('0'+n%10);}
// Cell i in one colour, with a letter on it
void cell(word colour,word letter){
    out(2);out(colour);out(6);out(i%10*8);out(i/10*8);out(8);out(8);
    if(letter){out(2);out(letter=='G'?7:2);out(9);out(i%10*8+3);out(i/10*8+2);out(letter);}
}
void draw(){
    for(i=0;i<70;i++)cell(map[i]=='#'?13:1,map[i]=='#' || map[i]=='.'?0:map[i]);
}
void main(){
    out(16);out(1);out(1);               // where nobody types numbers the answer is 0
    limit=in();seed=in();
    if(!limit && !seed){limit=90;seed=42;}
    if(limit>500)limit=110;
    out(16);out(1);out(170);
    out(1);out(80);out(56);
    out(3);out(13);out(103);out(57);out(84);
    draw();
    out(15);out(8);say("Training");out(0);
    for(episode=0;episode<limit;episode++){
        s=11;
        if(episode%3)while(1){s=rnd()&63;if(map[s]=='.')break;}
        for(steps=0;steps<40;steps++){
            a=best(s);
            if(!q[4*s+a] || rnd()<56)a=rnd()&3;
            next=s+d[a];reward=0;
            if(map[next]=='G')reward=1024;
            else if(map[next]!='#')reward=(7*q[4*next+best(next)])>>3;
            q[4*s+a]=reward;
            if(map[next]=='G'){wins++;break;}
            if(map[next]!='#')s=next;
        }
    }
    out(15);out(20);out(12);say("Training successes ");num(wins);
    s=11;
    for(steps=0;steps<60 && map[s]!='G';steps++){
        a=best(s);if(!q[4*s+a])break;
        i=s;cell(6,0);out(0);
        cell(1,arrow[a]);s+=d[a];
    }
    i=s;cell(6,map[s]=='G'?'G':0);
    if(map[s]=='G'){out(15);out(11);say("\nSolved in ");num(steps);out(15);out(6);say(" steps");}
    else{out(15);out(21);say("\nNo route learned yet");}
    out(0);
}
