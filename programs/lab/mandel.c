// Q12 complex coordinates. Magnitudes keep logical shifts unsigned.
// One 64 x 32 frame per command. z zooms, x backs out, wasd pans.
#width 32
word ramp[]="  ..::--==++**oo00OO##%%@@";
word cx, cy, step, row, col, a, b, x, y, ax, ay, xx, yy, xy, n, key;
void draw(){
    for(row=0;row<32;row++){
        b=cy+(row-16)*step*2;
        for(col=0;col<64;col++){
            a=cx+(col-32)*step;
            x=0;y=0;
            for(n=0;n<48;n++){
                ax=x;ay=y;
                if(x>=2147483648)ax=-x;
                if(y>=2147483648)ay=-y;
                if(ax>8192 || ay>8192)break;
                xx=ax*ax;yy=ay*ay;
                if(xx+yy>67108864)break;
                xy=(ax*ay)>>11;
                if((x^y)>=2147483648)xy=-xy;
                x=(xx>>12)-(yy>>12)+a;
                y=xy+b;
            }
            if(n==48)out('@');else out(ramp[n%24]);
        }
        out(10);
    }
}
void main(){
    cx=-2048;step=208;
    draw();
    while(1){
        key=in();if(key==EOF)return;
        if(key=='z' && step>1)step>>=1;
        if(key=='x' && step<208)step<<=1;
        if(key=='a')cx-=step*6;
        if(key=='d')cx+=step*6;
        if(key=='w')cy-=step*6;
        if(key=='s')cy+=step*6;
        out(12);draw();
    }
}
