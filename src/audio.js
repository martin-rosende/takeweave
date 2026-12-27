// Deterministic field of irregular clicks, scrapes and filtered air. No samples.
function fixture(
  sr = 24000,
  duration = 48,
  offset = 0.42,
  drift = 0.0015,
  at = 24,
  loss = 0.8,
  seed = 91,
) {
  const rand = () =>
    ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) * 2 -
    1;
  const a = new Float32Array(sr * duration);
  let air = 0,
    env = 0,
    next = 0,
    tone = 0;
  for (let i = 0; i < a.length; i++) {
    if (i >= next) {
      env = 0.32 + 0.3 * rand();
      next = i + sr * (0.23 + 0.18 * rand());
      tone = 130 + 90 * rand();
    }
    air = air * 0.92 + rand() * 0.08;
    a[i] = Math.tanh(
      air * (0.2 + env * 5) +
        env * 0.44 * Math.sin((2 * Math.PI * i * tone) / sr),
    );
    env *= Math.exp(-1 / (sr * 0.079));
  }
  const b = new Float32Array(
    Math.round((duration * (1 + drift) + offset - loss) * sr),
  );
  for (let j = 0; j < b.length; j++) {
    let t = (j / sr - offset) / (1 + drift);
    if (t >= at) t += loss / (1 + drift);
    const pos = t * sr,
      k = Math.floor(pos),
      f = pos - k;
    b[j] =
      0.74 * ((a[k] || 0) * (1 - f) + (a[k + 1] || 0) * f) +
      0.011 * rand() +
      0.065 * (a[k - 13] || 0);
  }
  return { a, b, sr };
}
function wav(a, sr) {
  const buffer = new ArrayBuffer(44 + a.length * 2),
    v = new DataView(buffer);
  const str = (i, s) =>
    [...s].forEach((c, j) => v.setUint8(i + j, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, buffer.byteLength - 8, true);
  str(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, a.length * 2, true);
  for (let i = 0; i < a.length; i++)
    v.setInt16(
      44 + 2 * i,
      Math.round(Math.max(-1, Math.min(1, a[i])) * 32767),
      true,
    );
  return buffer;
}
if (typeof module !== "undefined") module.exports = { fixture, wav };
