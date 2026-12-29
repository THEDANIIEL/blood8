import { readFileSync } from "node:fs";

const bytes = readFileSync(new URL("./chip8.wasm", import.meta.url));
const mod = await WebAssembly.compile(bytes);
const inst = new WebAssembly.Instance(mod, {});
const e = inst.exports;
e.__wasm_call_ctors();

// ── ABI sanity ──────────────────────────────────────────────────────────────
const imports = WebAssembly.Module.imports(mod);
if (imports.length !== 0) throw new Error("expected zero imports");
console.log("✓ zero imports");

// ── state buffer ─────────────────────────────────────────────────────────────
const size = e.emu_state_size();
if (size !== 6224) throw new Error(`state size ${size} != 6224`);
console.log("✓ state size:", size);

const statePtr = e.blood_alloc(size, 16) >>> 0;
const state = new Uint8Array(e.memory.buffer, statePtr, size);
e.emu_init(statePtr, size);
console.log("✓ init done");

// PC = 0x200 after init
const pc = state[0x1012] | (state[0x1013] << 8);
if (pc !== 0x200) throw new Error(`PC ${pc.toString(16)} != 0x200`);
console.log("✓ PC = 0x200");

// font '0' row 0 at memory[0]
if (state[0] !== 0xf0) throw new Error("font not loaded");
console.log("✓ fontset loaded");

// ── load ROM: LD V0, 0x2A ; ADD V0, V1 ; HLT-ish (jump-to-self) ─────────────
const rom = Uint8Array.from([0x60, 0x2a, 0x61, 0x05, 0x80, 0x14, 0x12, 0x06]);
// PC 0x200: V0=0x2A | 0x202: V1=5 | 0x204: V0+=V1 | 0x206: JP 0x206 (halt)
const romPtr = e.blood_alloc(rom.length, 16) >>> 0;
new Uint8Array(e.memory.buffer, romPtr, rom.length).set(rom);
e.emu_load_rom(statePtr, size, romPtr, rom.length);

// step 1: LD V0, 0x2A
e.emu_step(statePtr, size);
if (state[0x1000] !== 0x2a) throw new Error(`V0 ${state[0x1000]} != 42`);
console.log("✓ LD V0, 0x2A → V0 =", state[0x1000]);

// step 2: LD V1, 5
e.emu_step(statePtr, size);
if (state[0x1001] !== 5) throw new Error(`V1 ${state[0x1001]} != 5`);
console.log("✓ LD V1, 5 → V1 =", state[0x1001]);

// step 3: ADD V0, V1
e.emu_step(statePtr, size);
if (state[0x1000] !== 47) throw new Error(`V0 ${state[0x1000]} != 47`);
if (state[0x100f] !== 0) throw new Error("VF should be 0");
console.log("✓ ADD V0, V1 → V0 =", state[0x1000], "VF =", state[0x100f]);

// step 4: JP 0x206 (jump to self)
e.emu_step(statePtr, size);
const pc2 = state[0x1012] | (state[0x1013] << 8);
if (pc2 !== 0x206) throw new Error(`PC ${pc2.toString(16)} != 0x206`);
console.log("✓ JP → PC = 0x206");

// ── draw test: clear screen, draw font '0' sprite at (0,0) ────────────────────
// ROM: CLS (0x00E0); LD V0, 0; LD V1, 0; LD I, 0; DRW V0, V1, 5; JP self
const rom2 = Uint8Array.from([
  0x00, 0xe0,       // CLS
  0x60, 0x00,       // LD V0, 0
  0x61, 0x00,       // LD V1, 0
  0xa0, 0x00,       // LD I, 0x000 (font '0')
  0xd0, 0x15,       // DRW V0, V1, 5
  0x12, 0x0a,       // JP 0x20A (self)
]);
new Uint8Array(e.memory.buffer, romPtr, rom2.length).set(rom2);
e.emu_load_rom(statePtr, size, romPtr, rom2.length);
e.emu_init(statePtr, size);
e.emu_load_rom(statePtr, size, romPtr, rom2.length);

for (let i = 0; i < 5; i++) {
  const draw = e.emu_step(statePtr, size);
  if (i === 0 && draw !== 1) throw new Error("CLS should flag draw");
}

// display: font '0' sprite should be at rows 0-4, cols 0-7
// '0' sprite: F0 90 90 90 F0 → row 0: pixels 11110000
const d = state[0x1048];
const expectedRow0 = 0xf0; // 11110000 as bits
let bits = "";
for (let x = 0; x < 8; x++) bits += state[0x1048 + x];
if (bits !== "11110000") throw new Error(`row 0 pixels: ${bits}`);
console.log("✓ DRW font '0' row 0:", bits);

// check row 1: 90 = 10010000
bits = "";
for (let x = 0; x < 8; x++) bits += state[0x1048 + 64 + x];
if (bits !== "10010000") throw new Error(`row 1 pixels: ${bits}`);
console.log("✓ DRW font '0' row 1:", bits);

// ── display export ──────────────────────────────────────────────────────────
const outPtr = e.blood_alloc(2048, 16) >>> 0;
const out = new Uint8Array(e.memory.buffer, outPtr, 2048);
e.emu_get_display(statePtr, size, outPtr, 2048);
if (out[0] !== 1 || out[3] !== 1 || out[4] !== 0) throw new Error("display copy wrong");
console.log("✓ emu_get_display");

// ── timers ──────────────────────────────────────────────────────────────────
state[0x1035] = 60; // delay = 60
state[0x1036] = 30; // sound = 30
const t = e.emu_get_timers(statePtr, size);
if ((t & 0xff) !== 60 || ((t >> 8) & 0xff) !== 30) throw new Error(`timers ${t}`);
console.log("✓ emu_get_timers");

// ── keys ────────────────────────────────────────────────────────────────────
e.emu_set_key(statePtr, size, 5, 1);
if (state[0x1037 + 5] !== 1) throw new Error("key not set");
e.emu_set_key(statePtr, size, 5, 0);
if (state[0x1037 + 5] !== 0) throw new Error("key not cleared");
console.log("✓ emu_set_key");

console.log("\nALL SMOKE TESTS PASSED");
