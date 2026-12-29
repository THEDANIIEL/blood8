<div align="center">

# blood8

**A complete CHIP-8 emulator in [Blood](https://blood-lang.org) — one ~500-line file, a ~3 KB gzipped WebAssembly module, zero imports, zero `unsafe`.**

[![Live demo](https://img.shields.io/badge/live-demo-4ade80?style=flat-square)](https://thedaniiel.github.io/blood8/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)
[![Blood](https://img.shields.io/badge/blood-0.0.26-e5484d?style=flat-square)](https://blood-lang.org)
[![WASM size](https://img.shields.io/badge/wasm-3.2%20KB%20gzipped-9e7713?style=flat-square)](build.sh)

![blood8 demo](docs/demo.gif)

*A bouncing ball, hand-assembled in 34 bytes of CHIP-8, executed by the Blood-built module above.*

[Live demo](https://thedaniiel.github.io/blood8/) · [Emulator source](main.blood) · [Browser host](docs/index.html)

</div>

---

## What it is

A full CHIP-8 virtual machine — 4 KB RAM, 16 registers, a 16-level call stack,
a 64×32 XOR-sprite display with collision, delay/sound timers, a 16-key keypad,
and the complete 35-opcode instruction set — implemented in a single
[`main.blood`](main.blood) and compiled to WebAssembly.

| | |
|---|---|
| Gzipped WASM | **3.2 KB** — smaller than most favicons, and smaller than the GIF above |
| Host imports | **0** — instantiates with `new WebAssembly.Instance(mod, {})` |
| `unsafe` blocks | **0** |
| Garbage collector | **none** — flat state buffer, statically verified ownership |
| Emulator source | **one file**, ~500 lines including tests |

Drop any `.ch8` ROM onto the [demo page](https://thedaniiel.github.io/blood8/)
and it runs at full speed in your browser — or start the built-in 34-byte
bouncing ball immediately, no ROM needed.

## Why this is cool in Blood specifically

- **Tiny WASM.** Blood's WebAssembly output runs 25–27% smaller than Rust's
  (gzipped) on the language's own six-workload benchmark. Here, a complete
  CPU, display, timers, and fontset compress to ~3 KB.
- **Ownership without lifetimes.** The entire emulator state is one flat
  `[u8]` buffer that JavaScript allocates once and passes to every export.
  Every read and write is bounds-checked by Blood's ownership checker at
  compile time — no lifetime annotations, no `unsafe`, no reference counting.
- **Typed effects, honestly used.** Every export needs nothing (`needs {}`)
  and fails nothing (`fails {}`) — the CPU is a pure state machine over a
  buffer, exactly the kind of program Blood's effect system describes
  precisely. JavaScript calls it with zero setup and handles no errors.
- **No runtime surprises.** No GC, no hidden refcounts, no host imports, no
  allocator beyond the module's own `blood_alloc`. The ABI is 8 small
  functions over one buffer.

## Quick start

**Option A — just play (no toolchain needed).** The compiled module is
checked in, so the demo runs straight from the repo:

```sh
git clone https://github.com/THEDANIIEL/blood8 && cd blood8/docs
python3 -m http.server 8000     # or any static file server
# → http://localhost:8000
```

Or use the hosted copy: **[thedaniiel.github.io/blood8](https://thedaniiel.github.io/blood8/)**

**Option B — build it yourself.** Requires the
[Blood compiler](https://blood-lang.org) (0.0.26+) and `wasm-ld`
(macOS: `brew install lld` · Ubuntu: `apt install lld` · Arch: `pacman -S lld`):

```sh
./build.sh        # builds docs/chip8.wasm and prints raw + gzipped sizes
blood test        # runs the 4 emulator unit tests
node docs/smoke.mjs   # end-to-end ABI + opcode tests against the built module
```

## How it works

**The ABI.** JavaScript allocates a single 6,224-byte state buffer with the
module's `blood_alloc` export and passes it (as `(ptr, len)`) to every call:

| Export | Purpose |
|---|---|
| `emu_state_size()` | state buffer size |
| `emu_init(state)` | clear RAM, load fontset, set PC = 0x200 |
| `emu_load_rom(state, rom)` | copy ROM to `RAM[0x200..]` |
| `emu_step(state) → u8` | execute one opcode; returns a "display dirty" flag |
| `emu_tick_timers(state)` | decrement delay/sound timers (call at 60 Hz) |
| `emu_get_display(state, out)` | copy the 64×32 pixel grid out |
| `emu_get_timers(state) → u32` | delay and sound timers, packed |
| `emu_set_key(state, key, pressed)` | keypad input |

**The Blood side** is a single namespace of small functions over that buffer.
There are no structs full of pointers and no allocation after boot:
`r8`/`r16`/`r64` read little-endian scalars from a `[u8]` view, and every
opcode is one arm of a `match` that borrows the state mutably for exactly as
long as it writes to it. The ownership checker proves each borrow ends before
the next — with no lifetime syntax anywhere:

```blood
/// Execute one opcode. Returns 1 if the display changed (needs redraw).
@export("emu_step")
pub fn step(mut state: [u8]) -> u8 {
    let pc = r16(state, off_pc())
    let op = r16(state, off_mem() + pc)
    // ... decode and dispatch 35 opcodes
}
```

**The JavaScript side** ([`docs/index.html`](docs/index.html)) runs a 60 Hz
loop: tick timers, step the CPU `n` times (the speed slider), read the
display, paint a 64×32 `ImageData`, and let CSS scale it up with
`image-rendering: pixelated`. A square-wave oscillator beeps while the sound
timer is nonzero. That is the entire host.

## Keyboard

CHIP-8's 16-key hex keypad maps to a 4×4 block on your keyboard:

```
┌───┬───┬───┬───┐    ┌───┬───┬───┬───┐
│ 1 │ 2 │ 3 │ C │    │ 1 │ 2 │ 3 │ 4 │
│ 4 │ 5 │ 6 │ D │    │ Q │ W │ E │ R │
│ 7 │ 8 │ 9 │ E │ →  │ A │ S │ D │ F │
│ A │ 0 │ B │ F │    │ Z │ X │ C │ V │
└───┴───┴───┴───┘    └───┴───┴───┴───┘
     chip8               your keyboard
```

## Project layout

```
main.blood          the entire emulator (~500 lines: opcodes, sprites, fonts, tests)
package.blood       package manifest + FFI export symbols
build.sh            build + size report
docs/index.html     browser host: canvas, keyboard, drag-drop ROMs, sound
docs/chip8.wasm     the compiled module (checked in, so the demo runs with no build)
docs/smoke.mjs      end-to-end ABI + opcode smoke tests (node docs/smoke.mjs)
docs/demo.gif       recorded from the real emulator, frame by frame
```

## Notes

- Blood is pre-alpha and changes quickly; this project pins `blood 0.0.26`.
- The sound in classic CHIP-8 is a single square-wave beep — that is
  faithfully reproduced, not a limitation of the demo.

## License

[MIT](LICENSE) — the emulator, the demo ROM, and the compiled wasm module.
