// Figures of the note "interactive-streaming": playback buffer, reaction to a command, map of levers.
// Shared helpers (el, text, sketch*, arrow, bracket, richNote, plural, fmt, showTip, tabs, mulberry32) come from figures.js.
// Every top-level name here starts with "ia" or "IA_" so it cannot clash with figures.js or other notes' scripts.

const IA_W = 1040;
const iaSec = v => `${fmt(v, 2)} с`;

// ---- 1. Generation versus playback: when the playback buffer runs dry ----

// Intervals are derived from the papers' throughput: frames per block divided by FPS.
// firstN: frames in the first block. The first Wan2.1 latent encodes a single frame, so the first Self Forcing chunk is 1 + 4 + 4 = 9 frames.
// first: null means the paper gives no start time; the simulation then starts with an ordinary block and the figure says so.
const IA_PRESETS = {
  sfChunk: {name: "Self Forcing, чанк", g: 12 / 17, first: 0.69, n: 12, firstN: 9, f: 16,
    src: "Self Forcing, табл. 1: 17 FPS, первый блок 0,69 с; чанк из 3 латентов = 12 кадров (первый — 9: первый латент Wan кодирует один кадр) → интервал 12 / 17 ≈ 0,71 с; показ 16 fps"},
  sfFrame: {name: "Self Forcing, покадрово", g: 4 / 8.9, first: 0.45, n: 4, firstN: 1, f: 16,
    src: "Self Forcing, табл. 1: 8,9 FPS, первый блок 0,45 с; латент = 4 кадра (первый — 1 кадр) → интервал 4 / 8,9 ≈ 0,45 с; показ 16 fps"},
  aapt: {name: "AAPT", g: 4 / 24.8, first: 0.16, n: 4, f: 24,
    src: "AAPT, табл. 4: 24,8 FPS, задержка 0,16 с (что именно она мерит, авторы не уточняют); латент = 4 кадра → интервал ≈ 0,16 с; показ 24 fps"},
  sdit16: {name: "StreamDiT, 16 fps", g: 0.482, first: null, n: 8, f: 16,
    src: "StreamDiT, разд. 5.4: 482 мс на 2 латента = 8 кадров. Старт в T2V идёт через обычную генерацию чанка (прил. 8, рис. 13), его время не приведено; на рисунке первый блок условно равен интервалу"},
  sdit24: {name: "StreamDiT, 24 fps", g: 0.482, first: null, n: 8, f: 24,
    src: "StreamDiT, разд. 5.4: те же 482 мс на 8 кадров, но показ 24 fps; старт условный, как в пресете 16 fps"},
};
const IA_HORIZON = 6;  // seconds of stream shown on the figure
const iaBufState = {preset: "sfChunk", g: 12 / 17, first: 0.69, firstKnown: true, n: 12, firstN: 9, f: 16, jitter: 0, pre: 0};

// Generation is sequential: block k starts when block k-1 is ready. Playback starts once `pre` extra blocks are ready
// and shows a block only when it is ready, so a late block leaves a pause on screen.
function iaSimulate({g, first, n, firstN, f, jitter, pre}, horizon) {
  const rand = mulberry32(24), blocks = [];
  let t = 0;
  for (let k = 0; t < horizon + 2 * g + 1 && k < 400; k++) {
    const u = 2 * rand() - 1;  // drawn for every block, so block k keeps its draw when jitter changes
    const d = k === 0 ? first : g * (1 + jitter * u);
    blocks.push({k, start: t, ready: t + d, n: k === 0 ? firstN : n});
    t += d;
  }
  const dur = n / f;
  const playFrom = blocks[Math.min(pre, blocks.length - 1)].ready;
  let end = playFrom;
  const stalls = [];
  blocks.forEach((b, i) => {
    b.show = i === 0 ? playFrom : Math.max(b.ready, end);
    if (i > 0 && b.ready > end + 1e-9) stalls.push([end, b.ready]);
    b.end = b.show + b.n / f;
    end = b.end;
  });
  return {blocks, stalls, dur, playFrom};
}

