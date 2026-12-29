#!/bin/sh
# Build blood8's WebAssembly module.
# Requires: the Blood compiler (https://blood-lang.org) and wasm-ld (part of LLVM's lld).
set -eu

blood build chip8 --target wasm32-unknown-unknown --emit cdylib --release --opt z \
    -o docs/chip8.wasm

echo "raw:    $(wc -c < docs/chip8.wasm | tr -d ' ') bytes"
echo "gzip:   $(gzip -9 -n -c docs/chip8.wasm | wc -c | tr -d ' ') bytes"
