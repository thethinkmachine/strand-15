#!/bin/sh
set -eu
cd "$(dirname "$0")"
prefix=${EFI_PREFIX:-/usr}
lib="$prefix/lib"
inc="$prefix/include/efi"
export PATH="$prefix/bin:$PATH"
gcc -O2 -fwrapv -ffreestanding -fpic -fno-builtin -fno-stack-protector -fshort-wchar -mno-red-zone -maccumulate-outgoing-args \
    -DGNU_EFI_USE_MS_ABI ${EFI_FLAGS:-} -I"$inc" -I"$inc/x86_64" -c efi.c -o out/boot.o
ld -nostdlib -znocombreloc -T "$lib/elf_x86_64_efi.lds" -shared -Bsymbolic -L"$lib" \
    "$lib/crt0-efi-x86_64.o" out/boot.o -o out/boot.so -lefi -lgnuefi
test -z "$(nm -u out/boot.so)"
objcopy -j .text -j .sdata -j .data -j .rodata -j .dynamic -j .dynsym -j .rel -j .rela -j .reloc --target=efi-app-x86_64 out/boot.so out/BOOTX64.EFI
# Build a fresh image. Never reformat a working volume in place.
img=out/new-spindle.img
dd if=/dev/zero of="$img" bs=1M count=64 status=none
mformat -i "$img" -F -v STRAND15 ::
mmd -i "$img" ::/EFI ::/EFI/BOOT
mcopy -i "$img" out/BOOTX64.EFI ::/EFI/BOOT/
dd if=/dev/zero of=out/empty.tap bs=32768 count=1 status=none
mcopy -i "$img" out/empty.tap ::/SPINDLE.TAP
truncate -s 0 out/blank.s15
truncate -s $(($(wc -c < out/kernel.word)+1)) out/blank.s15
mcopy -i "$img" out/blank.s15 ::/REBUILT.S15
mv "$img" out/Spindle.img
