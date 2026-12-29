#!/bin/sh
# Build blood8's WebAssembly module.
# Requires: the Blood compiler (https://blood-lang.org) and wasm-ld (part of LLVM's lld).
set -eu

blood build chip8 --target wasm32-unknown-unknown --emit cdylib --release --opt z \
    -o demo/chip8.wasm

echo "raw:    $(wc -c < demo/chip8.wasm | tr -d ' ') bytes"
echo "gzip:   $(gzip -9 -n -c demo/chip8.wasm | wc -c | tr -d ' ') bytes"
echo "imports: $(node -e '
const b = require("fs").readFileSync("demo/chip8.wasm");
WebAssembly.compile(b).then(m =>
  console.log(WebAssembly.Module.imports(m).length));
')"
