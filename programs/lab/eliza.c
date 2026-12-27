// A keyword and reflection conversation. One line per turn.
#width 16
word line[256], n, c, turn, at, i;
word feel[]="i feel ", want[]="i want ", am[]="i am ", family[]="mother", dad[]="father";
word why[]="why ", you[]="you", bye[]="bye", my[]="my", me[]="me", your[]="your", first[]="i", dreams[]="dream";
word match(word p,word s){
    while(*s){if(p>=n || line[p++]!=*s)return 0;s++;}
    return p;
}
word find(word s){
    for(i=0;i<n;i++){
        if(i && line[i-1]!=' ')continue;
        at=match(i,s);if(at)return 1;
    }
    return 0;
}
word reflect(word s){
    word p=match(at,s);
    if(!p || (p<n && line[p]!=' '))return 0;
    at=p;return 1;
}
void echo(){
    while(at<n){
        if(reflect(my))say("your");
        else if(reflect(your))say("my");
        else if(reflect(me)||reflect(first))say("you");
        else if(reflect(you))say("me");
        else while(at<n && line[at]!=' ')out(line[at++]);
        if(at<n)out(line[at++]);
    }
    say("?\n");
}
void main(){
    say("ELIZA> What is on your mind?\n");
    while(1){
        n=0;say("> ");
        while(1){
            c=in();if(c==EOF || c==32)break;              // Enter, and Space is 16: docs/screen.md
            if(c==16)c=' ';
            if(c==127 && n){n--;out(8);continue;}
            if(c>='A' && c<='Z')c+=32;
            if(n<255 && c>=32 && c<127){out(c);if(c!='.' && c!='?' && c!='!')line[n++]=c;}
        }
        if(!n && c==EOF)return;
        out(10);
        if(!n)continue;
        say("ELIZA> ");
        if(find(bye)){say("Goodbye.\n");return;}
        if(find(feel)){say("When do you feel ");echo();}
        else if(find(want)){say("What would change if you had ");echo();}
        else if(find(am)){say("How long have you been ");echo();}
        else if(find(family)||find(dad))say("What do you remember about your family?\n");
        else if(find(dreams))say("What part of that dream stayed with you?\n");
        else if(find(why))say("What answer would help you most?\n");
        else if(find(you))say("What makes you think that about me?\n");
        else if(turn&1)say("Can you give me an example?\n");
        else say("Tell me a little more.\n");
        turn++;
    }
}
