# blood8

![blood8 demo](docs/demo.gif)

**A complete CHIP-8 emulator in [Blood](https://blood-lang.org), compiled to a ~3 KB gzipped WebAssembly module with zero imports, zero `unsafe`, and no garbage collector.**

[Live demo](https://thedaniiel.github.io/blood8/) · [Source](main.blood) · MIT License

| | |
|---|---|
| Gzipped WASM | **3.2 KB** |
| Host imports | **0** — instantiates with `{}` |
| `unsafe` blocks | **0** |
| Garbage collector | **none** |
| Emulator source | one file, [`main.blood`](main.blood) |

## What is this

A full CHIP-8 virtual machine — 4 KB RAM, 16 registers, a 16-level call stack, a
64×32 XOR-sprite display, delay/sound timers, and a 16-key keypad — implemented in
[Blood](https://blood-lang.org), the new systems language from the team behind
OpenCode. It compiles to a WebAssembly module smaller than most favicons, and the
[`demo/`](demo/) folder wraps it in a single HTML page that boots the emulator,
runs a built-in hand-assembled bouncing-ball ROM, and lets you drag in any
`.ch8` ROM to play classic CHIP-8 games in your browser.

## Why this is cool in Blood specifically

- **Tiny WASM.** Blood's WebAssembly output runs 25–27% smaller than Rust's
  (gzipped) on comparable workloads. Here, an entire emulator — CPU, display,
  timers, fonts — compresses to ~3.2 KB.
- **Ownership without lifetimes.** The entire emulator state is one flat
  `[u8]` buffer that JavaScript allocates once and passes to every export.
  Blood's ownership checker verifies every read and write at compile time — no
  lifetime annotations, no bounds-check escapes, no `unsafe`.
- **Typed effects, honestly used.** Every export needs nothing (`needs {}`) and
  fails nothing (`fails {}`) — the CPU is a pure state machine over a buffer,
  which is exactly the kind of program Blood's effect system describes
  precisely. JavaScript calls it with zero setup.
- **No runtime surprises.** No GC, no hidden refcounts, no host imports. The
  module instantiates with `new WebAssembly.Instance(mod, {})` and runs.

## Quick start

Requires the [Blood compiler](https://blood-lang.org) (0.0.26+) and `wasm-ld`
(on macOS: `brew install lld`; on Linux: your distro's `lld` package).

```sh
git clone https://github.com/THEDANIIEL/blood8 && cd blood8

# run the tests
blood test

# build the wasm module
./build.sh

# serve the demo and open it
cd demo && python3 -m http.server 8000
# → http://localhost:8000
```

Drop any `.ch8` ROM onto the page to play it. The built-in demo ROM is a
34-byte bouncing ball, hand-assembled in [`demo/index.html`](demo/index.html).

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
| `emu_get_display(state, out)` | copy 64×32 pixels out |
| `emu_get_timers(state) → u32` | delay and sound timers |
| `emu_set_key(state, key, pressed)` | keypad input |

**The Blood side** is a single namespace of small functions over that buffer.
There are no structs-with-pointers, no reference counting, and no allocation
after boot: `r8`/`r16`/`r64` read little-endian scalars from a `[u8]` view, and
every opcode is one arm of a `match` that borrows the state mutably for exactly
as long as it writes to it. The ownership checker proves each borrow ends
before the next — with no lifetime syntax anywhere.

```blood
/// Execute one opcode. Returns 1 if the display changed (needs redraw).
@export("emu_step")
pub fn step(mut state: [u8]) -> u8 {
    let pc = r16(state, off_pc())
    let op = r16(state, off_mem() + pc)
    // ... decode and dispatch
}
```

**The JavaScript side** runs a 60 Hz loop: tick timers, step the CPU `n` times
(speed control), read the display, paint a 64×32 `ImageData`, let CSS scale it
up with `image-rendering: pixelated`. A square-wave oscillator beeps while the
sound timer is nonzero. That's the whole host.

## Keyboard

CHIP-8's 16-key hex keypad maps to a 4×4 block:

```
┌───┬───┬───┬───┐    ┌───┬───┬───┬───┐
│ 1 │ 2 │ 3 │ C │    │ 1 │ 2 │ 3 │ 4 │
│ 4 │ 5 │ 6 │ D │    │ Q │ W │ E │ R │
│ 7 │ 8 │ 9 │ E │ →  │ A │ S │ D │ F │
│ A │ 0 │ B │ F │    │ Z │ X │ C │ V │
└───┴───┴───┴───┘    └───┴───┴───┴───┘
     chip8              your keyboard
```

## Project layout

```
main.blood          the entire emulator (~500 lines: opcodes, sprites, fonts, tests)
package.blood       package manifest + FFI export symbols
build.sh            build + size check
demo/index.html     browser host: canvas, keyboard, drag-drop ROMs, sound
demo/chip8.wasm     the compiled module (checked in, ready to serve)
demo/smoke.mjs      end-to-end ABI + opcode smoke tests (node demo/smoke.mjs)
docs/demo.gif       recorded from the real emulator
```

## License

[MIT](LICENSE) — the emulator, the demo ROM, and the built wasm module.
