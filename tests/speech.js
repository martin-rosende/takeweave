// Supply the 16 kHz mono example described in docs/method.md. No network access.
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
const { solve } = require("../src/engine");
function decode(filter) {
  const raw = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-i",
    process.argv[2],
    "-af",
    filter,
    "-ar",
    "24000",
    "-ac",
    "1",
    "-f",
    "f32le",
    "pipe:1",
  ]);
  return new Float32Array(Uint8Array.from(raw).buffer);
}
const result = solve(
  decode("anull"),
  decode(
    "asetrate=15984,aresample=24000,adelay=315,volume=0.7,aecho=0.8:0.9:44:0.18",
  ),
  24000,
);
const first = result.models[0];
console.log({
  delayMs: first.c * 1000,
  ppm: first.m * 1e6,
  matches: result.hits,
  tried: result.tried,
});
assert.ok(Math.abs(first.c - 0.315) < 0.002);
assert.ok(Math.abs(first.m - 0.001001) < 0.00015);
