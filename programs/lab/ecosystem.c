// Grass grows, hares graze and reproduce, foxes hunt and starve.
// Synchronous turn marker prevents a moved animal from acting twice.
#width 16
word land[240], energy[240], moved[240], dir[]={1,-1,20,-20};
word symbols[]=" .hF#";
word seed, turn, i, j, t, count[5], limit, a;
word rnd(){seed=seed*25173+13849; return seed>>8;}
void num(word n){if(n>=10)num(n/10);out('0'+n%10);}
void draw(){
    if(turn)out(12);
    for(i=0;i<5;i++)count[i]=0;
    for(i=0;i<240;i++){
        count[land[i]]++; out(symbols[land[i]]);
        if(i%20==19)out(10);
    }
    say("Day ");num(turn);say("   Grass ");num(count[1]);
    say("   Hares ");num(count[2]);say("   Foxes ");num(count[3]);out(10);
}
void main(){
    seed=in();limit=in();if(limit>200)limit=20;
    for(i=0;i<240;i++){
        land[i]=1;
        if(rnd()<54)land[i]=2;
        if(rnd()<10)land[i]=3;
        if(i<20 || i>=220 || i%20==0 || i%20==19)land[i]=4;
        energy[i]=10;
    }
    draw();
    for(turn=1;turn<=limit;turn++){
        for(i=21;i<219;i++){
            t=land[i];
            if(!t && rnd()<32)land[i]=1;
            if(t<2 || t==4 || moved[i]==turn)continue;
            energy[i]--;
            if(!energy[i]){land[i]=0;continue;}
            a=rnd();
            for(j=0;j<4;j++){
                word dest=i+dir[(a+j)&3];
                if(land[dest]==t-1){a+=j;break;}
            }
            j=i+dir[a&3];
            if(land[j]>=t)continue;
            if(land[j]==t-1)energy[i]+=t==3?7:3;
            land[j]=t; moved[j]=turn;
            if(energy[i]>=20){
                energy[i]>>=1;
            }else land[i]=0;
            energy[j]=energy[i];
        }
        draw();
    }
}