// Frames that are ready but not shown yet; frames leave the buffer continuously at the display rate.
function iaBufferCurve(sim, f, horizon) {
  const times = new Set([0, horizon]);
  for (const b of sim.blocks) for (const t of [b.ready, b.show, b.end]) if (t <= horizon) times.add(t);
  const level = (t, withReadyAt) => {
    let ready = 0, shown = 0;
    for (const b of sim.blocks) {
      if (b.ready < t || (withReadyAt && Math.abs(b.ready - t) < 1e-12)) ready += b.n;
      shown += Math.min(b.n, Math.max(0, (t - b.show) * f));
    }
    return ready - shown;
  };
  const points = [];
  for (const t of [...times].sort((p, q) => p - q)) {
    points.push([t, level(t, false)]);
    const after = level(t, true);
    if (after !== points[points.length - 1][1]) points.push([t, after]);
  }
  return points;
}

function iaBlockTip(b) {
  const wait = b.show - b.ready;
  return `блок ${b.k + 1}: готов на ${iaSec(b.ready)} · показ ${iaSec(b.show)} – ${iaSec(b.end)}`
    + (wait > 1e-6 ? ` · ждёт в буфере ${iaSec(wait)}` : "") + `<br>${b.n} кадров, длительность показа ${iaSec(b.end - b.show)}`;
}

function iaHover(node, html) {
  node.addEventListener("mousemove", ev => showTip(ev, html));
  node.addEventListener("mouseleave", hideTip);
}

function iaTimeAxis(g, x, y, horizon, top) {
  for (let s = 0; s <= horizon; s++) {
    el("line", {x1: x(s), x2: x(s), y1: top, y2: y, class: "gridline"}, g);
    text(g, x(s), y + 18, `${s} с`, {class: "tick", "text-anchor": "middle"});
  }
}

function iaDrawLanes(svg, g, sim, x, L) {
  const genY = 46, playY = 112, h = 30, H = IA_HORIZON, clipX = t => x(Math.min(t, H));
  text(g, L - 12, genY + 20, "генерация", {class: "row-title", "text-anchor": "end"});
  text(g, L - 12, playY + 20, "показ", {class: "row-title", "text-anchor": "end"});
  for (const b of sim.blocks) {
    if (b.start >= H) break;
    const w = clipX(b.ready) - x(b.start);
    sketchRect(svg, g, [x(b.start) + 1, genY, Math.max(w - 2, 1), h], {key: `ia-gen-${b.k}`, cls: "shape s1"});
    iaHover(el("rect", {x: x(b.start), y: genY, width: Math.max(w, 1), height: h, class: "hit"}, g), iaBlockTip(b));
    if (w > 26) text(g, x(b.start) + w / 2, genY + 20, String(b.k + 1), {class: "tick", "text-anchor": "middle"});
  }
  for (const b of sim.blocks) {
    if (b.show >= H) break;
    const w = clipX(b.end) - x(b.show);
    sketchRect(svg, g, [x(b.show) + 1, playY, Math.max(w - 2, 1), h], {key: `ia-play-${b.k}`, cls: "shape s3"});
    iaHover(el("rect", {x: x(b.show), y: playY, width: Math.max(w, 1), height: h, class: "hit"}, g), iaBlockTip(b));
    if (w > 26) text(g, x(b.show) + w / 2, playY + 20, String(b.k + 1), {class: "tick", "text-anchor": "middle"});
  }
  sim.stalls.forEach(([a, b], i) => {
    if (a >= H) return;
    const w = clipX(b) - x(a);
    sketchRect(svg, g, [x(a), playY - 4, Math.max(w, 2), h + 8], {key: `ia-stall-${i}`,
      cls: "shape s2", extra: {fillStyle: "hachure", hachureGap: 3.2, hachureAngle: -45, fillWeight: 0.9}});
    iaHover(el("rect", {x: x(a), y: playY - 4, width: Math.max(w, 4), height: h + 8, class: "hit"}, g),
      `пауза ${iaSec(b - a)}: экран стоит, пока не готов следующий блок`);
  });
  // The wait before the first frame: an arrow over the play lane.
  const p = sim.playFrom;
  if (p < H) {
    sketch(svg, g, `M${x(0)},${playY + h / 2} H${x(p)}`, {key: "ia-wait", dash: [4, 4], tone: "ink-2"});
    const label = iaBufState.firstKnown ? `первый кадр на экране через ${iaSec(p)}`
      : "старт условный: время первого блока в статье не приведено";
    text(g, x(p) + 6, playY - 10, label, {class: "note"});
  }
  if (sim.stalls.length) {
    const [a, b] = sim.stalls[0];
    if (a < H - 1.8) arrow(svg, g, [x(a) + 80, playY + h + 40], [x(a) + 40, playY + h + 40], [x((a + Math.min(b, H)) / 2), playY + h + 6], "ia-stall-arrow");
    if (a < H - 1.8) text(g, x(a) + 84, playY + h + 45, "пауза: буфер пуст", {class: "note"});
  }
  return {bottom: playY + h};
}

