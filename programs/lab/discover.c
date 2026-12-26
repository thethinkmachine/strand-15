// Iterative deepening over ADD X, SHL, ADD #1, SUB #1.
// X retains the input. Every candidate is affine in x modulo 2^16.
// Matching both coefficients proves agreement for all 65,536 inputs.
#width 16
word target, offset, sample, path[12], depth, visits, i;
void num(word v){if(v>9)num(v/10);out('0'+v%10);}
word search(word k,word a,word b){
    word op;
    if(k==depth){visits++;return a==target && b==offset;}
    for(op=0;op<4;op++){
        path[k]=op;
        if(op==0 && search(k+1,a+1,b))return 1;
        if(op==1 && search(k+1,a+a,b+b))return 1;
        if(op==2 && search(k+1,a,b+1))return 1;
        if(op==3 && search(k+1,a,b-1))return 1;
    }
    return 0;
}
void main(){
    target=in();offset=in();sample=in();
    for(depth=0;depth<=7;depth++)if(search(0,1,0))break;
    if(depth>7){say("No solution within 7 operations\n");return;}
    say("Candidates ");num(visits);say("\nLDA #");num(sample);say("\nTAX\n");
    emitop('I');emitw(sample);emitop('U');emitop('0');
    for(i=0;i<depth;i++){
        if(path[i]==0){say("ADD X\n");emitop('A');emitop('x');}
        if(path[i]==1){say("SHL\n");emitop('<');emitop('0');}
        if(path[i]==2){say("ADD #1\n");emitop('A');emitw(1);}
        if(path[i]==3){say("SUB #1\n");emitop('S');emitw(1);}
    }
    emitop('R');emitop('0');say("Native result ");num(run());out(10);
}
