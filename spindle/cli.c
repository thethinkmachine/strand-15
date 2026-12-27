#define link spindle_link
#include "runner.c"
#undef link
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include <unistd.h>
#include <errno.h>
#include <string.h>
#include "screen.h"
static word timewords[6];
static int ti=6;
static int modearg,first=1,trace,building;
static const char *patharg,*shotarg;
// What is typed here comes as the keys of docs/screen.md, except the listing for a rebuild
static word device_read(void){
    if(ti<6)return timewords[ti++];
    if(first){first=0;return 256+modearg;}
    int c=getchar();
    if(c<0)return 65535;
    if(building)return c;
    return c==' '?16:c=='\n'?32:c;
}
// Replace the tape only after the full new image is on disk.
static void commit_image(void){
    char *temp=malloc(strlen(patharg)+sizeof ".XXXXXX");
    if(!temp)exit(4);
    sprintf(temp,"%s.XXXXXX",patharg);
    int fd=mkstemp(temp);
    if(fd<0){perror(temp);exit(4);}
    int ok=write(fd,disk,sizeof disk)==sizeof disk && fsync(fd)==0;
    if(close(fd)!=0 || !ok || rename(temp,patharg)!=0){
        fprintf(stderr,"Cannot save tape %s\n",patharg);
        unlink(temp);
        exit(4);
    }
    free(temp);
}
static void screen_text(word n){if(!trace && n<128)putchar(n);}
// SHOT=file keeps the picture that was shown last
static void screen_show(void){
    if(!shotarg)return;
    FILE *f=fopen(shotarg,"wb");
    if(!f){perror(shotarg);exit(4);}
    fprintf(f,"P6 %d %d 255\n",screen_w,screen_h);
    for(int y=0;y<screen_h;y++)for(int x=0;x<screen_w;x++)
        for(int k=16;k>=0;k-=8)fputc(screen_frame[y*WIDE+x]>>k&255,f);
    fclose(f);
}
static void screen_own(word command,const word *n,int count){
    if(command==1000 && patharg){
        if(!engine)savedisk();
        commit_image();
    }
    if(command==1003 || command==1005)building=command==1003;
    if(command==1004 && !trace)for(int i=0;i<count;i++)putchar(n[i]);
    if(command==1008){
        time_t now=time(NULL);
        struct tm *local=localtime(&now);
        timewords[0]=local->tm_year+1900;timewords[1]=local->tm_mon+1;
        timewords[2]=local->tm_mday;
        timewords[3]=local->tm_hour;timewords[4]=local->tm_min;timewords[5]=local->tm_sec;ti=0;
    }
}
static void flush(void){
    for(int i=0;i<nout;i++){
        if(trace)printf("%u ",pending[i]);
        screen_number(pending[i]);
    }
    nout=0;fflush(stdout);
}
int main(int argc,char **argv){
    engine=argc>1?atoi(argv[1]):1;modearg=argc>2?atoi(argv[2]):0;trace=getenv("TRACE")!=NULL;shotarg=getenv("SHOT");
    if(argc>3){
        patharg=argv[3];FILE *f=fopen(patharg,"rb");
        if(f){
            if(fread(disk,1,sizeof disk,f)!=sizeof disk || fgetc(f)!=EOF || ferror(f)){
                fprintf(stderr,"Expected a %zu-byte tape\n",sizeof disk);
                return 4;
            }
            fclose(f);
        }else if(errno!=ENOENT){perror(patharg);return 4;}
    }
    drive();fprintf(stderr,"%llu moves, %llu instructions, status %d\n",(unsigned long long)steps,(unsigned long long)instructions,status);
    return status==3;
}