function iaDrawBufferCurve(svg, g, sim, x, top, bottom) {
  const {n, f} = iaBufState, H = IA_HORIZON;
  const points = iaBufferCurve(sim, f, H);
  const peak = Math.max(n, ...points.map(p => p[1]));
  const step = niceStep(peak, 3), max = Math.ceil(peak / step) * step;
  const y = v => bottom - v / max * (bottom - top);
  for (let v = 0; v <= max + 1e-9; v += step) {
    el("line", {x1: x(0), x2: x(H), y1: y(v), y2: y(v), class: "gridline"}, g);
    text(g, x(0) - 8, y(v) + 4, String(Math.round(v)), {class: "tick", "text-anchor": "end"});
  }
  text(g, x(0) - 12, top - 10, "кадров в буфере", {class: "row-title", "text-anchor": "start"});
  sketchLine(svg, g, points.map(([t, v]) => [x(t), y(Math.max(0, v))]), {key: "ia-buffer-line", cls: "s1", width: 2});
}

function iaReadout(sim) {
  const {g, n, f} = iaBufState, H = IA_HORIZON;
  const stalls = sim.stalls.filter(([a]) => a < H);
  const total = stalls.reduce((s, [a, b]) => s + Math.min(b, H) - a, 0);
  const ok = g <= sim.dur + 1e-9;
  document.getElementById("ia-buf-readout").innerHTML =
    `интервал <b>${iaSec(g)}</b> ${ok ? "≤" : "&gt;"} показ блока <b>${iaSec(sim.dur)}</b> · `
    + `генерация ${fmt(n / g, 1)} кадра/с при показе ${f} fps · `
    + (stalls.length ? `за ${H} с ${plural(stalls.length, "пауза", "паузы", "пауз")}, всего ${iaSec(total)}` : `за ${H} с пауз нет`);
  const preset = IA_PRESETS[iaBufState.preset];
  const own = iaBufState.jitter > 0 || iaBufState.pre > 0 ? " Разброс и запас заданы вручную: иллюстрация, не замер." : "";
  document.getElementById("ia-buf-source").textContent =
    (preset ? `Источник пресета: ${preset.src}.` : "Свои значения: иллюстрация, не замер.") + (preset ? own : "");
}

function drawIaBuffer() {
  const svg = document.getElementById("ia-buffer");
  svg.innerHTML = "";
  svg.setAttribute("viewBox", `0 0 ${IA_W} 372`);
  const L = 150, R = 24, x = t => L + t / IA_HORIZON * (IA_W - L - R);
  const g = el("g", {}, svg), sim = iaSimulate(iaBufState, IA_HORIZON);
  iaTimeAxis(g, x, 330, IA_HORIZON, 36);
  const {bottom} = iaDrawLanes(svg, g, sim, x, L);
  iaDrawBufferCurve(svg, g, sim, x, bottom + 72, 320);
  iaReadout(sim);
}

