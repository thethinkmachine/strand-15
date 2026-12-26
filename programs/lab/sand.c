// Sand, water, stone. One tick per command. Gravity resolves bottom-up.
// Cells: 0 air, 1 sand, 2 water, 3 fixed wall, 4 loose stone.
#width 16
word grid[384], mark[384], tick, x, i, c, t, side, drop;
word glyph[]=" .~##";
word swap(word a,word b){
    word v=grid[b];
    if(v && !(grid[a]!=2 && v==2))return 0;
    grid[b]=grid[a];grid[a]=v;mark[b]=tick;return 1;
}
void draw(){
    if(tick)out(12);
    for(i=0;i<384;i++){
        if(i==x)out('v');else out(glyph[grid[i]]);
        if((i&31)==31)out(10);
    }
}
void main(){
    x=16;drop=1;
    for(i=0;i<384;i++)if(!(i&31)||(i&31)==31||i>=352)grid[i]=3;
    for(i=0;i<9;i++){grid[164+i]=3;grid[178+i]=3;}
    draw();
    while(1){
        c=in();if(c==EOF)return;tick++;
        if(c=='a' && x>1)x--;
        if(c=='d' && x<30)x++;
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
