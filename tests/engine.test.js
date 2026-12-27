const test = require("node:test"),
  assert = require("node:assert/strict");
const { fixture, wav } = require("../src/audio"),
  { solve, correct } = require("../src/engine");
const near = (x, y, tol) =>
  assert.ok(Math.abs(x - y) < tol, x + " expected near " + y);
for (const [offset, m, loss] of [
  [0.42, 0.0015, 0.8],
  [-0.65, -0.00075, 0.3],
  [0.03, 0, 0],
  [1.5, 0.00025, 0],
  [-1.2, 0.001, 0],
  [0.6, -0.0012, 1.3],
]) {
  test("clock " + [offset, m, loss], () => {
    const { a, b, sr } = fixture(16000, 32, offset, m, 16, loss);
    const r = solve(a, b, sr),
      first = r.models[0];
    assert.equal(r.models.length, loss ? 2 : 1);
    near(first.c, offset, 0.002);
    near(first.m, m, 0.0001);
    const out = correct(b, sr, r);
    assert.equal(out.length, a.length);
    if (loss) {
      near(first.end, 16, 0.08);
      near(r.models[1].start - first.end, loss, 0.01);
      assert.ok(
        out.slice(16.1 * sr, (16 + loss - 0.1) * sr).every((v) => v === 0),
      );
    }
    const check = solve(a, out, sr);
    near(check.models[0].c, 0, 0.002);
  });
}
test("silence, loops and unrelated material are rejected", () => {
  const { a, sr } = fixture(16000, 10, 0, 0, 10, 0);
  const loop = a.map((_, i) => a[i % 1600]);
  for (const b of [
    new Float32Array(a.length),
    fixture(sr, 10, 0, 0, 10, 0, 313).a,
  ])
    assert.throws(() => solve(a, b, sr));
  assert.throws(() => solve(loop, loop, sr));
});
test("polarity and gain changes", () => {
  const { a, b, sr } = fixture(16000, 16, 0.1, 0, 16, 0);
  near(
    solve(
      a,
      b.map((v) => -v * 0.15),
      sr,
    ).models[0].c,
    0.1,
    0.001,
  );
});
test("PCM header and clipping", () => {
  const v = new DataView(wav([-2, 0, 2], 48000));
  assert.equal(v.getUint32(24, true), 48000);
  assert.equal(v.getUint32(40, true), 6);
  assert.equal(v.getInt16(48, true), 32767);
  assert.equal(v.getInt16(44, true), -32767);
});