function iaSyncControls() {
  const s = iaBufState;
  const set = (id, v, shown) => {
    document.getElementById(id).value = v;
    document.getElementById(`${id}-value`).textContent = shown;
  };
  set("ia-g", s.g, iaSec(s.g));
  set("ia-n", s.n, String(s.n));
  set("ia-f", s.f, String(s.f));
  set("ia-jitter", s.jitter, `±${Math.round(s.jitter * 100)} %`);
  set("ia-pre", s.pre, String(s.pre));
}

function setupIaBuffer() {
  const box = document.getElementById("ia-presets");
  const names = Object.fromEntries(Object.entries(IA_PRESETS).map(([k, p]) => [k, p.name]));
  tabs("ia-presets", names, iaBufState, "preset", () => {
    const p = IA_PRESETS[iaBufState.preset];
    Object.assign(iaBufState, {g: p.g, first: p.first ?? p.g, firstKnown: p.first !== null, n: p.n, firstN: p.firstN ?? p.n, f: p.f});
    iaSyncControls();
    drawIaBuffer();
  });
  const bind = (id, key, parse) => document.getElementById(id).addEventListener("input", ev => {
    iaBufState[key] = parse(ev.target.value);
    if (key === "g" || key === "n" || key === "f") {
      // A hand-set value is no longer the paper's configuration; the first block then takes as long as any other.
      iaBufState.preset = "";
      Object.assign(iaBufState, {first: iaBufState.g, firstKnown: true, firstN: iaBufState.n});
      box.querySelectorAll("button").forEach(b => b.classList.remove("on"));
    }
    iaSyncControls();
    drawIaBuffer();
  });
  bind("ia-g", "g", Number);
  bind("ia-n", "n", v => Math.round(Number(v)));
  bind("ia-f", "f", v => Math.round(Number(v)));
  bind("ia-jitter", "jitter", Number);
  bind("ia-pre", "pre", v => Math.round(Number(v)));
  iaSyncControls();
}

// ---- 2. Reaction to a command: frame, chunk, ladder ----

// tau: time of one network pass; steps: denoising passes per block; ladder: blocks in flight overlap, one commits per pass.
// cachePass: after the last denoising step Self Forcing runs one more pass on the clean block to write the KV cache
// (Self Forcing, algorithm 2), so a block takes steps + 1 passes and the next block starts only after it.
// Pass times are derived from the papers' throughput; the reaction times below are computed, not measured.
const IA_SCHEMES = [
  {key: "frame", title: "Покадрово", who: "Self Forcing", tau: 4 / 8.9 / 5, steps: 4, cachePass: true, ladder: false, frames: 4,
    note: "латент из 4 кадров: 4 прохода + проход для кэша, по 0,09 с"},
  {key: "chunk", title: "Чанк", who: "Self Forcing", tau: 12 / 17 / 5, steps: 4, cachePass: true, ladder: false, frames: 12,
    note: "чанк из 3 латентов: 4 прохода + проход для кэша, по 0,14 с"},
  {key: "rf", title: "Лестница", who: "Rolling Forcing", tau: 12 / 15.79, steps: 5, ladder: true, frames: 12,
    note: "5 чанков на лестнице, проход 0,76 с"},
  {key: "sdit", title: "Лестница", who: "StreamDiT", tau: 0.482, steps: 8, ladder: true, frames: 8,
    note: "8 ступеней по 2 латента, проход 0,48 с"},
];
const IA_REACT_VIEW = 7;  // seconds on the axis
const iaReactState = {command: 1.0};

// Every block of a scheme with its denoising passes; a pass reads the condition at its start.
// The ladder is shown after warm-up: one block leaves it on every pass from t = 0.
function iaOutputs(s, view) {
  const outs = [];
  if (s.ladder) {
    for (let j = 1 - s.steps; (j + s.steps) * s.tau - s.tau < view; j++) {
      const passes = Array.from({length: s.steps}, (_, i) => j + i);
      outs.push({j, passes, ready: (j + s.steps) * s.tau, span: s.tau});
    }
  } else {
    const period = s.steps + (s.cachePass ? 1 : 0);
    for (let j = 0; j * period * s.tau < view; j++) {
      const passes = Array.from({length: s.steps}, (_, i) => j * period + i);
      outs.push({j, passes, ready: (j * period + s.steps) * s.tau, span: s.steps * s.tau});
    }
  }
  return outs.filter(o => o.ready > 0);
}

