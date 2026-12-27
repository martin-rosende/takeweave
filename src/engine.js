// Timeline convention: B time = offset + rate * A time. All times are seconds.
function engine() {
  const hz = 1000;
  function fft(re, im, dir) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let k = n >> 1;
      while (j & k) {
        j ^= k;
        k >>= 1;
      }
      j ^= k;
      if (i < j) {
        let a = re[j];
        re[j] = re[i];
        re[i] = a;
        a = im[j];
        im[j] = im[i];
        im[i] = a;
      }
    }
    for (let len = 2; len <= n; len *= 2) {
      const ar = Math.cos((dir * 2 * Math.PI) / len),
        ai = Math.sin((dir * 2 * Math.PI) / len);
      for (let p = 0; p < n; p += len) {
        let wr = 1,
          wi = 0;
        for (let i = p; i < p + len / 2; i++) {
          const j = i + len / 2,
            x = wr * re[j] - wi * im[j],
            y = wr * im[j] + wi * re[j];
          re[j] = re[i] - x;
          im[j] = im[i] - y;
          re[i] += x;
          im[i] += y;
          const next = ar * wr - ai * wi;
          wi = ai * wr + ar * wi;
          wr = next;
        }
      }
    }
  }
  function down(a, sr) {
    const out = new Float32Array(Math.floor((a.length * hz) / sr));
    let prev = 0,
      i = 0;
    for (let j = 0; j < out.length; j++) {
      const stop = Math.round(((j + 1) * sr) / hz),
        len = stop - i;
      let sum = 0;
      while (i < stop) sum += a[i++];
      const val = sum / len;
      out[j] = val - prev * 0.94;
      prev = val;
    }
    return out;
  }
  function match(a, b, start, radius) {
    const size = 360,
      lo = Math.max(0, start - radius),
      hi = Math.min(b.length, start + radius + size);
    if (hi - lo < size) return;
    let n = 1;
    while (n < hi - lo + size) n *= 2;
    const x = new Float64Array(n),
      y = new Float64Array(n),
      z = new Float64Array(n),
      w = new Float64Array(n);
    let energy = 0,
      local = 0;
    for (let k = 0; k < size; k++) {
      x[size - 1 - k] = a[start + k];
      energy += a[start + k] ** 2;
      local += b[lo + k] ** 2;
    }
    if (energy < 1e-8) return;
    z.set(b.subarray(lo, hi));
    fft(x, y, -1);
    fft(z, w, -1);
    for (let k = 0; k < n; k++) {
      let v = x[k] * z[k] - y[k] * w[k];
      y[k] = x[k] * w[k] + y[k] * z[k];
      x[k] = v;
    }
    fft(x, y, 1);
    let best = 0,
      pos = 0;
    for (let k = 0; k <= hi - lo - size; k++) {
      if (k) local += b[lo + k + size - 1] ** 2 - b[lo + k - 1] ** 2;
      const score =
        local > 1e-8
          ? Math.abs(x[k + size - 1]) / (n * Math.sqrt(local * energy))
          : 0;
      x[k] = score;
      if (score > best) {
        best = score;
        pos = k;
      }
    }
    let second = 0;
    for (let k = 0; k <= hi - lo - size; k++)
      if (Math.abs(k - pos) > 12) second = Math.max(second, x[k]);
    if (best < 0.38 || best - second < 0.055) return;
    const l = x[pos - 1] || 0,
      r = pos < hi - lo - size ? x[pos + 1] : 0;
    const frac = (0.5 * (l - r)) / (l + r - 2 * best || 1);
    return {
      t: (start + size / 2) / hz,
      d: (lo + pos + frac - start) / hz,
      score: best,
    };
  }
  const median = (a) => {
    a.sort((x, y) => x - y);
    return (a[a.length >> 1] + a[(a.length - 1) >> 1]) / 2;
  };
  function fit(points) {
    const slopes = [];
    for (let i = 0; i < points.length; i++)
      for (let j = i + 1; j < points.length; j++) {
        const a = points[i],
          b = points[j];
        slopes.push((b.d - a.d) / (b.t - a.t));
      }
    const m = median(slopes),
      c = median(points.map((p) => p.d - m * p.t));
    return { m, c };
  }
  function line(points) {
    let { m, c } = fit(points);
    const inliers = points.filter((p) => Math.abs(p.d - c - m * p.t) < 0.003);
    if (inliers.length < 4 || inliers.length < points.length * 0.7) return;
    ({ m, c } = fit(inliers));
    if (Math.abs(m) > 0.005) return;
    return {
      m,
      c,
      points: inliers,
      first: inliers[0].t,
      last: inliers.at(-1).t,
    };
  }
  function cut(a, b, left, right) {
    // Compare both clock hypotheses in 20 ms blocks near the break.
    let from = Math.round(left.last * hz),
      to = Math.round(right.first * hz);
    const score = (k, model) => {
      let aa = 0,
        ab = 0,
        bb = 0;
      for (let j = k; j < k + 20; j++) {
        const v = a[j] || 0,
          u = b[Math.round(j * (1 + model.m) + hz * model.c)] || 0;
        aa += v * v;
        ab += u * v;
        bb += u * u;
      }
      return Math.abs(ab) / Math.sqrt(aa * bb + 1e-15);
    };
    let best = -Infinity,
      at = from,
      total = 0;
    for (let k = from; k < to; k += 20) {
      const jump = Math.max(
        0,
        Math.round(
          ((left.c - right.c) * hz + (left.m - right.m) * k) / (1 + right.m),
        ),
      );
      total += score(k, left) - score(k + jump, right);
      if (total > best) {
        best = total;
        at = k + 20;
      }
    }
    return at / hz;
  }
  function solve(A, B, sr, progress = () => {}, range = 8) {
    const a = down(A, sr),
      b = down(B, sr);
    const step = Math.max(400, Math.ceil(a.length / 300)),
      anchors = [];
    let tried = 0;
    for (let i = 0; i + 360 <= a.length; i += step) {
      let p = match(a, b, i, range * hz);
      if (p) anchors.push(p);
      if (++tried % 5 === 0) progress(i / a.length);
    }
    const groups = [];
    for (const p of anchors) {
      let g = groups.at(-1),
        q = g?.at(-1);
      if (!q || Math.abs(q.d - p.d) > 0.009 + 0.005 * (p.t - q.t)) {
        g = [];
        groups.push(g);
      }
      g.push(p);
    }
    const models = groups
      .filter((g) => g.length >= 4)
      .map(line)
      .filter(Boolean);
    if (
      !models.length ||
      models.reduce((s, m) => s + m.points.length, 0) < tried * 0.35
    )
      throw Error(
        "Too few unique matches. Use two recordings of the same event with a shared sound source.",
      );
    let start = 0;
    for (let i = 0; i < models.length; i++) {
      const m = models[i],
        next = models[i + 1];
      m.start = Math.max(start, -m.c / (1 + m.m), 0);
      m.end = Math.min(A.length / sr, (B.length / sr - m.c) / (1 + m.m));
      if (next) {
        if (next.first - m.last > Math.max(4, (step / hz) * 4))
          throw Error(
            "Long ambiguous gap. Trim the takes around the edit and try again.",
          );
        const edge = cut(a, b, m, next);
        m.end = Math.min(m.end, edge);
        start = Math.max(
          edge,
          (edge * (1 + m.m) + m.c - next.c) / (1 + next.m),
        );
      }
      if (m.start >= m.end)
        throw Error("Conflicting anchor positions. Check the source files.");
    }
    const points = models.flatMap((m) => m.points);
    const residual = median(
      models.flatMap((m) =>
        m.points.map((p) => Math.abs(p.d - m.c - m.m * p.t)),
      ),
    );
    return {
      models,
      tried,
      hits: points.length,
      residual,
      duration: A.length / sr,
    };
  }
  function correct(B, sr, report) {
    const out = new Float32Array(Math.round(report.duration * sr));
    for (const m of report.models) {
      const begin = Math.ceil(m.start * sr),
        end = Math.min(out.length, Math.floor(m.end * sr));
      for (let i = begin; i < end; i++) {
        const j = i * (1 + m.m) + m.c * sr,
          k = Math.floor(j),
          f = j - k;
        if (k < 0 || k + 1 >= B.length) continue;
        const fade = Math.min(
          1,
          (i - begin) / (0.004 * sr),
          (end - i - 1) / (0.004 * sr),
        );
        out[i] = ((1 - f) * B[k] + f * B[k + 1]) * fade;
      }
    }
    return out;
  }
  return { solve, correct, down, match, fft };
}
if (typeof module !== "undefined") module.exports = engine();
