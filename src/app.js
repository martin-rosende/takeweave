const $ = (id) => document.getElementById(id),
  sr = 24000,
  canvas = $("wave"),
  ctx = canvas.getContext("2d");
let pair,
  report,
  aligned,
  audio,
  source,
  started,
  pos = 0,
  zoom = 1,
  blend = 0,
  goal = 0,
  anim,
  job = 0;
const time = (t) =>
  String(Math.floor(t / 60)).padStart(2, "0") +
  ":" +
  (t % 60).toFixed(2).padStart(5, "0");
const ms = (t) => Math.round(t * 1000) + " ms";
const signed = (n) => (n > 0 ? "+" + n : String(n));
function work() {
  self.onmessage = ({ data: { a, b, sr } }) => {
    try {
      const e = engine(),
        r = e.solve(a, b, sr, (p) => postMessage({ p: p * 0.65 }));
      const out = e.correct(b, sr, r);
      try {
        const check = e.solve(
          a,
          out,
          sr,
          (p) => postMessage({ p: 0.65 + p * 0.35 }),
          1,
        );
        r.check = {
          hits: check.hits,
          worst: Math.max(
            ...check.models.flatMap((m) => m.points.map((p) => Math.abs(p.d))),
          ),
        };
      } catch {
        r.check = null;
      }
      postMessage({ r, out }, [out.buffer]);
    } catch (e) {
      postMessage({ error: e.message });
    }
  };
}
function analyze(input, demo) {
  const n = ++job;
  $("close").disabled = true;
  stop();
  $("run").disabled = true;
  $("reset").disabled = true;
  $("open").disabled = true;
  const url = URL.createObjectURL(
    new Blob([engine.toString(), "(", work.toString(), ")()"], {
      type: "text/javascript",
    }),
  );
  const worker = new Worker(url);
  function done(error) {
    worker.terminate();
    URL.revokeObjectURL(url);
    $("close").disabled = false;
    $("run").disabled = false;
    $("reset").disabled = false;
    $("open").disabled = false;
    $("run").textContent = "Align recordings";
    if (error) {
      $("error").textContent = error;
      if (!$("dialog").open) $("summary").textContent = error;
    }
  }
  worker.onerror = () =>
    done(
      "Unable to start local analysis. Open this file in a current desktop browser.",
    );
  worker.onmessage = ({ data }) => {
    if (n !== job) {
      worker.terminate();
      URL.revokeObjectURL(url);
      return;
    }
    if (data.error) {
      done(data.error);
      return;
    }
    if (data.p !== undefined) {
      $("run").textContent = "Matching " + Math.round(data.p * 100) + "%";
      return;
    }
    done();
    cached = null;
    pair = input;
    report = data.r;
    aligned = data.out;
    pos = 0;
    zoom = 1;
    blend = goal = 0;
    $("dialog").close();
    $("form").reset();
    $("mode").textContent = demo ? "Synthetic demo" : "Local recordings";
    const r = report,
      m = r.models[0],
      gaps = r.models.slice(1).map((v, i) => v.start - r.models[i].end);
    const gap = gaps.reduce((a, b) => a + b, 0);
    const verified =
      r.check && r.check.worst < 0.006 && r.check.hits >= r.hits * 0.7;
    $("summary").textContent =
      (demo ? "Synthetic demo. " : "") +
      (verified
        ? "Rechecked against the reference. "
        : "Check alignment by ear. ") +
      (gap > 0.001
        ? ms(gap) + " of missing audio left silent."
        : "No internal gap detected.");
    $("numbers").innerHTML = [
      ["Start offset", signed(Math.round(m.c * 1000)) + " ms"],
      ["Clock drift", signed(Math.round(m.m * 1e6)) + " ppm"],
      ["Anchors", r.hits + " / " + r.tried],
      ["Clock sections", r.models.length],
    ]
      .map(
        ([label, value]) =>
          '<div class="metric"><span>' +
          label +
          "</span><strong>" +
          value +
          "</strong></div>",
      )
      .join("");
    $("report").textContent =
      r.models
        .map(
          (m, i) =>
            "Section " +
            (i + 1) +
            "   " +
            time(m.start) +
            " – " +
            time(m.end) +
            "   ·   " +
            m.points.length +
            " anchors   ·   " +
            signed(Math.round(m.m * 1e6)) +
            " ppm",
        )
        .join("\n") +
      "\nMedian model residual: " +
      (r.residual * 1000).toFixed(2) +
      " ms.\n" +
      (r.check
        ? "Second pass: " +
          r.check.hits +
          " matches, largest measured offset " +
          (r.check.worst * 1000).toFixed(2) +
          " ms."
        : "Second pass could not confirm the alignment.") +
      "\nThe check covers matched windows only. Listen near edits before using the export.";
    $("length").textContent = "/ " + time(r.duration);
    $("cut").disabled = r.models.length < 2;
    $("save").disabled = false;
    setMode(0);
    paint();
  };
  worker.postMessage(input);
}
function windowRange() {
  const span = report.duration / zoom;
  const start = Math.min(report.duration - span, Math.max(0, pos - span / 2));
  return [start, span];
}
function paint() {
  if (!report) return;
  const dpr = Math.min(devicePixelRatio || 1, 2),
    w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (
    canvas.width !== Math.round(w * dpr) ||
    canvas.height !== Math.round(h * dpr)
  ) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const [start, span] = windowRange(),
    x = (t) => ((t - start) / span) * w,
    top = 0.315 * h,
    bottom = 0.815 * h;
  const step =
    [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 30, 60, 120, 300].find(
      (s) => (s * w) / span > 73,
    ) || 300;
  ctx.font = "11px Plex, monospace";
  ctx.fillStyle = "#63726b";
  for (let i = Math.ceil(start / step) * step; i <= start + span; i += step) {
    ctx.fillStyle = "#e3e7df";
    ctx.fillRect(x(i), 28, 1, h - 28);
    ctx.fillStyle = "#64736c";
    ctx.fillText(time(i).slice(0, step < 1 ? 8 : 5), x(i) + 6, 18);
  }
  for (const [i, m] of report.models.entries()) {
    if (i && m.start - report.models[i - 1].end > 0.001) {
      const from = report.models[i - 1].end;
      ctx.fillStyle = "#ffdecf99";
      ctx.fillRect(x(from), 28, x(m.start) - x(from), h - 28);
    }
    let last = -100;
    for (const p of m.points) {
      const u = x(p.t),
        v = x(p.t + p.d * (1 - blend));
      if (u < 0 || u > w || u - last < Math.max(12, w / 62)) continue;
      last = u;
      ctx.beginPath();
      ctx.moveTo(u, top);
      ctx.bezierCurveTo(u, h * 0.55, v, h * 0.55, v, bottom);
      ctx.strokeStyle = blend > 0.8 ? "#007b6448" : "#675e4c40";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#52665c";
      ctx.fillRect((u + v) / 2 - 1, h * 0.562 - 1, 2, 2);
    }
  }
  function strip(data, y, color, opacity) {
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.fillRect(0, y, w, 1);
    const stride = (sr * span) / w;
    for (let col = 0; col < w; col += 2) {
      let peak = 0;
      const lo = Math.floor(start * sr + col * stride),
        hi = Math.min(data.length, lo + Math.ceil(stride * 2));
      for (let i = lo; i < hi; i += Math.max(1, Math.floor(stride / 50)))
        peak = Math.max(peak, Math.abs(data[i]));
      const size = Math.pow(peak, 0.7) * h * 0.165;
      ctx.fillRect(col, y - size, 1.65, 2 * size);
    }
    ctx.globalAlpha = 1;
  }
  strip(pair.a, top, "#007b64", 1);
  if (blend < 1) strip(pair.b, bottom, "#ed5238", 1 - blend);
  if (blend > 0) strip(aligned, bottom, "#ed5238", blend);
  const px = Math.min(w - 2, Math.max(1, x(pos)));
  ctx.fillStyle = "#132622";
  ctx.fillRect(px, 25, 1.5, h - 25);
  ctx.beginPath();
  ctx.moveTo(px - 5, 25);
  ctx.lineTo(px + 5, 25);
  ctx.lineTo(px, 33);
  ctx.fill();
  $("time").textContent = time(pos);
  $("seek").value = (pos / report.duration) * 100000;
  $("minus").disabled = zoom <= 1;
  $("plus").disabled = zoom >= 32;
}
function tick() {
  if (source) {
    pos = Math.min(report.duration, audio.currentTime - started);
    if (pos >= report.duration) stop();
  }
  if (Math.abs(blend - goal) < 0.01) blend = goal;
  else blend += (goal - blend) * 0.22;
  paint();
  if (source || blend !== goal) anim = requestAnimationFrame(tick);
}
function stop() {
  if (source) {
    pos = Math.min(report.duration, audio.currentTime - started);
    source.stop();
    source.disconnect();
    source = null;
  }
  $("play").textContent = "▶";
  $("play").setAttribute("aria-label", "Play");
}
let cached;
function play() {
  if (!pair) return;
  if (!audio) audio = new AudioContext();
  audio.resume();
  if (pos >= report.duration) pos = 0;
  const mode = $("mix").value;
  if (
    !cached ||
    cached.pair !== pair ||
    cached.goal !== goal ||
    cached.mode !== mode
  ) {
    const buffer = audio.createBuffer(1, pair.a.length, sr),
      out = buffer.getChannelData(0),
      b = goal ? aligned : pair.b;
    if (mode === "a") out.set(pair.a);
    else if (mode === "b") out.set(b.subarray(0, out.length));
    else
      for (let i = 0; i < out.length; i++)
        out[i] = 0.5 * (pair.a[i] + (b[i] || 0));
    cached = { pair, goal, mode, buffer };
  }
  source = audio.createBufferSource();
  source.buffer = cached.buffer;
  source.connect(audio.destination);
  started = audio.currentTime - pos;
  source.start(0, pos);
  $("play").textContent = "Ⅱ";
  $("play").setAttribute("aria-label", "Pause");
  cancelAnimationFrame(anim);
  tick();
}
function move(t) {
  const active = !!source;
  stop();
  pos = Math.min(report.duration, Math.max(0, t));
  paint();
  if (active) play();
}
function setMode(mode) {
  const active = !!source;
  stop();
  goal = mode;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) blend = mode;
  $("before").setAttribute("aria-pressed", !mode);
  $("after").setAttribute("aria-pressed", !!mode);
  cancelAnimationFrame(anim);
  if (active) play();
  else tick();
}
$("play").onclick = () => (source ? stop() : play());
$("before").onclick = () => setMode(0);
$("after").onclick = () => setMode(1);
$("mix").onchange = () => {
  if (source) {
    stop();
    play();
  }
};
$("seek").oninput = (e) => {
  if (report) move((report.duration * e.target.value) / 100000);
};
let drag;
$("seek").onpointerdown = (e) => {
  if (!report) return;
  e.preventDefault();
  drag = windowRange();
  $("seek").setPointerCapture(e.pointerId);
  scrub(e);
};
function scrub(e) {
  if (drag)
    move(
      drag[0] +
        (drag[1] * (e.clientX - canvas.getBoundingClientRect().left)) /
          canvas.clientWidth,
    );
}
$("seek").onpointermove = scrub;
$("seek").onlostpointercapture = () => (drag = null);
$("cut").onclick = () => {
  if (!report) return;
  const next =
    report.models.slice(0, -1).find((m) => m.end > pos + 0.05) ||
    report.models[0];
  zoom = 8;
  move(next.end);
};
$("plus").onclick = () => {
  zoom = Math.min(32, zoom * 2);
  paint();
};
$("minus").onclick = () => {
  zoom = Math.max(1, zoom / 2);
  paint();
};
function save(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
$("save").onclick = () =>
  save(new Blob([wav(aligned, sr)], { type: "audio/wav" }), "aligned.wav");
$("json").onclick = () => {
  if (report)
    save(
      new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
      "alignment.json",
    );
};
$("open").onclick = () => {
  stop();
  $("error").textContent = "";
  $("dialog").showModal();
};
$("close").onclick = () => $("dialog").close();
$("dialog").oncancel = (e) => {
  if ($("run").disabled) e.preventDefault();
};
async function decode(file) {
  if (file.size > 100 * 1024 * 1024)
    throw Error("Choose a file under 100 MiB.");
  const context = new OfflineAudioContext(1, 1, sr);
  let buffer;
  try {
    buffer = await context.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw Error("Cannot decode this recording. Try a PCM WAV.");
  }
  if (buffer.duration < 8 || buffer.duration > 600)
    throw Error("Use recordings between 8 seconds and 10 minutes.");
  const mono = new Float32Array(buffer.length);
  for (let i = 0; i < buffer.numberOfChannels; i++) {
    const c = buffer.getChannelData(i);
    for (let j = 0; j < c.length; j++)
      mono[j] += c[j] / buffer.numberOfChannels;
  }
  return mono;
}
$("form").onsubmit = async (e) => {
  e.preventDefault();
  $("error").textContent = "";
  $("run").disabled = true;
  $("close").disabled = true;
  try {
    const a = await decode($("a").files[0]),
      b = await decode($("b").files[0]);
    analyze({ a, b, sr }, false);
  } catch (error) {
    $("error").textContent = error.message;
    $("run").disabled = false;
  } finally {
    if (!$("run").disabled) $("close").disabled = false;
  }
};
$("reset").onclick = () => analyze(fixture(), true);
window.onresize = paint;
document.fonts.ready.then(paint);
analyze(fixture(), true);