function iaShare(s, out, command) {
  return out.passes.filter(p => p * s.tau >= command - 1e-9).length / s.steps;
}

function iaReaction(s, command) {
  const outs = iaOutputs(s, command + 20);
  const touch = outs.find(o => iaShare(s, o, command) > 0);
  const full = outs.find(o => iaShare(s, o, command) === 1);
  return {touch: touch.ready - command, full: full.ready - command};
}

function iaDrawReactRow(svg, g, s, r, x, top, rowGap) {
  const y = top + r * rowGap, h = 40, c = iaReactState.command;
  const title = text(g, 20, y - 12, `${s.title} · ${s.who}`, {class: "row-title"});
  text(g, 20 + title.getComputedTextLength() + 12, y - 12, s.note, {});
  for (const o of iaOutputs(s, IA_REACT_VIEW)) {
    const from = Math.max(0, o.ready - o.span), share = iaShare(s, o, c);
    const x0 = x(from) + 1, w = x(Math.min(o.ready, IA_REACT_VIEW)) - x(from) - 2;
    if (w <= 0) continue;
    const key = `ia-${s.key}-${o.j}`;
    if (share < 1) sketchRect(svg, g, [x0, y, w, (1 - share) * h], {key: `${key}-old`, cls: "shape s1"});
    if (share > 0) sketchRect(svg, g, [x0, y + (1 - share) * h, w, share * h], {key: `${key}-new`, cls: "shape s2"});
    const k = Math.round(share * s.steps);
    iaHover(el("rect", {x: x0, y, width: w, height: h, class: "hit"}, g),
      `блок готов на ${iaSec(o.ready)} · ${s.frames} кадров<br>${k} из ${s.steps} проходов денойзинга — по новой команде`);
  }
  const {touch, full} = iaReaction(s, c), base = y + h + 12;
  sketch(svg, g, `M${x(c)},${base} H${x(Math.min(c + full, IA_REACT_VIEW))}`, {key: `ia-${s.key}-span`, width: 1.2, tone: "ink-2"});
  if (c + touch <= IA_REACT_VIEW) sketchDot(svg, g, [x(c + touch), base], {key: `ia-${s.key}-touch`, cls: "shape s2", size: 10});
  if (c + full <= IA_REACT_VIEW) sketchDot(svg, g, [x(c + full), base], {key: `ia-${s.key}-full`, cls: "dot s2", size: 10});
  const rx = IA_W - 196;
  text(g, rx, y + 14, `касание через ${iaSec(touch)}`, {class: "note"});
  text(g, rx, y + 36, `целиком через ${iaSec(full)}`, {class: "note"});
}

function drawIaReaction() {
  const svg = document.getElementById("ia-reaction");
  svg.innerHTML = "";
  const top = 64, rowGap = 104, L = 20, R = 210, bottom = top + rowGap * IA_SCHEMES.length - 30;
  svg.setAttribute("viewBox", `0 0 ${IA_W} ${bottom + 34}`);
  const x = t => L + t / IA_REACT_VIEW * (IA_W - L - R), g = el("g", {}, svg), c = iaReactState.command;
  for (let s = 0; s <= IA_REACT_VIEW; s++) {
    el("line", {x1: x(s), x2: x(s), y1: 30, y2: bottom, class: "gridline"}, g);
    text(g, x(s), bottom + 18, `${s} с`, {class: "tick", "text-anchor": "middle"});
  }
  IA_SCHEMES.forEach((s, r) => iaDrawReactRow(svg, g, s, r, x, top, rowGap));
  sketch(svg, g, `M${x(c)},26 V${bottom}`, {key: "ia-command", width: 1.6, dash: [6, 5], tone: "accent"});
  text(g, x(c) + 6, 22, "новая команда", {class: "note"});
  document.getElementById("ia-command-value").textContent = iaSec(c);
}

