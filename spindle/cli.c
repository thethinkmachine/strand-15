#define link spindle_link
#include "runner.c"
#undef link
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include <unistd.h>
#include <errno.h>
#include <string.h>
static word timewords[6];
static int ti=6;
static int modearg,first=1,trace;
static const char *patharg;
static word device_read(void){
    if(ti<6)return timewords[ti++];
    if(first){first=0;return modearg;}
    int c=getchar();return c<0?65535:c;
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
static void flush(void){
    for(int i=0;i<nout;i++){
        word n=pending[i];
        if(n==65530){
            time_t now=time(NULL);
            struct tm *local=localtime(&now);
            timewords[0]=local->tm_year+1900;timewords[1]=local->tm_mon+1;
            timewords[2]=local->tm_mday;
            timewords[3]=local->tm_hour;timewords[4]=local->tm_min;timewords[5]=local->tm_sec;ti=0;
        }
        if(trace)printf("%u ",n);
        else if(n<128)putchar(n);
        if(n==65520 && patharg){
            if(!engine)savedisk();
            commit_image();
        }
    }
    nout=0;fflush(stdout);
}
int main(int argc,char **argv){
    engine=argc>1?atoi(argv[1]):1;modearg=argc>2?atoi(argv[2]):0;trace=getenv("TRACE")!=NULL;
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
