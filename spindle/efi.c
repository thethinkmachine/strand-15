// UEFI application. Boot services supply the physical peripherals.
#include <efi.h>
#include <efilib.h>
#include <efipoint.h>
#include "runner.c"
#include "screen.h"
#include "out/source.h"
static EFI_GRAPHICS_OUTPUT_PROTOCOL *gop;
static struct _EFI_SIMPLE_POINTER *mouse;
static EFI_FILE_HANDLE drivefile,kernelfile;
static char assembled[sizeof rom];
static unsigned formed,verified;
static UINT32 *blit;
static int scale,offx,offy,graphics,button,mouse_x=80,mouse_y=60,mouse_seen,firstkey=1,choice;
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
        int dx=x/scale-mouse_x,dy=y/scale-mouse_y;
        UINT32 v=screen_frame[(y/scale)*160+x/scale];
        if(mouse_seen && dx>=0 && dy>=0 && dy<6 && dx<=dy/2)v=dx==0||dx==dy/2?0:0xffffff;
        blit[y*width+x]=v;
    }
    gop->Blt(gop,(EFI_GRAPHICS_OUTPUT_BLT_PIXEL*)blit,EfiBltBufferToVideo,0,0,offx,offy,width,height,0);
}
static word rtc[6],tc=6;
static unsigned srcpos;
static int building;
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
// The desktop is as high as the screen, and the shell has only a line above its text
static void screen_text(word v){
    debug(v);
    if(v==12){
        graphics=screen_h==HIGH;
        if(!graphics)ST->ConOut->ClearScreen(ST->ConOut);
        return;
    }
    if(graphics)return;
    CHAR16 s[4]={v,0,0,0};
    if(v==10){s[0]=13;s[1]=10;}
    if(v==8){s[1]=32;s[2]=8;}
    ST->ConOut->OutputString(ST->ConOut,s);
}
static void screen_show(void){if(graphics){show_frame();debug('!');}}
static void screen_own(word command,const word *n,int count){
    if(command==1000){
        if(!engine)savedisk();
        if(drivefile){
            UINTN amount=sizeof disk;
            drivefile->SetPosition(drivefile,0);
            if(EFI_ERROR(drivefile->Write(drivefile,&amount,disk)) || amount!=sizeof disk || EFI_ERROR(drivefile->Flush(drivefile)))
                Print(L"\r\nTape save failed\r\n");
        }
        debug('~');
    }
    if(command==1001)RT->ResetSystem(EfiResetCold,EFI_SUCCESS,0,NULL);
    if(command==1003){formed=0;building=1;srcpos=0;}
    if(command==1004)for(int i=0;i<count && formed<sizeof assembled;i++)assembled[formed++]=n[i];
    if(command==1005){building=0;if(count && n[0])check_build();}
    if(command==1006 && !graphics)Print(L"Guest console available in the browser.\r\n");
    if(command==1008){
        EFI_TIME now={0};
        RT->GetTime(&now,NULL);
        rtc[0]=now.Year;rtc[1]=now.Month;rtc[2]=now.Day;rtc[3]=now.Hour;rtc[4]=now.Minute;rtc[5]=now.Second;tc=0;
    }
}
static void flush(void){
    for(int i=0;i<nout;i++)screen_number(pending[i]);
    nout=0;
}
static word device_read(void){
    static word mouse_words[3];
    static int mw=3;
    unsigned idle=0;
    if(mw<3)return mouse_words[mw++];
    if(tc<6)return rtc[tc++];
    if(building && listing[srcpos])return listing[srcpos++];
    if(firstkey){firstkey=0;return 256+(choice==7?2:choice&1);}
    for(;;){
        EFI_INPUT_KEY k;
        if(!EFI_ERROR(ST->ConIn->ReadKeyStroke(ST->ConIn,&k))){
            static const byte arrows[][2]={{SCAN_LEFT,1},{SCAN_RIGHT,2},{SCAN_UP,4},{SCAN_DOWN,8}};
            if(k.ScanCode==SCAN_ESC)return 128;
            if(k.ScanCode==SCAN_F10)return 65535;
            for(int i=0;i<4;i++)if(k.ScanCode==arrows[i][0]){mouse_seen=0;return arrows[i][1];}
            switch(k.UnicodeChar){
            case 0:break;
            case 13:case 10:return 32;
            case ' ':return 16;
            case 8:return 127;
            case 9:return 129;
            case 3:return 128;
            default:if(k.UnicodeChar>32)return k.UnicodeChar;
            }
        }
        if(graphics && mouse){
            EFI_SIMPLE_POINTER_STATE m;
            if(!EFI_ERROR(mouse->GetState(mouse,&m))){
                int moved=m.RelativeMovementX || m.RelativeMovementY;
                mouse_x+=m.RelativeMovementX/2;mouse_y+=m.RelativeMovementY/2;
                mouse_x=mouse_x<0?0:mouse_x>159?159:mouse_x;mouse_y=mouse_y<0?0:mouse_y>119?119:mouse_y;
                mouse_seen=1;show_frame();
                if(m.LeftButton!=button || (button && moved)){
                    button=m.LeftButton;
                    mouse_words[0]=mouse_x;mouse_words[1]=mouse_y;mouse_words[2]=button;mw=0;
                    return 130;
                }
            }
        }
        // The firmware does not say when a key is let go. It repeats one that is held
        // after half a second at most, so before that nobody knows that nothing is pressed.
        if(screen_pace && ++idle*5>=(screen_pace<500?500:screen_pace))return 0;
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
    Print(L"\r\n  STRAND-15    /    SPINDLE 3     x86-64 UEFI\r\n\r\n");
    Print(L"    1    UX    15-tape machine       2    Desktop   15-tape machine\r\n");
    Print(L"    3    UX    Fast CPU              4    Desktop   Fast CPU\r\n");
    Print(L"    5    UX    Native                6    Desktop   Native\r\n\r\n");
    Print(L"  Select 1-6. Desktop uses arrows and Space, or a UEFI mouse.\r\n");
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
