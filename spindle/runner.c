// Shared simulator for Wasm, UEFI and terminal builds. Zero is a blank.
#include <stdint.h>
typedef uint16_t word;
typedef uint8_t byte;
#ifdef __wasm__
// The browser loads the selected ROM directly into the first tape.
static const char rom[]="";
#else
#include "out/rom.h"
#endif
#include "out/config.h"
#define CELLS 1048576
#define BITS 262144
#define BUFSIZE 8192
static byte tracks[15][CELLS],ramtrack[8388608];
static byte *tape[15];
static int wordbits=16;
static int head[15],state,status,lastout;
static uint64_t steps,instructions;
static word pending[BUFSIZE];
static int nout;
static byte disk[BITS/8];
static void clear_bytes(void *p,unsigned n){byte *b=p;while(n--)*b++=0;}
#ifndef __wasm__
static void flush(void);
#endif
static void out(word v){
#ifndef __wasm__
if(nout>=BUFSIZE-1)flush();
#endif
if(nout<BUFSIZE)pending[nout++]=v;else status=3;}
static void sample(){
    unsigned value=0;
    while(lastout+wordbits+1<=head[9]){
        for(int j=0;j<wordbits;j++)value=value*2+(tape[9][lastout++]=='1');
        lastout++;
        out(value);
    }
    // Reclaim consumed peripheral streams only between runs, never the current cell.
    if(lastout>CELLS/2){
        int left=head[9]-lastout;
        for(int i=0;i<=left;i++)tape[9][i]=tape[9][lastout+i];
        clear_bytes(tape[9]+left+1,lastout);
        head[9]=left;lastout=0;
    }
}
static void simulate(unsigned turns){
#define CELL(t) tape[t][head[t]]
#define L(t) if(--head[t]<0)goto stuck
#define R(t) if(++head[t]>=(t==4?8388608:CELLS))goto stuck
#define STEP(s) if(!turns--){state=s;return;}steps++
#define suspend_input() do{steps--;state=READ_STATE;status=1;return;}while(0)
    switch(state){
#include "out/resume.h"
    }
#include "out/states.h"
stuck:status=3;
}
static void mountbits(){
    for(int i=BITS-1;i>=0;i--)if(disk[i>>3]&(1<<(i&7))){
        for(int j=0;j<=i;j++){
            tape[14][2+2*j]='0'+((disk[j>>3]>>(j&7))&1);
            tape[14][3+2*j]=',';
        }
        break;
    }
}
static void savedisk(){
    clear_bytes(disk,sizeof disk);
    for(int i=0;i<BITS;i++)if(tape[14][2*i+2]=='1')disk[i>>3]|=1<<(i&7);
}
static int started;
static const char *bootrom=rom;
static void tmfeed(word n){
    int i=0,j=head[8];
    if(status!=1)return;
    if(!started){mountbits();started=1;}
    if(j>CELLS/2){clear_bytes(tape[8],CELLS);head[8]=j=0;}
    while((n>>i)>1)i++;
    do{tape[8][j++]='0'+((n>>i)&1);}while(i--);
    tape[8][j]=';';status=0;
}
static void tminit(){
    clear_bytes(tracks,sizeof tracks);clear_bytes(ramtrack,sizeof ramtrack);
    for(int t=0;t<15;t++)tape[t]=t==4?ramtrack:tracks[t];
    clear_bytes(head,sizeof head);
    state=status=lastout=started=nout=0;steps=instructions=0;
    for(unsigned i=0;bootrom[i];i++)tape[0][i]=bootrom[i];
}
#ifdef __wasm__
#define API(name) __attribute__((export_name(#name)))
API(init) void init(int nested){wordbits=nested?20:16;tminit();}
API(step) int step(unsigned n){if(!status)simulate(n);sample();return status;}
API(feed) void feed(word n){tmfeed(n);}
API(ticks) double ticks(void){return (double)steps;}
API(ops) double ops(void){return (double)instructions;}
API(take) int take(void){int k=nout;nout=0;return k;}
API(buffer) word *buffer(void){return pending;}
API(save) byte *save(void){savedisk();return disk;}
API(media) byte *media(void){return disk;}
API(position) int position(int i){return head[i];}
API(track) byte *track(int i){return tape[i];}
API(control) int control(void){return state;}
#else
#include "fast.h"
static int engine;
static word device_read(void);
static void flush(void);
static word in(void){flush();return device_read();}
static void say(const char *s){while(*s)out(*s++);}
static void tape_put(word n){
    if(bitpos>=BITS){status=3;return;}
    byte mask=1<<(bitpos&7);
    if(n&1)disk[bitpos>>3]|=mask;else disk[bitpos>>3]&=~mask;
}
static word tape_get(void){return bitpos<BITS?(disk[bitpos>>3]>>(bitpos&7))&1:0;}
static void tape_right(void){bitpos++;}
static word tape_left(void){if(!bitpos)return 1;bitpos--;return 0;}
#define EOF 65535
#define CODE 0
static word mem[65536];
#include "out/native.h"
#undef EOF
static void drive(void){
    if(engine==2){boot_native();flush();return;}
    if(engine==1){fastboot();flush();return;}
    tminit();
    while(status<2){
        simulate(200000);sample();flush();
        if(status==1){
            word v=device_read();
            if(v==65535)break;
            tmfeed(v);
        }
    }
}
#endif
