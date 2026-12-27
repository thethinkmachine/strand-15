# From the repo root run make -C spindle all, then make -C spindle check
CC ?= gcc
CLANG ?= clang
PYTHON ?= python3
NODE ?= node
CFLAGS ?= -O2 -fwrapv
export PYTHONPATH := ..:$(PYTHONPATH)

.PHONY: all check cli web uefi boot-test full-test generate

all: cli web
generate:
	$(PYTHON) build.py

cli: generate
	$(CC) $(CFLAGS) cli.c -o out/spindle

web: generate
	$(CLANG) --target=wasm32 -O2 -nostdlib -ffreestanding -fno-builtin -Wl,--no-entry -Wl,--export-memory runner.c -o out/tm.wasm
	$(PYTHON) pack.py

uefi: generate
	sh uefi.sh

boot-test: uefi
	$(PYTHON) boot_test.py

check:
	$(NODE) check.cjs
	$(NODE) check_desktop.cjs
	cd .. && $(PYTHON) -m pytest -q tests/test_spindle.py

full-test:
	$(NODE) check.cjs --full
	$(PYTHON) verify.py