function setupIaReaction() {
  const slider = document.getElementById("ia-command");
  slider.addEventListener("input", () => { iaReactState.command = Number(slider.value); drawIaReaction(); });
}

// ---- 3. Map of the series: which lever each method moves ----

const IA_LEVERS = [
  {key: "b", head: [{tex: "b", plain: "b"}], sub: "точность шага"},
  {key: "a", head: [{tex: "a", plain: "a"}], sub: "история при обучении"},
  {key: "h", head: ["горизонт"], sub: "длина прогона"},
  {key: "m", head: ["память"], sub: "окно, sink, кэш"},
  {key: "l", head: ["задержка"], sub: "выдача и реакция"},
];
const IA_NOTES = {
  "2": "заметка 2 · exposure bias и накопление ошибки",
  dmd: "заметка DMD · дистилляция в несколько шагов",
  "3": "заметка 3 · какую историю показать при обучении",
  "4": "заметка 4 · Self Forcing",
  "5": "заметка 5 · длинный горизонт",
  "6": "заметка 6 · память и кэш",
  "7": "заметка 7 · интерактивный поток (эта)",
};
// main: the lever the method is about; side: levers it moves along the way. Roles follow what notes 2-6 and the DMD note say.
const IA_METHODS = [
  {name: "Teacher forcing", note: "2", main: ["b"], side: [], tip: "Лосс только при истории из данных, то есть при e = 0: учит b, наклон a в лосс не входит."},
  {name: "Diffusion Forcing", note: "3", main: ["a"], side: [], tip: "Шум в истории: модель видит неидеальную историю, но это шум, а не её собственные ошибки, поэтому a учится для чужого вида ошибок и двигается слабо."},
  {name: "Scheduled Sampling", note: "3", main: ["a"], side: [], tip: "Учебный план постепенно заменяет историю из данных собственными выходами модели."},
  {name: "Resampling Forcing", note: "3", main: ["a"], side: [], tip: "История GT зашумляется и очищается текущей моделью без градиента; лосс — flow matching к чистому GT."},
  {name: "BAgger", note: "3", main: ["a"], side: [], tip: "DAgger по собственным прогонам с обычным лоссом Diffusion Forcing."},
  {name: "SVI", note: "3", main: ["a"], side: [], tip: "Error-Recycling: ошибки модели из банка по уровням шума подмешиваются в опорные кадры при обучении."},
  {name: "DMD, DMD2", note: "dmd", main: ["l"], side: ["b"], tip: "Сжимает многошаговую диффузию в 1–4 шага ради скорости. Лосс на распределение не требует GT-цели, это и открывает Self Forcing; на истории из данных DMD двигает только b, и не обязательно вниз."},
  {name: "CausVid", note: "4", main: ["b", "l"], side: ["a"], tip: "Причинная маска и DMD в 4 шага: KV-cache и выдача чанками; история при обучении — как в Diffusion Forcing, поэтому a двигается лишь слабо."},
  {name: "Self Forcing", note: "4", main: ["a"], side: ["b", "l"], tip: "Свой прогон при обучении и лосс на весь ролик; 17 FPS и 0,69 с до первого чанка на H100."},
  {name: "AAPT", note: "4", main: ["a", "h"], side: ["l"], tip: "Student forcing с GAN, прогоны до минуты, 1 проход сети на латент: 24,8 FPS и 0,16 с."},
  {name: "Self-Forcing++", note: "5", main: ["h"], side: [], tip: "Учитель оценивает случайное окно прогона, который в разы длиннее учителя."},
  {name: "LongLive", note: "5", main: ["h"], side: ["m", "l"], tip: "Прогоны до 60 с при обучении, короткое окно с frame sink, KV-recache при смене промпта; 20,7 FPS."},
  {name: "Rolling Forcing", note: "5", main: ["b", "m"], side: ["a"], tip: "Лестница: латент правится несколько проходов, прежде чем стать историей, — прежде всего меньше b, вероятно и a; sink с переиндексацией RoPE."},
  {name: "StreamingLLM", note: "6", main: ["m"], side: [], tip: "Attention sink в языковых моделях: первые токены держат внимание при скользящем окне."},
  {name: "FramePack", note: "6", main: ["m"], side: [], tip: "Сжимает старые кадры сильнее новых, чтобы вход не рос с длиной ролика."},
  {name: "History-Guided", note: "6", main: ["m"], side: [], tip: "Смешивает предсказания при разной длине истории, как guidance по истории."},
  {name: "Rolling Sink", note: "6", main: ["m"], side: [], tip: "Отказы за пятисекундным горизонтом объясняются рассинхроном кэша обучения и вывода."},
  {name: "Reward Forcing", note: "6", main: ["m"], side: [], tip: "EMA-sink вместо копирования первых кадров."},
  {name: "StreamDiT", note: "7", main: ["l"], side: [], tip: "Буфер-лестница из 8 ступеней; 482 мс на 8 кадров: хватает на 16 fps, но не на 24."},
  {name: "StreamDiffusionV2", note: "7", main: ["l"], side: ["m"], tip: "Планирование под срок выдачи каждого кадра, TTFF 0,47 с при 16 FPS (video-to-video, 2 шага); обновление sink и сброс смещений RoPE."},
  {name: "Matrix-Game 2.0", note: "7", main: ["l"], side: ["a"], tip: "Действия мыши и клавиатуры как покадровое условие; self forcing с DMD; 25 FPS на H100."},
  {name: "Hunyuan-GameCraft-2", note: "7", main: ["l"], side: ["h"], tip: "Пересчёт кэша при новой инструкции, рандомизированные длинные прогоны; 16 FPS."},
];

