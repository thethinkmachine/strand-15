// Classical propositional proof by signed tableaux. Postfix letters a-z,
// ! negation, & conjunction, | disjunction and > implication.
#width 16
word op[80], lhs[80], rhs[80], stack[80], work[160], names[26];
word n, depth, c, i, leaves, model[26], used[26];
void num(word x){if(x>=10)num(x/10);out('0'+x%10);}
word child(word id,word truth){return id+truth*128;}
// A branch closes exactly when it requires both truth values for an atom.
// Save the pending item before recursion so its sibling sees the same agenda.
word visit(word size){
    word node,id,sign,t,a,b,r,old,atom;
    if(!size){
        for(atom=0;atom<26;atom++)model[atom]=names[atom]==2;
        return 0;
    }
    size--;node=work[size];id=node&127;sign=node>>7;t=op[id];
    a=lhs[id];b=rhs[id];
    if(t>='a' && t<='z'){
        atom=t-'a';old=names[atom];
        if(old && old!=sign+1){
            leaves++;say("Closed on ");out(t);out(10);return 1;
        }
        names[atom]=sign+1;r=visit(size);names[atom]=old;
    }else if(t=='!'){
        work[size]=child(b,1-sign);r=visit(size+1);
    }else{
        if(t=='>')a=child(a,1-sign);else a=child(a,sign);
        b=child(b,sign);
        work[size]=a;
        if((t=='&' && sign)||(t!='&' && !sign)){
            work[size+1]=b;r=visit(size+2);
        }else{
            say("Split ");out(t);out(10);
            r=visit(size+1);
            if(r){work[size]=b;r=visit(size+1);}
        }
    }
    work[size]=node;
    return r;
}
void bad(){say("Invalid postfix formula\n");halt();}
void main(){
    while(1){
        c=in();if(c==EOF)break;
        if(c<=32)continue;
        if(n>=79)bad();
        n++;op[n]=c;
        if(c>='a' && c<='z')used[c-'a']=1;
        else{
            if(!depth)bad();
            rhs[n]=stack[--depth];
            if(c!='!'){
                if(!depth || (c!='&' && c!='|' && c!='>'))bad();
                lhs[n]=stack[--depth];
            }
        }
        stack[depth++]=n;
    }
    if(depth!=1)bad();
    work[0]=stack[0];
    say("Assume the formula is false.\n");
    if(visit(1)){say("PROVED   closed branches ");num(leaves);out(10);}
    else{
        say("COUNTEREXAMPLE  ");
        for(i=0;i<26;i++)if(used[i]){out('a'+i);out('=');out('0'+model[i]);out(' ');}
        out(10);
    }
}
