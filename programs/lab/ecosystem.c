// Grass grows, hares graze and reproduce, foxes hunt and starve.
// Synchronous turn marker prevents a moved animal from acting twice.
// Input: a seed and how many days. With neither it picks its own.
// The picture is that of docs/screen.md: each kind of cell is a shape, placed where it changed.
#width 16
word land[240], energy[240], moved[240], dir[]={1,-1,20,-20};
word drawn[240], art[]={20,20,30,125,62,36, 68,124,125,63,62,36};
word seed, turn, i, j, t, count[5], limit, a;
word rnd(){seed=seed*25173+13849; return seed>>8;}
void num(word n){if(n>=10)num(n/10);out(15);out(1);out('0'+n%10);}
// Nothing, grass, a hare, a fox and a wall are shapes 0 to 4
void shapes(){
    for(t=0;t<5;t++){
        out(10);out(t);out(8);out(8);
        out(2);out(20);out(6);out(0);out(0);out(8);out(8);
        out(2);out(20+t);
        if(t==1){out(6);out(2);out(2);out(4);out(4);}
        if(t==4){out(6);out(0);out(0);out(8);out(8);}
        if(t==2 || t==3)for(j=0;j<6;j++)for(i=0;i<7;i++)
            if(art[6*t-12+j]&(64>>i)){out(5);out(i);out(j+1);}
        out(11);
    }
}
void draw(){
    for(i=0;i<5;i++)count[i]=0;
    for(i=0;i<240;i++){
        count[land[i]]++;
        if(land[i]+1!=drawn[i]){
            drawn[i]=land[i]+1;
            out(12);out(land[i]);out(i%20*8);out(i/20*8);out(0);
        }
    }
    out(15);out(5);out(12);say("Day ");num(turn);
    out(15);out(7);say("\nGrass ");num(count[1]);
    out(15);out(8);say("  Hares ");num(count[2]);
    out(15);out(8);say("  Foxes ");num(count[3]);
    out(0);
}
void main(){
    out(16);out(1);out(1);               // where nobody types numbers the answer is 0
    seed=in();limit=in();
    if(!seed && !limit){seed=42;limit=50;}
    if(limit>200)limit=20;
    out(16);out(1);out(350);
    out(1);out(160);out(96);
    out(3);out(20);out(19);out(24);out(38);
    out(3);out(21);out(67);out(168);out(118);
    out(3);out(22);out(255);out(243);out(210);
    out(3);out(23);out(255);out(99);out(62);
    out(3);out(24);out(68);out(53);out(89);
    shapes();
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