function iaMapTip(m, lever) {
  const role = lever ? (m.main.includes(lever.key) ? "основной рычаг" : m.side.includes(lever.key) ? "попутно" : "не двигает") : "";
  return `<b>${m.name}</b>${lever ? ` · ${lever.sub}: ${role}` : ""}<br>${m.tip}<br><i>${IA_NOTES[m.note]}</i>`;
}

function drawIaMap() {
  const svg = document.getElementById("ia-map");
  svg.innerHTML = "";
  const top = 96, rowH = 27, groupGap = 14, nameW = 300, colW = (IA_W - nameW - 20) / IA_LEVERS.length;
  const g = el("g", {}, svg), cx = i => nameW + colW * (i + 0.5);
  IA_LEVERS.forEach((lv, i) => {
    richNote(g, cx(i), 38, lv.head, {anchor: "middle", cls: "row-title"});
    text(g, cx(i), 62, lv.sub, {class: "tick", "text-anchor": "middle"});
  });
  let y = top, prev = null;
  IA_METHODS.forEach((m, r) => {
    if (m.note !== prev) {
      if (prev !== null) y += groupGap;
      text(g, 20, y + 4, IA_NOTES[m.note], {class: "tick"});
      el("line", {x1: 20, x2: IA_W - 20, y1: y + 10, y2: y + 10, class: "gridline"}, g);
      y += 24;
      prev = m.note;
    }
    const rowY = y + rowH / 2;
    text(g, 34, rowY + 5, m.name, {class: "note"});
    IA_LEVERS.forEach((lv, i) => {
      const main = m.main.includes(lv.key), side = m.side.includes(lv.key);
      if (main) sketchDot(svg, g, [cx(i), rowY], {key: `ia-map-${r}-${lv.key}`, cls: "dot s2", size: 14});
      else if (side) sketchDot(svg, g, [cx(i), rowY], {key: `ia-map-${r}-${lv.key}`, cls: "shape s1", size: 12});
      else el("circle", {cx: cx(i), cy: rowY, r: 1.6, style: "fill: var(--ink-3)"}, g);
      iaHover(el("rect", {x: cx(i) - colW / 2, y, width: colW, height: rowH, class: "hit"}, g), iaMapTip(m, lv));
    });
    iaHover(el("rect", {x: 20, y, width: nameW - 30, height: rowH, class: "hit"}, g), iaMapTip(m, null));
    y += rowH;
  });
  svg.setAttribute("viewBox", `0 0 ${IA_W} ${y + 12}`);
}
