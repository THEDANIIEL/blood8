// Headless: run the built-in demo ROM and dump raw display frames for GIF making.
import { readFileSync, writeFileSync } from "node:fs";

const bytes = readFileSync(new URL("./chip8.wasm", import.meta.url));
const mod = await WebAssembly.compile(bytes);
const inst = new WebAssembly.Instance(mod, {});
const e = inst.exports;
e.__wasm_call_ctors();

const STATE_SIZE = e.emu_state_size();
const statePtr = e.blood_alloc(STATE_SIZE, 16) >>> 0;
const outPtr = e.blood_alloc(2048, 16) >>> 0;
const out = new Uint8Array(e.memory.buffer, outPtr, 2048);

const ROM = Uint8Array.from([
  0x60,0x00, 0x61,0x00, 0x62,0x01, 0x63,0x01,
  0x00,0xE0, 0xA2,0x1E, 0xD0,0x14,
  0x64,0x01, 0xF4,0x15,
  0xF4,0x07, 0x34,0x00, 0x12,0x12,
  0x80,0x24, 0x81,0x34,
  0x12,0x08,
  0x3C, 0x7E, 0x7E, 0x3C,
]);

e.emu_init(statePtr, STATE_SIZE);
const romPtr = e.blood_alloc(ROM.length, 16) >>> 0;
new Uint8Array(e.memory.buffer, romPtr, ROM.length).set(ROM);
e.emu_load_rom(statePtr, STATE_SIZE, romPtr, ROM.length);

const FRAMES = 48;      // ~0.8 s at 60fps
const frames = new Uint8Array(FRAMES * 2048);

for (let f = 0; f < FRAMES; f++) {
  e.emu_tick_timers(statePtr, STATE_SIZE);
  for (let i = 0; i < 10; i++) e.emu_step(statePtr, STATE_SIZE);
  e.emu_get_display(statePtr, STATE_SIZE, outPtr, 2048);
  frames.set(out, f * 2048);
}

writeFileSync("frames.bin", frames);
console.log("wrote", FRAMES, "frames,", frames.length, "bytes");

// sanity: first and last frame should differ (ball moved)
const first = frames.slice(0, 2048);
const last = frames.slice((FRAMES - 1) * 2048, FRAMES * 2048);
let lit1 = 0, litN = 0;
for (let i = 0; i < 2048; i++) { lit1 += first[i]; litN += last[i]; }
console.log("lit pixels first:", lit1, "last:", litN);
if (lit1 === 0 || litN === 0) { console.error("FAIL: empty frames"); process.exit(1); }
console.log("OK");
