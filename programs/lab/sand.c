// Sand, water, stone. Enter starts and stops, and every other key is one tick.
// The arrows or a and d move the nozzle. 1 sand, 2 water, 3 stone, 0 nothing.
// Gravity resolves bottom-up. The picture and the keys are those of docs/screen.md.
// Cells: 0 air, 1 sand, 2 water, 3 fixed wall, 4 loose stone.
#width 16
word grid[384], mark[384], tick, x, i, c, t, side, drop, going;
word colour[]={4292, 62883, 19551, 35794, 35794};
word swap(word a,word b){
    word v=grid[b];
    if(v && !(grid[a]!=2 && v==2))return 0;
    grid[b]=grid[a];grid[a]=v;mark[b]=tick;return 1;
}
void draw(){
    out(14);out(389);out(0);out(0);out(32);out(12);out(0);
    for(i=0;i<384;i++)out(i==x?64759:colour[grid[i]]);
    out(0);
}
void main(){
    x=16;drop=1;
    out(1);out(32);out(12);
    for(i=0;i<384;i++)if(!(i&31)||(i&31)==31||i>=352)grid[i]=3;
    for(i=0;i<9;i++){grid[164+i]=3;grid[178+i]=3;}
    draw();
    while(1){
        c=in();if(c==EOF)return;
        if(c==32){
            going=1-going;out(16);out(1);out(going?150:0);
            if(!going){out(0);continue;}
        }
        tick++;
        if((c=='a' || c==1) && x>1)x--;
        if((c=='d' || c==2) && x<30)x++;
        if(c>='0' && c<='3')drop=c=='3'?4:c-'0';
        if(!grid[32+x])grid[32+x]=drop;
        for(i=351;i>=33;i--){
            t=grid[i];if(!t || t==3 || mark[i]==tick)continue;
            side=(tick+i)&1 ? 1 : -1;
            // Stone only falls straight down, so it stacks into a wall.
            if(swap(i,i+32) || t==4)continue;
            if(swap(i,i+32+side))continue;
            if(swap(i,i+32-side))continue;
            if(t==2 && !swap(i,i+side))swap(i,i-side);
        }
        draw();
    }
}
