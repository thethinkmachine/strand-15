// Tabular Q learning. Deterministic transitions, alpha=1, gamma=7/8.
// Random starts and exploratory actions, then a greedy rollout from S.
#width 16
word map[]="###########S..#....##.#.#.##.##.#...#..##.#####.###.......G###########";
word q[280], d[]={1,10,-1,-10}, arrow[]=">v<^";
word seed, episode, steps, s, a, next, i, reward, wins, limit;
word rnd(){seed=seed*25173+13849;return seed>>8;}
word best(word p){
    word j, b=0;
    for(j=1;j<4;j++)if(q[4*p+j]>q[4*p+b])b=j;
    return b;
}
void num(word n){if(n>=10)num(n/10);out('0'+n%10);}
void draw(){
    say("Training successes ");num(wins);out(10);
    for(i=0;i<70;i++){
        if(i==s && map[i]!='G')out('@');else out(map[i]);
        if(i%10==9)out(10);
    }
}
void main(){
    limit=in();seed=in();if(limit>500)limit=110;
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
    s=11;
    for(steps=0;steps<60 && map[s]!='G';steps++){
        a=best(s);if(!q[4*s+a])break;
        draw();out(12);
        map[s]=arrow[a];s+=d[a];
    }
    draw();
    if(map[s]=='G'){say("Solved in ");num(steps);say(" steps\n");}
    else say("No route learned yet\n");
}
