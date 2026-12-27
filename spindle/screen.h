// A reader for docs/screen.md, with as much of it as Spindle uses: it leaves out lines, numbers,
// the small letters, blocks of pixels, the view and shapes that are turned.
// What includes it says what to do with a letter, a show and a command from 1000 on.
static void screen_text(word letter);
static void screen_show(void);
static void screen_own(word command,const word *n,int count);
#define WIDE 160
#define HIGH 120
#define NAMES 1024
#define PARTS 32768
typedef struct {byte command;word ink,a,b,c,d;} Part;
static uint32_t screen_frame[WIDE*HIGH],screen_colours[NAMES];
static int screen_w,screen_h;
static word screen_pace;
static Part screen_parts[PARTS];
static int screen_used,screen_first_part[NAMES],screen_part_count[NAMES],screen_making=-1;
static word screen_pen_ink,screen_shape_ink,screen_numbers[2048];
static int screen_command=-1,screen_got,screen_wanted;

static void screen_box(int x,int y,int w,int h,word ink){
    for(int j=y<0?0:y;j<y+h && j<screen_h;j++)
        for(int i=x<0?0:x;i<x+w && i<screen_w;i++)screen_frame[j*WIDE+i]=ink<NAMES?screen_colours[ink]:0;
}
static void screen_put(const Part *p,int x,int y,word ink,int deep){
    if(p->ink)ink=p->ink;
    if(p->command==5)screen_box(x+p->a,y+p->b,1,1,ink);
    if(p->command==6)screen_box(x+p->a,y+p->b,p->c,p->d,ink);
    if(p->command==12 && p->a<NAMES && deep<6)
        for(int i=0;i<screen_part_count[p->a];i++)screen_put(screen_parts+screen_first_part[p->a]+i,x+p->b,y+p->c,ink,deep+1);
}
// The parts of shapes that were made again are thrown away when there is no more room
static void screen_tidy(void){
    static byte keep[PARTS];
    static int moved[PARTS];
    clear_bytes(keep,sizeof keep);
    for(int s=0;s<NAMES;s++)for(int i=0;i<screen_part_count[s];i++)keep[screen_first_part[s]+i]=1;
    int n=0;
    for(int i=0;i<screen_used;i++){moved[i]=n;if(keep[i]){Part p=screen_parts[i];screen_parts[n++]=p;}}
    for(int s=0;s<NAMES;s++)if(screen_part_count[s])screen_first_part[s]=moved[screen_first_part[s]];
    if(screen_making>=0 && !screen_part_count[screen_making])screen_first_part[screen_making]=n;
    screen_used=n;
}
static void screen_draw(word a,word b,word c,word d){
    Part p={screen_command,screen_making<0?screen_pen_ink:screen_shape_ink,a,b,c,d};
    if(screen_making<0){screen_put(&p,0,0,screen_pen_ink,0);return;}
    if(screen_used==PARTS)screen_tidy();
    if(screen_used<PARTS){screen_parts[screen_used++]=p;screen_part_count[screen_making]++;}
}
static void screen_obey(void){
    word *n=screen_numbers;
    switch(screen_command){
    case 0:screen_show();break;
    case 1:
        if(!n[0] || !n[1])break;
        screen_w=n[0]<WIDE?n[0]:WIDE;screen_h=n[1]<HIGH?n[1]:HIGH;
        // fallthrough
    case 4:clear_bytes(screen_frame,sizeof screen_frame);break;
    case 2:if(screen_making<0)screen_pen_ink=n[0];else screen_shape_ink=n[0];break;
    case 3:if(n[0] && n[0]<NAMES)screen_colours[n[0]]=((uint32_t)n[1]<<16)|(n[2]<<8)|n[3];break;
    case 5:case 6:case 12:screen_draw(n[0],n[1],n[2],n[3]);break;
    case 10:
        if(n[0]>=NAMES)break;
        screen_making=n[0];screen_part_count[screen_making]=0;screen_first_part[screen_making]=screen_used;screen_shape_ink=0;break;
    case 11:screen_making=-1;break;
    case 15:for(int i=0;i<screen_got;i++)screen_text(n[i]);break;
    case 16:if(screen_got)screen_pace=n[0];break;
    default:if(screen_command>=1000)screen_own(screen_command,n,screen_got);
    }
}
// One number from the output tape
static void screen_number(word v){
    static const byte fixed[]={0,2,1,4,0,2,4,4,3,3,3,0,4,2};
    if(screen_command<0){screen_command=v;screen_got=0;screen_wanted=v<14?fixed[v]:-1;}
    else if(screen_wanted<0)screen_wanted=v;
    else{if(screen_got<2048)screen_numbers[screen_got++]=v;screen_wanted--;}
    if(!screen_wanted){screen_obey();screen_command=-1;}
}
