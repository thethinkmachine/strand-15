// UEFI application. Boot services supply the physical peripherals.
#include <efi.h>
#include <efilib.h>
#include <efipoint.h>
#include "runner.c"
#include "out/source.h"
static EFI_GRAPHICS_OUTPUT_PROTOCOL *gop;
static struct _EFI_SIMPLE_POINTER *mouse;
static EFI_FILE_HANDLE drivefile,kernelfile;
static char assembled[sizeof rom];
static unsigned formed,verified;
static UINT32 palette[]={0x231537,0xfff2d3,0xffbc22,0x5ee1be,0xea4058,0x2981da,0xffa7b7,0xead1b9,
    0x3f3580,0x8850ab,0xe97987,0xffaf62,0x54397d,0x64464b,0x769ba9,0xffffff};
static UINT32 frame[160*120], *blit;
static int scale,gx,gy,offx,offy,fg,phase,ox,oy,kind,graphics,button,mx=80,my=60,firstkey=1,choice;
static void debug(int ch){
#ifdef QEMU_LOG
    __asm__ volatile("outb %0,$0xe9"::"a"((byte)ch));
#else
    (void)ch;
#endif
}
static void show_frame(void){
    if(!gop || !blit)return;
    int width=160*scale,height=120*scale;
    for(int y=0;y<height;y++)for(int x=0;x<width;x++){
        int dx=x/scale-mx,dy=y/scale-my;
        UINT32 v=frame[(y/scale)*160+x/scale];
        if(dx>=0 && dy>=0 && dy<6 && dx<=dy/2)v=dx==0||dx==dy/2?0:0xffffff;
        blit[y*width+x]=v;
    }
    gop->Blt(gop,(EFI_GRAPHICS_OUTPUT_BLT_PIXEL*)blit,EfiBltBufferToVideo,0,0,offx,offy,width,height,0);
}
static void pixel(int x,int y,int ink){
    if(x>=0 && x<160 && y>=0 && y<120)frame[y*160+x]=palette[ink&15];
}
static word rtc[6],tc=6;
static unsigned srcpos;
static int building,skip_note,background_jobs;
static void check_build(void){
    int ok=formed==sizeof rom-1;
    for(unsigned i=0;ok && i<formed;i++)if(assembled[i]!=rom[i])ok=0;
    if(!ok){Print(L"Kernel comparison failed.\r\n");return;}
    Print(L"Rebuilt kernel matches ROM.\r\n");
    if(kernelfile){
        UINTN n=sizeof assembled;
        kernelfile->SetPosition(kernelfile,0);
        if(!EFI_ERROR(kernelfile->Write(kernelfile,&n,assembled)) && n==sizeof assembled &&
           !EFI_ERROR(kernelfile->Flush(kernelfile)))Print(L"Saved REBUILT.S15\r\n");
        else Print(L"Image save failed.\r\n");
    }
}
static void serial(word v){
    if(phase==1){ox=v&255;oy=v>>8;phase=2;return;}
    if(phase==2){
        for(int y=0;y<(v>>8);y++)for(int x=0;x<(v&255);x++)pixel(ox+x,oy+y,kind);
        phase=0;return;
    }
    if(phase==3){gx=v&255;gy=v>>8;phase=0;return;}
    if(phase==4){
        unsigned mask=((kind&255)<<16)|v;
        for(int i=0;i<24;i++)if(mask&(1u<<(23-i)))pixel(gx+i%4,gy+i/4,fg);
        gx+=5;phase=0;return;
    }
    if(v==65531 || v==65532){background_jobs=v==65531;return;}
    if(v==65528){if(!graphics)Print(L"Guest console available in the browser.\r\n");return;}
    if(building){
        if(v==65526 || v==65527){building=0;if(v==65526)check_build();}
        else if(formed<sizeof assembled)assembled[formed++]=v;
        return;
    }
    if(v==65525){formed=0;building=1;srcpos=0;return;}
    if(skip_note){skip_note=0;return;}
    if(v==65529){skip_note=1;return;}
    if(v==65530){
        EFI_TIME now={0};
        RT->GetTime(&now,NULL);
        rtc[0]=now.Year;rtc[1]=now.Month;rtc[2]=now.Day;rtc[3]=now.Hour;rtc[4]=now.Minute;rtc[5]=now.Second;tc=0;
        return;
    }
    if(v==65520){
        if(!engine)savedisk();
        if(drivefile){
            UINTN amount=sizeof disk;
            drivefile->SetPosition(drivefile,0);
            if(EFI_ERROR(drivefile->Write(drivefile,&amount,disk)) || amount!=sizeof disk || EFI_ERROR(drivefile->Flush(drivefile)))
                Print(L"\r\nTape save failed\r\n");
        }
        debug('~');return;
    }
    if(v==65521){RT->ResetSystem(EfiResetCold,EFI_SUCCESS,0,NULL);return;}
    if(v==65523){graphics=1;show_frame();debug('!');return;}
    if(v==65524 || v==12){graphics=0;ST->ConOut->ClearScreen(ST->ConOut);return;}
    if(v>=32768 && v<32784){phase=1;kind=v&15;return;}
    if(v>=33024 && v<33040){phase=3;fg=v&15;return;}
    if(v>=36864 && v<37120){phase=4;kind=v;return;}
    if(v<128){
        debug(v);
        if(graphics)return;
        CHAR16 s[4]={v,0,0,0};
        if(v==10){s[0]=13;s[1]=10;}
        if(v==8){s[1]=32;s[2]=8;}
        ST->ConOut->OutputString(ST->ConOut,s);
    }
}
static void flush(void){
    for(int i=0;i<nout;i++)serial(pending[i]);
    nout=0;
}
static word device_read(void){
    static int queued=0,motion=0;
    if(motion==1){motion=2;return mx;}
    if(motion==2){motion=0;return my;}
    unsigned idle=0;
    if(tc<6)return rtc[tc++];
    if(building && listing[srcpos])return listing[srcpos++];
    if(firstkey){firstkey=0;return choice==7?2:choice&1;}
    if(queued){queued=0;return 262;}
    for(;;){
        EFI_INPUT_KEY k;
        if(!EFI_ERROR(ST->ConIn->ReadKeyStroke(ST->ConIn,&k))){
            if(k.ScanCode==SCAN_ESC)return 27;
            if(k.ScanCode==SCAN_F10)return 65535;
            if(k.ScanCode==SCAN_UP && !graphics)return 256;
            if(graphics){
                if(k.ScanCode==SCAN_UP)my-=3;
                if(k.ScanCode==SCAN_DOWN)my+=3;
                if(k.ScanCode==SCAN_LEFT)mx-=3;
                if(k.ScanCode==SCAN_RIGHT)mx+=3;
                if(k.ScanCode==SCAN_F1){queued=1;return 32768+my*160+mx;}
                mx&=255;my&=255;mx%=160;my%=120;
                if(k.ScanCode)show_frame();
            }
            if(k.UnicodeChar)return k.UnicodeChar==13?10:k.UnicodeChar;
        }
        if(graphics && mouse){
            EFI_SIMPLE_POINTER_STATE m;
            if(!EFI_ERROR(mouse->GetState(mouse,&m))){
                mx+=m.RelativeMovementX/2;my+=m.RelativeMovementY/2;
                if(mx<0)mx=0;if(my<0)my=0;if(mx>159)mx=159;if(my>119)my=119;
                show_frame();
                if(m.LeftButton && button && (m.RelativeMovementX || m.RelativeMovementY)){
                    motion=1;return 263;
                }
                if(m.LeftButton!=button){button=m.LeftButton;return button?32768+my*160+mx:262;}
            }
        }
        if(background_jobs && ++idle>=60)return 260;
        BS->Stall(5000);
    }
}
EFI_STATUS efi_main(EFI_HANDLE h,EFI_SYSTEM_TABLE *st){
    InitializeLib(h,st);
    BS->SetWatchdogTimer(0,0,0,NULL);
    EFI_GUID gg=EFI_GRAPHICS_OUTPUT_PROTOCOL_GUID,pg=EFI_SIMPLE_POINTER_PROTOCOL_GUID;
    BS->LocateProtocol(&gg,NULL,(void **)&gop);
    BS->LocateProtocol(&pg,NULL,(void **)&mouse);
    if(mouse)mouse->Reset(mouse,FALSE);
    if(gop){
        UINTN w=gop->Mode->Info->HorizontalResolution,hgt=gop->Mode->Info->VerticalResolution;
        scale=w/160<hgt/120?w/160:hgt/120;
        offx=(w-160*scale)/2;offy=(hgt-120*scale)/2;
        blit=AllocatePool(160*120*4*scale*scale);
    }
    EFI_LOADED_IMAGE *loaded;
    if(!EFI_ERROR(BS->HandleProtocol(h,&LoadedImageProtocol,(void **)&loaded))){
        EFI_FILE_HANDLE root=LibOpenRoot(loaded->DeviceHandle);
        if(root && !EFI_ERROR(root->Open(root,&kernelfile,L"\\REBUILT.S15",EFI_FILE_MODE_READ|EFI_FILE_MODE_WRITE,0))){
            UINTN n=sizeof assembled;
            if(!EFI_ERROR(kernelfile->Read(kernelfile,&n,assembled)) && n==sizeof assembled){
                verified=1;
                for(unsigned i=0;i<sizeof assembled;i++)if(assembled[i]!=rom[i]){verified=0;break;}
            }
        }
        if(root && !EFI_ERROR(root->Open(root,&drivefile,L"\\SPINDLE.TAP",EFI_FILE_MODE_READ|EFI_FILE_MODE_WRITE,0))){
            UINTN n=sizeof disk;
            if(EFI_ERROR(drivefile->Read(drivefile,&n,disk)) || n!=sizeof disk){
                drivefile->Close(drivefile);drivefile=NULL;clear_bytes(disk,sizeof disk);
            }
        }
    }
    ST->ConOut->ClearScreen(ST->ConOut);
    Print(L"\r\n  STRAND-15    /    SPINDLE 2     x86-64 UEFI\r\n\r\n");
    Print(L"    1    UX    15-tape machine       2    Desktop   15-tape machine\r\n");
    Print(L"    3    UX    Fast CPU              4    Desktop   Fast CPU\r\n");
    Print(L"    5    UX    Native                6    Desktop   Native\r\n\r\n");
    Print(L"  Select 1-6. Desktop uses arrows and F1, or a UEFI mouse.\r\n");
    if(!drivefile)Print(L"  No writable tape. Session is temporary.\r\n");
    if(verified)Print(L"    7    Boot verified REBUILT.S15 on the 15-tape machine\r\n");
    Print(L"    8    Recovery shell (skip startup)\r\n");
    debug('@');
    while(1){
        EFI_INPUT_KEY k;UINTN i;
        BS->WaitForEvent(1,&ST->ConIn->WaitForKey,&i);
        if(!EFI_ERROR(ST->ConIn->ReadKeyStroke(ST->ConIn,&k)) && k.UnicodeChar>='1' && k.UnicodeChar<='8' && (k.UnicodeChar!='7'||verified)){
            choice=k.UnicodeChar-'1';break;
        }
    }
    engine=choice==7?1:choice==6?0:choice/2;
    if(choice==6)bootrom=assembled;
    ST->ConOut->ClearScreen(ST->ConOut);
    drive();
    if(drivefile)drivefile->Close(drivefile);
    if(kernelfile)kernelfile->Close(kernelfile);
    if(status==3){Print(L"\r\nMachine error.\r\n");BS->Stall(3000000);}
    return EFI_SUCCESS;
}
