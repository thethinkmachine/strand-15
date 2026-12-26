// Train a second-order character model. Reservoir sampling chooses a
// uniformly random occurrence of the last two characters in the corpus.
#width 16
word corpus[1024], n, seed, c, i, j, a, b, pick, matches;
void main(){
    while(n<1024){
        c=in();if(c==EOF)break;
        corpus[n++]=c;seed=seed*31+c;
    }
    if(n<3){say("Supply at least three letters.\n");return;}
    a=corpus[0];b=corpus[1];out(a);out(b);
    for(i=0;i<158;i++){
        matches=0;
        for(j=2;j<n;j++){
            if(corpus[j-2]!=a || corpus[j-1]!=b)continue;
            matches++;seed=seed*25173+13849;
            if((seed>>3)%matches==0)pick=corpus[j];
        }
        if(!matches){out(' ');a=corpus[0];b=corpus[1];out(a);out(b);}
        else {out(pick);a=b;b=pick;}
    }
    out(10);
}
