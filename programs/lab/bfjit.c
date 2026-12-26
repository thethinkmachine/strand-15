// Native Brainfuck compiler. Source ends at ! or EOF, then program input.
// X points into a circular array of 1024 8-bit cells.
#width 16
word src[512], pc[513], mate[512], stack[512], cells[1024];
word i, n, sp, p, c;
void bad(){say("Unmatched loop or source too long\n");halt();}
void main(){
    p=CODE+2;
    while(1){
        c=in();if(c==EOF || c=='!')break;
        if(n==512)bad();
        pc[n]=p;src[n]=c;
        if(c=='+' || c=='-')p+=4;
        else if(c=='>' || c=='<')p+=6;
        else if(c=='.')p+=2;
        else if(c==',')p+=4;
        else if(c=='['){stack[sp++]=n;p+=3;}
        else if(c==']'){
            if(!sp)bad();
            i=stack[--sp];mate[n]=i;mate[i]=n;p++;
        }else continue;
        n++;
    }
    if(sp)bad();
    pc[n]=p;
    emitop('I');emitw(cells);emitop('U');emitop('0');
    for(i=0;i<n;i++){
        c=src[i];
        if(c=='+' || c=='-'){
            emitop('I');emitop('*');
            if(c=='+')emitop('A');else emitop('S');
            emitw(1);emitop('N');emitw(255);emitop('T');emitop('*');
        }else if(c=='>' || c=='<'){
            emitop('V');emitop('0');
            emitop('S');emitw(cells);
            if(c=='>')emitop('A');else emitop('S');
            emitw(1);emitop('N');emitw(1023);
            emitop('A');emitw(cells);emitop('U');emitop('0');
        }else if(c=='.'){
            emitop('I');emitop('*');emitop('.');emitop('0');
        }else if(c==','){
            emitop('I');emitw(0);emitop('?');emitop('0');
            emitop('N');emitw(255);emitop('T');emitop('*');
        }else if(c=='['){
            emitop('I');emitop('*');emitop('C');emitw(0);
            emitop('B');emitw(pc[mate[i]+1]);
        }else{
            emitop('P');emitw(pc[mate[i]]);
        }
    }
    emitop('R');emitop('0');
    run();
}
