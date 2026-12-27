// Pocket chess. 0x88 squares. Type a move such as e2e4 and Enter, or only Enter for a CPU move.
// It writes a page of text and reads the keyboard of docs/screen.md.
// The high bit of each piece denotes black. All trials restore the board.
#width 16
word board[128], moved[128], king[9], side, ep, half, ply, c, from, to, promotion;
word names[]=".PNBRQK..pnbrqk";
word order[]={4,2,3,5,6,3,2,4}, cost[]={0,10,32,33,50,90,100};
word dirs[]={1,-1,16,-16,15,-15,17,-17}, leaps[]={14,-14,18,-18,31,-31,33,-33};
word bestA,bestB;
word valid(word p){return p<128 && !(p&8);}
word pawnStep(word colour){return colour? -16:16;}

// Is a square attacked? Walk from the target to the first obstruction.
word attacked(word sq, word by){
    word i,p,v;
    for(i=0;i<8;i++){
        p=sq+leaps[i];
        if(valid(p) && board[p]==by+2)return 1;
        p=sq+dirs[i];
        if(!valid(p))continue;
        if(board[p]==by+6)return 1;
        if(i>=4 && board[p]==by+1 && (p+pawnStep(by)==sq+1 || p+pawnStep(by)==sq-1))return 1;
        while(valid(p) && !board[p])p+=dirs[i];
        if(!valid(p))continue;
        v=board[p];
        if(v==by+5 || (i<4 && v==by+4) || (i>=4 && v==by+3))return 1;
    }
    return 0;
}
word possible(word a,word b){
    word piece=board[a]&7, diff=b-a, step=pawnStep(side), i, p;
    if(a==b || !piece || (board[a]&8)!=side)return 0;
    if(board[b] && ((board[b]&8)==side || (board[b]&7)==6))return 0;
    if(piece==1){
        if(diff==step)return !board[b];
        if(diff==2*step && (a>>4)==(side?6:1))return !board[b] && !board[a+step];
        return (diff==step+1 || diff==step-1) && (board[b] || b==ep);
    }
    if(piece==2){
        for(i=0;i<8;i++)if(diff==leaps[i])return 1;
        return 0;
    }
    if(piece==6){
        for(i=0;i<8;i++)if(diff==dirs[i])return 1;
        if(moved[a] || (diff!=2 && diff!=-2) || attacked(a,8-side))return 0;
        p=diff==2?a+3:a-4;
        if(moved[p] || board[p]!=side+4)return 0;
        step=diff==2?1:-1;
        for(i=a+step;i!=p;i+=step)if(board[i])return 0;
        return !attacked(a+step,8-side);
    }
    for(i=0;i<8;i++){
        if((piece==3 && i<4) || (piece==4 && i>=4))continue;
        p=a+dirs[i];
        while(valid(p)){
            if(p==b)return 1;
            if(board[p])break;
            p+=dirs[i];
        }
    }
    return 0;
}
// Positive return means legal. Scores favour captures, promotions and check.
word play(word a,word b,word commit){
    word src=board[a], piece=src&7, victim=board[b], take=b, rook=128, dst, k=king[side], pts=1;
    if(!possible(a,b))return 0;
    if(piece==1 && b==ep){take=b-pawnStep(side);victim=board[take];}
    if(piece==6 && (a+2==b || b+2==a)){
        rook=b>a?a+3:a-4;dst=b>a?a+1:a-1;
        board[dst]=board[rook];board[rook]=0;
    }
    board[take]=0;board[b]=src;board[a]=0;
    if(piece==6)k=b;
    if(piece==1 && (b<8 || b>=112)){board[b]=side+promotion;pts+=80;}
    if(attacked(k,8-side))pts=0;
    else{
        pts+=cost[victim&7];
        if(!commit && attacked(king[8-side],side))pts+=4;
        if(!commit && b%16>=2 && b%16<=5 && b>=48 && b<80)pts+=2;
    }
    if(!pts || !commit){
        board[b]=0;board[a]=src;board[take]=victim;
        if(rook!=128){board[rook]=side+4;board[dst]=0;}
        return pts;
    }
    king[side]=k;moved[a]=1;moved[b]=1;
    if(rook!=128){moved[rook]=1;moved[dst]=1;}
    ep=128;
    if(piece==1 && (a+32==b || b+32==a))ep=(a+b)>>1;
    if(victim || piece==1)half=0;else half++;
    side=8-side;ply++;return pts;
}
word choose(word search){
    word a,b,pts,best=0;
    for(a=0;a<120;a++){
        if(!valid(a)||!board[a]||(board[a]&8)!=side)continue;
        for(b=0;b<120;b++)if(valid(b)){
            pts=play(a,b,0);
            if(pts>best){
                best=pts;bestA=a;bestB=b;
                if(!search)return 1;
            }
        }
    }
    return best;
}
void square(word p){out('a'+(p&7));out('1'+(p>>4));}
// Text goes in pieces, each with its length in front
void text(word length){out(15);out(length);}
// The next key. A letter shows on the page, and Space and Enter end a move.
void ask(){c=in();if(c>32 && c!=EOF){text(1);out(c);out(0);}}
// Read a coordinate such as e4. 128 means it was mistyped.
word coordinate(){
    word p=c-'a';
    if(p>7)return 128;
    ask();if(c<'1'||c>'8')return 128;
    p+=(c-'1')*16;ask();return p;
}
void draw(){
    word i,j;
    text(171);out(12);
    for(i=8;i;i--){
        out('0'+i);out(' ');
        for(j=0;j<8;j++){out(names[board[(i-1)*16+j]]);out(' ');}
        out(10);
    }
    say("  a b c d e f g h\n");
    if(ply){text(15);say("Last move ");square(from);square(to);out(10);}
    else{text(46);say("A move is like e2e4. Enter plays one for you.\n");}
}
void main(){
    word i,check;
    for(i=0;i<8;i++){
        board[i]=order[i];board[16+i]=1;
        board[112+i]=8+order[i];board[96+i]=9;
    }
    ep=128;king[0]=4;king[8]=116;promotion=5;
    c=0;
    while(1){
        draw();
        check=attacked(king[side],8-side);
        if(!choose(0)){
            if(check){text(23);if(side)say("Checkmate. White wins!\n");else say("Checkmate. Black wins!\n");}
            else{text(10);say("Stalemate\n");}
            out(0);return;
        }
        if(half>=100){text(20);say("Draw by fifty moves\n");out(0);return;}
        if(check){text(7);say("Check! ");}
        text(14);
        if(side)say("Black to move\n");else say("White to move\n");
        while(1){
            out(0);
            while(c<32)ask();
            if(c==EOF)return;
            promotion=5;
            if(c==32){
                choose(1);from=bestA;to=bestB;c=0;
            }else{
                from=coordinate();to=128;
                if(from<128)to=coordinate();
                if(to==128){
                    while(c>32 && c!=EOF)ask();
                    if(c<33)c=0;
                    text(24);say("\nEnter a move like e2e4\n");continue;
                }
                if((board[from]&7)==1 && (to<8||to>=112)){
                    if(c=='n')promotion=2;else if(c=='b')promotion=3;else if(c=='r')promotion=4;
                    if(c=='q'||promotion!=5)ask();
                }
                if(c<33)c=0;
            }
            if(play(from,to,1))break;
            text(14);say("\nIllegal move\n");
        }
    }
}
