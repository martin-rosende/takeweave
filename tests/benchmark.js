// Fixed seeds. The solver receives only samples and sample rate.
const { fixture } = require("../src/audio"),
  { solve, correct } = require("../src/engine");
const rows = [];
for (let i = 0; i < 48; i++) {
  const offset = [-0.833, 0.121, 0.614, 2.053][i % 4],
    drift = [-0.0012, -0.00015, 0.00012, 0.0015][Math.floor(i / 4) % 4],
    loss = [0, 0.42, 1.3][Math.floor(i / 16)];
  const { a, b, sr } = fixture(24000, 30, offset, drift, 15, loss, i + 410);
  const room = b.map(
    (v, k) => 0.65 * v + 0.15 * (b[k - 847] || 0) + 0.07 * (b[k - 1031] || 0),
  );
  try {
    const r = solve(a, room, sr),
      out = correct(room, sr, r);
    const aligned = solve(a, out, sr, () => {}, 1);
    const first = r.models[0];
    rows.push({
      offset: Math.abs(first.c - offset) * 1000,
      ppm: Math.abs(first.m - drift) * 1e6,
      gap:
        Math.abs(
          (r.models[1] ? r.models[1].start - first.end : 0) -
            loss / (1 + drift),
        ) * 1000,
      sections: r.models.length === (loss ? 2 : 1),
      residual: Math.abs(aligned.models[0].c) * 1000,
    });
  } catch (e) {
    console.error("Rejected trial", i, e.message);
  }
}
console.log(
  "Solved",
  rows.length,
  "of 48. Correct section counts:",
  rows.filter((r) => r.sections).length,
);
for (const key of ["offset", "ppm", "gap", "residual"]) {
  const a = rows.map((r) => r[key]).sort((a, b) => a - b);
  console.log(
    key,
    "median",
    ((a[23] + a[24]) / 2).toFixed(3),
    "max",
    a.at(-1).toFixed(3),
  );
}
