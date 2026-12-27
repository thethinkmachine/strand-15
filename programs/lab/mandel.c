// Q12 complex coordinates. Magnitudes keep logical shifts unsigned.
// 64 x 32 points for each view. z zooms, x backs out, the arrows or wasd move.
// The picture and the keys are those of docs/screen.md.
#width 32
word colours[]={0x1c2662, 0x1017d5, 0x4f11df, 0x9a11e8, 0xe617ee, 0xee20b0,
    0xef2a72, 0xf03339, 0xf0723d, 0xf1b246, 0xf2ec50, 0x160c26};
word cx, cy, step, row, col, a, b, x, y, ax, ay, xx, yy, xy, n, key, shade, from;
// The points of one colour that are next to each other are one box
void strip(){
    out(2);out(shade+1);out(6);out(from);out(2*row);out(col-from);out(2);
}
void draw(){
    for(row=0;row<32;row++){
        b=cy+(row-16)*step*2;from=0;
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
            n=n==48?11:n%24>>1;
            if(col && n!=shade){strip();from=col;}
            shade=n;
        }
        strip();
        if((row&3)==3)out(0);
    }
}
void main(){
    cx=-2048;step=208;
    out(1);out(64);out(64);
    for(n=0;n<12;n++){
        x=colours[n];
        out(3);out(n+1);out(x>>16);out((x>>8)&255);out(x&255);
    }
    draw();
    while(1){
        key=in();if(key==EOF)return;
        if(key=='z' && step>1)step>>=1;
        if(key=='x' && step<208)step<<=1;
        if(key=='a' || key==1)cx-=step*6;
        if(key=='d' || key==2)cx+=step*6;
        if(key=='w' || key==4)cy-=step*6;
        if(key=='s' || key==8)cy+=step*6;
        draw();
    }
}
