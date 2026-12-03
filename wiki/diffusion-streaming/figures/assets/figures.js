if (window.self !== window.top) {
  document.documentElement.classList.add("embedded-figure");
}

// ---- Toolkit ----
const NS = "http://www.w3.org/2000/svg";
const ROUGH = {roughness: 1, bowing: 1};

function el(tag, attrs, parent) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (parent) parent.appendChild(node);
  return node;
}
function text(parent, x, y, str, attrs = {}) {
  const node = el("text", {x, y, ...attrs}, parent);
  node.textContent = str;
  return node;
}

// A fixed seed per mark keeps a sketched stroke from re-wobbling on every redraw.
function seedOf(key) {
  let h = 2166136261;
  for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) % 2147483646 + 1;
}
function roughOptions(key, extra) {
  return {...ROUGH, seed: seedOf(key), stroke: "currentColor", ...extra};
}
function attach(parent, node, cls) {
  node.setAttribute("class", cls);
  parent.appendChild(node);
  return node;
}
const pointList = points => points.map(p => p.join(",")).join(" ");
const dashed = dash => dash ? {strokeLineDash: dash, disableMultiStroke: true} : {};

// Annotation strokes: brackets, guides, arrows, frames.
function sketch(svg, parent, d, {key, width = 1.4, dash, tone = "ink", roughness = ROUGH.roughness}) {
  const node = window.rough
    ? rough.svg(svg).path(d, roughOptions(key, {strokeWidth: width, roughness, ...dashed(dash)}))
    : el("path", {d, fill: "none", stroke: "currentColor", "stroke-width": width, ...(dash && {"stroke-dasharray": dash.join(" ")})});
  return attach(parent, node, tone);
}

// Excalidraw halves the roughness of small shapes (a third below 10 px) so they do not dissolve into noise.
const smallShapeRoughness = (w, h) => Math.max(w, h) < 10 ? 1 / 3 : 0.5;

// A filled box; cls carries the series, e.g. "shape s1".
function sketchRect(svg, parent, [x, y, w, h], {key, cls, extra = {}}) {
  const node = window.rough
    ? rough.svg(svg).rectangle(x, y, w, h, roughOptions(key, {roughness: smallShapeRoughness(w, h), fill: "currentColor", fillStyle: "solid", strokeWidth: 1, ...extra}))
    : el("rect", {x, y, width: w, height: h});
  return attach(parent, node, cls);
}

// A data line: its vertices stay exact, only the stroke between them is hand-drawn.
function sketchLine(svg, parent, points, {key, cls, width = 2, dash}) {
  const node = window.rough
    ? rough.svg(svg).linearPath(points, roughOptions(key, {strokeWidth: width, roughness: 0.6, preserveVertices: true, ...dashed(dash)}))
    : el("polyline", {points: pointList(points), fill: "none", stroke: "currentColor", "stroke-width": width, ...(dash && {"stroke-dasharray": dash.join(" ")})});
  return attach(parent, node, cls);
}

function sketchDot(svg, parent, [cx, cy], {key, cls, size = 11}) {
  const node = window.rough
    ? rough.svg(svg).circle(cx, cy, size, roughOptions(key, {fill: "currentColor", fillStyle: "solid", strokeWidth: 1.5, roughness: 0.6}))
    : el("circle", {cx, cy, r: size / 2, stroke: "currentColor"});
  return attach(parent, node, cls);
}

// Circle a region by hand to point the reader at it.
function sketchEllipse(svg, parent, [cx, cy, w, h], {key, tone = "ink", width = 1.6}) {
  const node = window.rough
    ? rough.svg(svg).ellipse(cx, cy, w, h, roughOptions(key, {strokeWidth: width, roughness: 1.4}))
    : el("ellipse", {cx, cy, rx: w / 2, ry: h / 2, fill: "none", stroke: "currentColor", "stroke-width": width});
  return attach(parent, node, tone);
}

// A curved arrow from a note to the place it talks about.
function arrow(svg, parent, [sx, sy], [cx, cy], [ex, ey], key) {
  sketch(svg, parent, `M${sx},${sy} Q${cx},${cy} ${ex},${ey}`, {key, width: 1.4});
  const angle = Math.atan2(ey - cy, ex - cx), len = 8;
  const wing = turn => [ex - len * Math.cos(angle + turn), ey - len * Math.sin(angle + turn)];
  const [l, r] = [wing(0.5), wing(-0.5)];
  sketch(svg, parent, `M${l[0]},${l[1]} L${ex},${ey} L${r[0]},${r[1]}`, {key: `${key}-head`, width: 1.4});
}

// A bracket under (or over) a span, with its label.
function bracket(svg, parent, x1, x2, y, label, {below = true, key, anchor = "middle"} = {}) {
  const d = below ? -6 : 6;
  sketch(svg, parent, `M${x1},${y + d} V${y} H${x2} V${y + d}`, {key: key || `bracket-${label}`, width: 1.3});
  const lx = {start: x1, middle: (x1 + x2) / 2, end: x2}[anchor];
  text(parent, lx, below ? y + 17 : y - 7, label, {"text-anchor": anchor, class: "note"});
}

// Cards with data-sketch get a hand-drawn frame that follows their size.
function roundedRect(x, y, w, h, r) {
  return `M${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h - r} Q${x + w},${y + h} ${x + w - r},${y + h}`
    + ` H${x + r} Q${x},${y + h} ${x},${y + h - r} V${y + r} Q${x},${y} ${x + r},${y} Z`;
}
function drawFrame(box) {
  box.querySelector(":scope > .frame")?.remove();
  const w = box.offsetWidth, h = box.offsetHeight;
  if (!w || !h) return;
  const svg = el("svg", {class: "frame", viewBox: `0 0 ${w} ${h}`, "aria-hidden": "true"});
  box.prepend(svg);
  sketch(svg, svg, roundedRect(1.5, 1.5, w - 3, h - 3, Number(box.dataset.radius ?? 12)), {key: box.dataset.sketch, width: 1.3});
}
const frameObserver = new ResizeObserver(entries => entries.forEach(entry => drawFrame(entry.target)));
const observeFrames = () => document.querySelectorAll("[data-sketch]").forEach(box => frameObserver.observe(box));

// A TeX label inside a figure: MathJax draws in 1/1000 em with the baseline at 0, so it is placed from its viewBox.
const MATH_SIZE = 17;
function mathLabel(parent, x, y, source, fallback, anchor = "start", size = MATH_SIZE) {
  if (!window.MathJax?.tex2svg) return text(parent, x, y, fallback, {"text-anchor": anchor, class: "note"});
  const node = MathJax.tex2svg(source).querySelector("svg");
  const [, minY, width, height] = node.getAttribute("viewBox").split(" ").map(Number);
  const em = size / 1000, shift = {start: 0, middle: width * em / 2, end: width * em}[anchor];
  for (const attr of ["style", "role", "focusable"]) node.removeAttribute(attr);
  for (const [k, v] of Object.entries({x: x - shift, y: y + minY * em, width: width * em, height: height * em, class: "math"})) node.setAttribute(k, v);
  parent.appendChild(node);
  return node;
}

// A note made of text and TeX pieces set left to right; a piece is a string or {tex, plain}.
function richNote(parent, x, y, parts, {anchor = "start", cls = "note", gap = 5} = {}) {
  const g = el("g", {}, parent);
  let cursor = 0;
  for (const part of parts) {
    const node = typeof part === "string"
      ? text(g, cursor, 0, part, {class: cls})
      : mathLabel(g, cursor, 0, part.tex, part.plain);
    cursor += (node.tagName === "text" ? node.getComputedTextLength() : Number(node.getAttribute("width"))) + gap;
  }
  const width = cursor - gap, shift = {start: 0, middle: width / 2, end: width}[anchor];
  g.setAttribute("transform", `translate(${x - shift},${y})`);
  return g;
}

// A TeX label laid along a line drawn at angleDeg; offset moves it off the line, negative is above.
function alongLine(parent, [x, y], angleDeg, tex, plain, offset) {
  const g = el("g", {transform: `rotate(${angleDeg} ${x} ${y})`}, parent);
  mathLabel(g, x, y + offset, tex, plain, "middle");
}

function plural(n, one, few, many) {
  const tens = n % 100, units = n % 10;
  if (tens >= 11 && tens <= 14) return `${n} ${many}`;
  if (units === 1) return `${n} ${one}`;
  return units >= 2 && units <= 4 ? `${n} ${few}` : `${n} ${many}`;
}
const fmt = (v, digits = 2) => v == null || !isFinite(v) ? "—" : v.toFixed(digits).replace(".", ",").replace("-", "−");
const big = v => v >= 100 ? Math.round(v).toLocaleString("ru-RU") : fmt(v, v >= 10 ? 0 : 1);
const texNum = v => big(v).replace(",", "{,}").replace(/\s/g, "\\,");
function niceStep(span, count = 5) {
  const raw = span / count, power = 10 ** Math.floor(Math.log10(raw)), f = raw / power;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * power;
}
// Tick values counted by index, so steps like 0,2 do not drift into 0,6000000001.
function ticks(span) {
  const step = niceStep(span), values = [];
  for (let i = 0; i * step <= span + 1e-9; i++) values.push(i * step);
  return values;
}
const tickLabel = v => Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v).toLocaleString("ru-RU") : fmt(v, 1);
function svgPoint(svg, ev) {
  const point = svg.createSVGPoint();
  point.x = ev.clientX;
  point.y = ev.clientY;
  return point.matrixTransform(svg.getScreenCTM().inverse());
}

let tipHtml = "";
function showTip(ev, html) {
  const tip = document.getElementById("tip");
  if (html !== tipHtml) { tipHtml = html; tip.innerHTML = html; }
  tip.style.display = "block";
  const x = ev.clientX + 16 + tip.offsetWidth > innerWidth ? ev.clientX - tip.offsetWidth - 16 : ev.clientX + 16;
  tip.style.left = x + "px";
  tip.style.top = Math.min(ev.clientY + 14, innerHeight - tip.offsetHeight - 8) + "px";
}
function hideTip() { document.getElementById("tip").style.display = "none"; }

function tabs(id, options, state, key, onChange) {
  const box = document.getElementById(id);
  for (const [value, name] of Object.entries(options)) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.dataset.value = value;
    button.classList.toggle("on", value === String(state[key]));
    button.addEventListener("click", () => {
      state[key] = value;
      box.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === button));
      onChange();
    });
    box.appendChild(button);
  }
}

// ---- Illustration parameters: a Wan2.1 VAE latent of 4 video frames at 16 fps (0.25 s), a front ramp of 10 latents, a window of 48 ----
const FPS = 16, FRAMES_PER_LATENT = 4, SEC = FRAMES_PER_LATENT / FPS;
const CHUNK = 10, WINDOW = 48, MINUTE = Math.round(60 / SEC);
const COMMIT_SECONDS = `время потока · 1 коммит = ${fmt(SEC, 2)} с`;
const latents = n => plural(n, "латент", "латента", "латентов");
const commits = n => plural(n, "коммит", "коммита", "коммитов");

// One latent as a column: the hatched top is its noise share σ, the filled bottom its clean part.
function drawLatent(svg, parent, [x, y, w, h], {sigma, tone, key}) {
  if (sigma > 0) {
    sketchRect(svg, parent, [x, y, w, sigma * h], {key: `${key}-noise`, cls: "shape s4", extra: {fillStyle: "hachure", hachureGap: 2.6, hachureAngle: 60, fillWeight: 0.7}});
  }
  if (sigma < 1) sketchRect(svg, parent, [x, y + sigma * h, w, (1 - sigma) * h], {key: `${key}-clean`, cls: `shape ${tone}`});
}

// Runs [from, to) of consecutive indices whose value passes the test.
function runsOf(values, test) {
  const runs = [];
  values.forEach((v, i) => {
    if (!test(v)) return;
    const last = runs[runs.length - 1];
    if (last && last[1] === i) last[1] = i + 1;
    else runs.push([i, i + 1]);
  });
  return runs;
}

// Latents the network does not get: one dashed box per run, labelled when there is room.
function drawAbsent(svg, g, levels, x, y, h, key, label = "не на входе сети") {
  for (const [from, to] of runsOf(levels, v => v === null)) {
    const w = x(to) - x(from) - 2;
    sketch(svg, g, roundedRect(x(from) + 1, y, w, h, 4), {key: `${key}-absent-${from}`, tone: "s4", dash: [5, 5], width: 1.1});
    if (w > 130) text(g, x(from) + w / 2 + 1, y + h / 2 + 5, label, {class: "tick", "text-anchor": "middle"});
  }
}

function hoverCells(g, levels, x, y, h, tipOf) {
  levels.forEach((level, i) => {
    const hit = el("rect", {x: x(i), y, width: x(i + 1) - x(i), height: h, class: "hit"}, g);
    hit.addEventListener("mousemove", ev => showTip(ev, tipOf(i, level)));
    hit.addEventListener("mouseleave", hideTip);
  });
}

// ---- 1.1 How models are trained: σ of one random training sample per scheme ----
const TRAIN = {W: 1040, L: 20, R: 20, N: 24, H: 60, rowGap: 134, top: 30};
const TEACHER = {minHistory: 4, chunk: 5};
const TRAIN_SEED = 11;
const trainState = {sample: 0};  // which training sample is shown; sample k is drawn from seed TRAIN_SEED + k

// Deterministic draws, so the page always opens on the same samples.
function mulberry32(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const clamp01 = v => Math.min(1, Math.max(0, v));

// One training sample of each scheme: σ of every latent, null where a latent is not in the network's input.
function trainingSample(rand) {
  const each = f => Array.from({length: TRAIN.N}, (_, i) => f(i));
  const plain = rand();
  const history = TEACHER.minHistory + Math.floor(rand() * (TRAIN.N - TEACHER.chunk - TEACHER.minHistory + 1));
  const chunkSigma = rand();
  // FloodDiffusion draws one t per sample; t places the ramp's front anywhere from the first latent to past the last.
  const front = -1 + rand() * (TRAIN.N + CHUNK);
  const levels = {
    plain: each(() => plain),
    teacher: each(i => i < history ? 0 : i < history + TEACHER.chunk ? chunkSigma : null),
    forcing: each(() => rand()),
    flood: each(i => i > front ? null : clamp01(1 - (front - i) / CHUNK)),
  };
  return {levels, history, front};
}

function floodSpans({front}) {
  const head = Math.floor(front), rampStart = Math.max(0, head - CHUNK + 1);
  const rampEnd = Math.min(TRAIN.N, head + 1), spans = [];
  if (rampStart >= 3) spans.push([0, rampStart, "история из GT"]);
  if (rampEnd - rampStart >= 2) spans.push([rampStart, rampEnd, "лестница"]);
  return spans;
}

const TRAIN_ROWS = [
  {key: "plain", title: "Обычная диффузия", note: "весь ролик на одном уровне шума", spans: () => []},
  {key: "teacher", title: "Teacher forcing", note: "история чистая, следующий кусок в шуме, будущего нет",
    spans: ({history}) => [[0, history, "история из GT"], [history, history + TEACHER.chunk, "следующий кусок"]]},
  {key: "forcing", title: "Diffusion Forcing", note: "у каждого латента свой случайный уровень", spans: () => []},
  {key: "flood", title: "FloodDiffusion", note: "чистая история и лестница у фронта", spans: floodSpans},
];

function trainingTip(i, sigma) {
  if (sigma === null) return `латент ${i} · не на входе сети`;
  const kind = sigma === 0 ? "чистые данные" : sigma === 1 ? "чистый шум" : "данные с шумом";
  return `латент ${i} · σ = ${fmt(sigma, 2)} · ${kind}`;
}

function drawTrainingRow(svg, g, row, levels, spans, y, x) {
  const title = text(g, TRAIN.L, y - 12, row.title, {class: "row-title"});
  text(g, TRAIN.L + title.getComputedTextLength() + 14, y - 12, row.note, {});
  levels.forEach((sigma, i) => {
    if (sigma !== null) drawLatent(svg, g, [x(i) + 1, y, x(i + 1) - x(i) - 2, TRAIN.H], {sigma, tone: "s3", key: `${row.key}-${i}`});
  });
  drawAbsent(svg, g, levels, x, y, TRAIN.H, row.key);
  for (const [from, to, label] of spans) bracket(svg, g, x(from) + 2, x(to) - 2, y + TRAIN.H + 10, label, {key: `${row.key}-${label}`});
  hoverCells(g, levels, x, y, TRAIN.H, trainingTip);
}

function drawTraining() {
  const svg = document.getElementById("training");
  svg.innerHTML = "";
  const {W, L, R, N, rowGap, top} = TRAIN, x = i => L + i * (W - L - R) / N;
  svg.setAttribute("viewBox", `0 0 ${W} ${top + rowGap * TRAIN_ROWS.length - 26}`);
  const g = el("g", {}, svg), sample = trainingSample(mulberry32(TRAIN_SEED + trainState.sample));
  TRAIN_ROWS.forEach((row, r) => drawTrainingRow(svg, g, row, sample.levels[row.key], row.spans(sample), top + r * rowGap, x));
}

// ---- 1.2 How a stream is generated: every latent after a chosen network pass, three inference schemes on one pass counter ----
const GEN = {W: 1040, L: 20, R: 20, N: 40, H: 56, rowGap: 150, top: 30};
// Every scheme gives a latent the same STEPS denoising steps, so the rows differ only in how the steps are scheduled.
const STEPS = CHUNK;
const CLIP = {latents: 30, passes: STEPS};
const CHUNKED = {latents: 5, passes: STEPS};
const genState = {pass: 14, timer: null};
const passesOf = n => plural(n, "проход", "прохода", "проходов");

// σ of latent i after p passes, or null while the latent is not generated yet or lies past the end of the clip.
const GEN_SIGMA = {
  plain: (i, p) => i < CLIP.latents ? 1 - Math.min(p, CLIP.passes) / CLIP.passes : null,
  chunks: (i, p) => {
    const start = Math.floor(i / CHUNKED.latents) * CHUNKED.passes;
    return p > start ? clamp01(1 - (p - start) / CHUNKED.passes) : null;
  },
  // Latent i joins the noisy edge of the ramp on pass i + 1 and loses a CHUNK-th of its noise on every pass.
  flood: (i, p) => p > i ? clamp01(1 - (p - i) / CHUNK) : null,
};

const GEN_ROWS = [
  {key: "plain", title: "Весь ролик сразу", note: `обычная диффузия · ролик из ${CLIP.latents} латентов`, absent: "за пределами ролика"},
  {key: "chunks", title: "Чанк за чанком", note: `teacher forcing · чанки по ${CHUNKED.latents} латентов`, absent: "ещё не начаты"},
  {key: "flood", title: "Лестница", note: `FloodDiffusion · окно из ${CHUNK} латентов, латент выходит каждый проход`, absent: "ещё не начаты"},
];

function genTip(i, sigma, absent) {
  const at = `латент ${i} · ${fmt(i * SEC, 2)} с`;
  if (sigma === null) return `${at} · ${absent}`;
  return sigma === 0 ? `${at} · на выходе` : `${at} · σ = ${fmt(sigma, 2)}, ещё очищается`;
}

function drawGenRow(svg, g, row, y, x) {
  const levels = Array.from({length: GEN.N}, (_, i) => GEN_SIGMA[row.key](i, genState.pass));
  const title = text(g, GEN.L, y - 12, row.title, {class: "row-title"});
  text(g, GEN.L + title.getComputedTextLength() + 14, y - 12, row.note, {});
  levels.forEach((sigma, i) => {
    if (sigma !== null) drawLatent(svg, g, [x(i) + 1, y, x(i + 1) - x(i) - 2, GEN.H], {sigma, tone: "s1", key: `gen-${row.key}-${i}`});
  });
  drawAbsent(svg, g, levels, x, y, GEN.H, `gen-${row.key}`, row.absent);
  const out = levels.filter(sigma => sigma === 0).length;
  if (out) bracket(svg, g, x(0) + 2, x(out) - 2, y + GEN.H + 10, `на выходе ${latents(out)} · ${fmt(out * SEC, 1)} с`, {key: `gen-${row.key}-out`, anchor: "start"});
  else text(g, GEN.L, y + GEN.H + 24, "на выходе пока ничего", {class: "note"});
  hoverCells(g, levels, x, y, GEN.H, (i, sigma) => genTip(i, sigma, row.absent));
}

function drawGen() {
  const svg = document.getElementById("gen");
  svg.innerHTML = "";
  const {W, L, R, N, rowGap, top} = GEN, x = i => L + i * (W - L - R) / N;
  svg.setAttribute("viewBox", `0 0 ${W} ${top + rowGap * GEN_ROWS.length - 46}`);
  const g = el("g", {}, svg);
  GEN_ROWS.forEach((row, r) => drawGenRow(svg, g, row, top + r * rowGap, x));
  const p = genState.pass;
  document.getElementById("gen-readout").textContent = p ? `после прохода ${p}` : "до первого прохода";
}

// ---- KV cache: chunk-by-chunk generation as an attention matrix, rows ask (Q), columns are looked at (K, V) ----
const KV = {W: 1040, chunk: 3, chunks: 4, cell: 26, gap: 6, glyph: 34, tag: 16, mx: 170, my: 150, panel: 600};
const KV_N = KV.chunk * KV.chunks;
const KV_SIGMA_NOW = 0.55;   // the chunk being generated, halfway through its denoising
const KV_MODES = {none: "без кэша", cache: "с KV-кэшем"};
const KV_CHUNKS = Object.fromEntries(Array.from({length: KV.chunks}, (_, c) => [String(c + 1), `чанк ${c + 1}`]));
const kvState = {mode: "cache", chunk: "3"};
const chunkOf = i => Math.floor(i / KV.chunk);
const kvPos = i => i * KV.cell + chunkOf(i) * KV.gap;

// Block-causal mask: a latent looks at its own chunk and the chunks before it.
const blockCausal = (q, k) => chunkOf(k) <= chunkOf(q);

function kvRoles(now, withCache) {
  return Array.from({length: KV_N}, (_, i) => {
    const c = chunkOf(i);
    if (c > now) return {kind: "future", sigma: null};
    if (c === now) return {kind: "now", sigma: KV_SIGMA_NOW, computed: true};
    return {kind: "history", sigma: 0, computed: !withCache};
  });
}

const KV_TIP = {
  future: "ещё не сгенерирован",
  now: "текущий чанк: сеть считает Q, K и V на каждом проходе",
  history: "история",
};

// A small Q, K or V square: orange when the network computes it on this pass, green when it comes from the cache,
// an empty outline when the network does not compute it at all.
function kvTag(svg, g, [x, y, w, h], name, state, key) {
  if (state === "skip") {
    el("rect", {x, y, width: w, height: h, rx: 3, class: "gridline", fill: "none"}, g);
  } else {
    sketchRect(svg, g, [x, y, w, h], {key, cls: `shape ${state === "cache" ? "s3" : "s2"}`});
  }
  text(g, x + w / 2, y + h - 4, name, {class: "tick", "text-anchor": "middle"});
}

// Columns: the latent, then its K and V. Rows: the latent, then its Q.
function drawKvHeaders(svg, g, roles, withCache) {
  const {mx, my, cell, glyph, tag} = KV, ky = my - 6 - 2 * tag - 4, gy = ky - 6 - glyph, qx = mx - 6 - tag - 4, gx = qx - 6 - glyph;
  roles.forEach((role, i) => {
    if (role.kind === "future") return;
    const kv = role.kind === "history" && withCache ? "cache" : "fresh";
    drawLatent(svg, g, [mx + kvPos(i) + 2, gy, cell - 4, glyph], {sigma: role.sigma, tone: "s1", key: `kv-col-${i}`});
    kvTag(svg, g, [mx + kvPos(i) + 2, ky, cell - 4, tag], "K", kv, `kv-k-${i}`);
    kvTag(svg, g, [mx + kvPos(i) + 2, ky + tag + 4, cell - 4, tag], "V", kv, `kv-v-${i}`);
    drawLatent(svg, g, [gx, my + kvPos(i) + 2, glyph, cell - 4], {sigma: role.sigma, tone: "s1", key: `kv-row-${i}`});
    kvTag(svg, g, [qx, my + kvPos(i) + 2, tag + 4, cell - 4], "Q", role.computed ? "fresh" : "skip", `kv-q-${i}`);
  });
  text(g, mx, 20, "на кого смотрят: ключи K и значения V →", {class: "tick"});
  text(g, 20, my - 40, "кто смотрит:", {class: "tick"});
  text(g, 20, my - 24, "запросы Q ↓", {class: "tick"});
  drawKvBrackets(svg, g, roles, withCache, gy - 10);
}

function drawKvBrackets(svg, g, roles, withCache, y) {
  const now = roles.findIndex(r => r.kind === "now"), end = now + KV.chunk, x = i => KV.mx + kvPos(i), cell = KV.cell;
  if (withCache && now > 0) {
    bracket(svg, g, x(0) + 2, x(now - 1) + cell - 2, y, "K, V из кэша", {below: false, key: "kv-b-cache"});
    bracket(svg, g, x(now) + 2, x(end - 1) + cell - 2, y, "считаем", {below: false, key: "kv-b-now"});
  } else {
    bracket(svg, g, x(0) + 2, x(end - 1) + cell - 2, y, "считаем все", {below: false, key: "kv-b-all", anchor: now > 0 ? "middle" : "start"});
  }
}

function kvCellTip(q, k, roles, withCache) {
  const from = roles[k].kind === "history" && withCache ? "K и V латента " + k + " из кэша" : "K и V латента " + k + " считаем";
  if (!roles[q].computed) return `строку латента ${q} не считаем: его K и V уже в кэше`;
  return `латент ${q} смотрит на латент ${k} · ${from}`;
}

function drawKvMatrix(svg, g, roles, withCache) {
  const {mx, my, cell} = KV;
  for (let q = 0; q < KV_N; q++) {
    for (let k = 0; k < KV_N; k++) {
      const x = mx + kvPos(k), y = my + kvPos(q);
      const live = roles[q].kind !== "future" && blockCausal(q, k);
      if (live) {
        sketchRect(svg, g, [x + 2, y + 2, cell - 4, cell - 4], {key: `kv-cell-${q}-${k}`, cls: `shape ${roles[q].computed ? "s2" : "s4"}`});
        const hit = el("rect", {x, y, width: cell, height: cell, class: "hit"}, g);
        hit.addEventListener("mousemove", ev => showTip(ev, kvCellTip(q, k, roles, withCache)));
        hit.addEventListener("mouseleave", hideTip);
      } else {
        el("rect", {x: x + 2, y: y + 2, width: cell - 4, height: cell - 4, rx: 3, class: "gridline", fill: "none"}, g);
      }
    }
  }
}

function legendRow(svg, g, x, y, cls, label, key) {
  sketchRect(svg, g, [x, y - 13, 18, 18], {key, cls: `shape ${cls}`});
  text(g, x + 28, y + 1, label, {class: "note"});
}

function drawKvPanel(svg, g, roles, withCache) {
  const x = KV.panel, now = roles.findIndex(r => r.kind === "now");
  const seen = now + KV.chunk, computed = roles.filter(r => r.computed).length;
  text(g, x, KV.my + 6, `генерируем чанк ${chunkOf(now) + 1}`, {class: "row-title"});
  text(g, x, KV.my + 36, `за проход сеть считает ${latents(computed)} из ${seen}`, {class: "note"});
  const cells = roles.reduce((sum, r, q) => sum + (r.computed ? roles.filter((_, k) => blockCausal(q, k)).length : 0), 0);
  text(g, x, KV.my + 60, `клеток внимания: ${cells}`, {class: "note"});
  const ly = KV.my + 112;
  legendRow(svg, g, x, ly, "s2", "считаем на этом проходе", "kv-lg-now");
  if (withCache) {
    legendRow(svg, g, x, ly + 30, "s4", "строки истории: Q не считаем", "kv-lg-hist");
    legendRow(svg, g, x, ly + 60, "s3", "K и V истории берём из кэша", "kv-lg-cache");
  }
  el("rect", {x, y: ly + (withCache ? 77 : 17), width: 18, height: 18, rx: 3, class: "gridline", fill: "none"}, g);
  text(g, x + 28, ly + (withCache ? 91 : 31), "маска запрещает: прошлое не смотрит в будущее", {class: "note"});
  const tail = withCache
    ? "с кэшем работа за проход не растёт с длиной ролика"
    : "без кэша работа за проход растёт с каждым чанком";
  text(g, x, ly + (withCache ? 140 : 80), tail, {class: "note"});
}

function drawKvCache() {
  const svg = document.getElementById("kv");
  svg.innerHTML = "";
  const withCache = kvState.mode === "cache", roles = kvRoles(Number(kvState.chunk) - 1, withCache);
  const g = el("g", {}, svg);
  drawKvHeaders(svg, g, roles, withCache);
  drawKvMatrix(svg, g, roles, withCache);
  const height = KV.my + kvPos(KV_N - 1) + KV.cell + 16;
  drawKvPanel(svg, g, roles, withCache);
  svg.setAttribute("viewBox", `0 0 ${KV.W} ${height}`);
}

// ---- Why the FloodDiffusion ladder cannot be cached: what changed since the previous pass, layer by layer ----
const MASK = {W: 1040, n: 8, history: 4, cell: 24, mx: 104, my: 92, glyph: 30, gx: 470, gw: 64, gh: 30, rowGap: 44, layers: 3};
const MASK_SCHEMES = {causal: "причинная маска (CausVid)", flood: "двунаправленная (FloodDiffusion)"};
const maskState = {scheme: "flood"};

const MASK_SPEC = {
  causal: {
    sigma: i => i < MASK.history ? 0 : KV_SIGMA_NOW,
    sees: (q, k) => k < MASK.history || q >= MASK.history,
    fresh: "текущий чанк",
  },
  flood: {
    sigma: i => i < MASK.history ? 0 : (i - MASK.history + 1) / (MASK.n - MASK.history),
    sees: () => true,
    fresh: "лестница",
  },
};

// changed[l][i]: whether the K and V of latent i on layer l + 1 differ from the previous pass.
// Layer 1 reads only the latent itself; every next layer also reads whatever the latent looked at one layer below.
function maskChanges(spec) {
  const input = Array.from({length: MASK.n}, (_, i) => i >= MASK.history);
  const changed = [input];
  for (let l = 1; l < MASK.layers; l++) {
    const below = changed[l - 1];
    changed.push(below.map((c, q) => c || below.some((cj, k) => cj && spec.sees(q, k))));
  }
  return changed;
}

function drawMaskMatrix(svg, g, spec, changed) {
  const {mx, my, cell, glyph, n} = MASK;
  text(g, mx, 20, "маска: кто на кого смотрит", {class: "tick"});
  for (let i = 0; i < n; i++) {
    const sigma = spec.sigma(i);
    drawLatent(svg, g, [mx + i * cell + 2, my - glyph - 8, cell - 4, glyph], {sigma, tone: "s1", key: `mask-col-${i}`});
    drawLatent(svg, g, [mx - glyph - 10, my + i * cell + 2, glyph, cell - 4], {sigma, tone: "s1", key: `mask-row-${i}`});
  }
  for (let q = 0; q < n; q++) {
    for (let k = 0; k < n; k++) {
      const x = mx + k * cell, y = my + q * cell;
      if (!spec.sees(q, k)) {
        el("rect", {x: x + 2, y: y + 2, width: cell - 4, height: cell - 4, rx: 3, class: "gridline", fill: "none"}, g);
        continue;
      }
      const leak = q < MASK.history && changed[0][k];
      sketchRect(svg, g, [x + 2, y + 2, cell - 4, cell - 4], {key: `mask-cell-${q}-${k}`, cls: `shape ${leak ? "s2" : "s4"}`});
      const hit = el("rect", {x, y, width: cell, height: cell, class: "hit"}, g);
      const tip = leak ? `история (латент ${q}) смотрит на латент ${k}, а он меняется каждый проход` : `латент ${q} смотрит на латент ${k}`;
      hit.addEventListener("mousemove", ev => showTip(ev, tip));
      hit.addEventListener("mouseleave", hideTip);
    }
  }
  const by = my + n * cell + 12;
  bracket(svg, g, mx + 2, mx + MASK.history * cell - 2, by, "история", {key: "mask-b-hist"});
  bracket(svg, g, mx + MASK.history * cell + 2, mx + n * cell - 2, by, spec.fresh, {key: `mask-b-${maskState.scheme}`});
}

const maskLayerY = l => MASK.my + (MASK.layers - 1 - l) * (MASK.gh + MASK.rowGap);

// The arrows into history latent 1 on layer 2: from everything it looked at on layer 1.
function drawMaskArrows(svg, g, spec, changed) {
  const {gx, gw, gh} = MASK, q = 1, top = maskLayerY(1) + gh, bottom = maskLayerY(0);
  for (let k = 0; k < MASK.n; k++) {
    if (!spec.sees(q, k)) continue;
    const sx = gx + k * gw + gw / 2, ex = gx + q * gw + gw / 2;
    sketch(svg, g, `M${sx},${bottom} L${ex + (sx - ex) * 0.15},${top}`, {key: `mask-arrow-${maskState.scheme}-${k}`, width: 1.2, tone: changed[0][k] ? "s2" : "ink-2", roughness: 0.4});
  }
}

function drawMaskLayers(svg, g, spec, changed) {
  const {gx, gw, gh, n, layers} = MASK;
  text(g, gx, 20, "K и V на слоях: что изменилось с прошлого прохода", {class: "tick"});
  for (let l = 0; l < layers; l++) {
    const y = maskLayerY(l);
    text(g, gx - 12, y + gh / 2 + 5, `слой ${l + 1}`, {class: "tick", "text-anchor": "end"});
    for (let i = 0; i < n; i++) {
      const c = changed[l][i];
      sketchRect(svg, g, [gx + i * gw + 4, y, gw - 8, gh], {key: `mask-kv-${l}-${i}`, cls: `shape ${c ? "s2" : "s3"}`});
      text(g, gx + i * gw + gw / 2, y + gh / 2 + 5, "K, V", {class: "tick", "text-anchor": "middle"});
      const hit = el("rect", {x: gx + i * gw, y, width: gw, height: gh, class: "hit"}, g);
      const tip = `латент ${i}, слой ${l + 1} · ${c ? "K и V изменились: считаем заново" : "K и V те же: можно взять из кэша"}`;
      hit.addEventListener("mousemove", ev => showTip(ev, tip));
      hit.addEventListener("mouseleave", hideTip);
    }
  }
  const iy = maskLayerY(0) + gh + 14;
  for (let i = 0; i < n; i++) {
    drawLatent(svg, g, [gx + i * gw + 4, iy, gw - 8, 40], {sigma: spec.sigma(i), tone: "s1", key: `mask-in-${i}`});
  }
  text(g, gx - 12, iy + 25, "вход", {class: "tick", "text-anchor": "end"});
  return iy + 40;
}

function drawMaskSummary(g, changed, y) {
  const {history, layers} = MASK;
  const cachedRows = changed.map(row => row.slice(0, history).every(c => !c));
  const n = cachedRows.filter(Boolean).length;
  const note = n === layers
    ? "история не меняется ни на одном слое: её K и V считаем один раз и кладём в кэш"
    : `K и V истории не меняются только на слое 1, дальше — каждый проход: окно пересчитываем целиком`;
  text(g, 20, y + 30, note, {class: "note"});
}

function drawMask() {
  const svg = document.getElementById("mask");
  svg.innerHTML = "";
  const spec = MASK_SPEC[maskState.scheme], changed = maskChanges(spec);
  const g = el("g", {}, svg);
  drawMaskMatrix(svg, g, spec, changed);
  drawMaskArrows(svg, g, spec, changed);
  const bottom = drawMaskLayers(svg, g, spec, changed);
  drawMaskSummary(g, changed, bottom);
  svg.setAttribute("viewBox", `0 0 ${MASK.W} ${bottom + 46}`);
}

// A slider with a play button: playing steps state[key] up to the slider's maximum and stops there.
function playback(sliderId, buttonId, state, key, draw, interval) {
  const slider = document.getElementById(sliderId), button = document.getElementById(buttonId);
  const stop = () => { clearInterval(state.timer); state.timer = null; button.textContent = "▶ прогнать"; };
  const show = value => { state[key] = value; slider.value = value; draw(); };
  slider.addEventListener("input", () => { stop(); show(Number(slider.value)); });
  button.addEventListener("click", () => {
    if (state.timer) return stop();
    if (state[key] >= Number(slider.max)) show(Number(slider.min));
    button.textContent = "❚❚ пауза";
    state.timer = setInterval(() => {
      show(state[key] + 1);
      if (state[key] >= Number(slider.max)) stop();
    }, interval);
  });
  return stop;
}

function setupTraining() {
  document.getElementById("next-sample").addEventListener("click", () => {
    trainState.sample += 1;
    drawTraining();
  });
}

function setupGen() {
  playback("gen-pass", "play-gen", genState, "pass", drawGen, 300);
}

// ---- Exposure bias: one window of the diagonal scheme, clean history and a ramp of CHUNK latents ----
const BIAS = {W: 1040, L: 20, R: 20, H: 52, rowA: 44, rowB: 206, history: WINDOW - CHUNK, height: 300};
// σ of the window's latents: the same in a training sample and on a stream pass.
const biasSigma = i => i < BIAS.history ? 0 : (i - BIAS.history + 1) / CHUNK;
// Illustration only: the error of a history latent grows with how late it was committed.
const biasError = i => 0.06 + 0.5 * i / (BIAS.history - 1);

function drawBiasRow(svg, g, {y, tone, key, withError, tipOf}, x, cw) {
  for (let i = 0; i < WINDOW; i++) {
    const box = [x(i) + 1, y, cw - 2, BIAS.H];
    drawLatent(svg, g, box, {sigma: biasSigma(i), tone, key: `${key}-${i}`});
    if (withError && i < BIAS.history) {
      const h = biasError(i) * BIAS.H;
      sketchRect(svg, g, [box[0], y + BIAS.H - h, box[2], h], {key: `${key}-err-${i}`, cls: "shape s2"});
    }
    const hit = el("rect", {x: x(i), y, width: cw, height: BIAS.H, class: "hit"}, g);
    hit.addEventListener("mousemove", ev => showTip(ev, tipOf(i)));
    hit.addEventListener("mouseleave", hideTip);
  }
}

function drawBias() {
  const svg = document.getElementById("bias");
  svg.innerHTML = "";
  const {W, L, R, H, rowA, rowB, history, height} = BIAS, cw = (W - L - R) / WINDOW, x = i => L + i * cw;
  svg.setAttribute("viewBox", `0 0 ${W} ${height}`);
  const g = el("g", {}, svg);
  const place = i => `латент ${i + 1} из ${WINDOW} в окне`;

  text(g, L, rowA - 16, "Обучение: история из GT", {class: "row-title"});
  drawBiasRow(svg, g, {
    y: rowA, tone: "s3", key: "train", withError: false,
    tipOf: i => i < history ? `${place(i)} · данные (GT) · σ = 0` : `${place(i)} · GT с шумом σ = ${fmt(biasSigma(i), 1)} · на нём лосс`,
  }, x, cw);
  bracket(svg, g, x(0) + 1, x(history) - 3, rowA + H + 12, "история из данных, без ошибок", {key: "train-history"});
  bracket(svg, g, x(history) + 3, x(WINDOW) - 1, rowA + H + 12, "лосс против GT", {key: "train-tail"});

  text(g, L, rowB - 16, "Генерация", {class: "row-title"});
  drawBiasRow(svg, g, {
    y: rowB, tone: "s1", key: "gen", withError: true,
    tipOf: i => i < history ? `${place(i)} · свой закоммиченный латент · ошибка ${fmt(biasError(i), 2)}, иллюстрация`
      : `${place(i)} · свой недочищенный латент · σ = ${fmt(biasSigma(i), 1)}`,
  }, x, cw);
  bracket(svg, g, x(0) + 1, x(history) - 3, rowB + H + 12, "своя история: оранжевое — накопленная ошибка", {key: "gen-history"});
  bracket(svg, g, x(history) + 3, x(WINDOW) - 1, rowB + H + 12, "лестница тоже своя", {key: "gen-tail"});

  const from = history - 12, cx = (x(from) + x(history)) / 2;
  sketchEllipse(svg, g, [cx, rowB + H / 2, x(history) - x(from) + 26, H + 18], {key: "gen-circle", tone: "s2", width: 1.8});
  const note = text(g, x(8), rowB - 16, "истории с ошибками при обучении не было", {class: "note"});
  const noteEnd = x(8) + note.getComputedTextLength() + 8;
  arrow(svg, g, [noteEnd, rowB - 21], [cx - 50, rowB - 34], [cx - 30, rowB - 10], "gen-arrow");
}

// ---- Error model ----
const errorAt = (a, k) => Math.abs(1 - a) < 1e-9 ? k : (1 - a ** k) / (1 - a);
const texFixed = (v, digits) => fmt(v, digits).replace(",", "{,}");
const A_PRESETS = {"0.90": "0,90", "0.98": "0,98", "1.00": "1,00", "1.01": "1,01"};
const modelState = {a: 0.98};
// The cobweb zooms on the first commits: near a = 1 a ceiling far away would squeeze the staircase into a line.
const SHOWN_COMMITS = 12;
function cobwebSpan(a) {
  const reached = errorAt(a, SHOWN_COMMITS), ceiling = a < 1 ? 1 / (1 - a) : Infinity;
  return ceiling <= 1.6 * reached ? ceiling * 1.2 : reached * 1.25;
}

function drawSquareGrid(g, span, px, py, {x0, y0, size}) {
  for (const v of ticks(span)) {
    el("line", {x1: px(v), x2: px(v), y1: y0, y2: y0 + size, class: "gridline"}, g);
    el("line", {x1: x0, x2: x0 + size, y1: py(v), y2: py(v), class: "gridline"}, g);
    text(g, px(v), y0 + size + 17, tickLabel(v), {class: "tick", "text-anchor": "middle"});
    text(g, x0 - 8, py(v) + 4, tickLabel(v), {class: "tick", "text-anchor": "end"});
  }
  el("line", {x1: x0, x2: x0 + size, y1: y0 + size, y2: y0 + size, class: "axisline"}, g);
  el("line", {x1: x0, x2: x0, y1: y0, y2: y0 + size, class: "axisline"}, g);
}

function drawCobwebNotes(svg, g, a, span, px, py, {x0, y0}) {
  sketchEllipse(svg, g, [px(0), py(1), 24, 24], {key: "tf-point", tone: "s3", width: 1.8});
  text(g, x0 + 22, y0 + 26, "обучение видит", {class: "note"});
  richNote(g, x0 + 22, y0 + 46, ["только точку", {tex: "e_k = 0", plain: "e = 0"}]);
  arrow(svg, g, [x0 + 34, y0 + 56], [x0 + 14, (y0 + 56 + py(1)) / 2], [px(0) + 5, py(1) - 15], "tf-arrow");

  const sx = px(span * 0.47), sy = py(span * 0.11), onLine = span * 0.3;
  richNote(g, sx, sy, ["наклон линии", {tex: "= a", plain: "= a"}]);
  text(g, sx, sy + 20, "обучение наклон не видит", {class: "note"});
  arrow(svg, g, [sx - 6, sy - 16], [px(onLine) + 30, sy - 30], [px(onLine) + 5, py(a * onLine + 1) + 9], "slope-arrow");

  const nx = px(span * 0.47), ny = py(span * 0.36);
  if (a < 1) {
    const fixed = 1 / (1 - a), label = `e^{*} = ${texNum(fixed)}\\,b`, plain = `e* = ${big(fixed)} b`;
    if (fixed > span) {
      text(g, nx, ny, "потолок за краем рисунка:", {class: "note"});
      mathLabel(g, nx, ny + 24, label, plain);
      return;
    }
    sketchDot(svg, g, [px(fixed), py(fixed)], {key: "fixed", cls: "dot s2"});
    text(g, px(fixed) + 14, py(fixed) + 26, "потолок", {class: "note"});
    mathLabel(g, px(fixed) + 14, py(fixed) + 48, label, plain);
    return;
  }
  const flat = Math.abs(a - 1) < 1e-9;
  text(g, nx, ny, flat ? "линия параллельна диагонали:" : "линия всюду выше диагонали:", {class: "note"});
  if (flat) richNote(g, nx, ny + 20, ["каждый шаг добавляет", {tex: "b", plain: "b"}]);
  else text(g, nx, ny + 20, "потолка нет, ошибка разгоняется", {class: "note"});
}

function drawCobweb(svg, g, a, box) {
  const {x0, y0, size} = box, span = cobwebSpan(a);
  const px = v => x0 + v / span * size, py = v => y0 + size - v / span * size;
  drawSquareGrid(g, span, px, py, box);
  richNote(g, x0 + size / 2, y0 + size + 42, ["ошибка в истории", {tex: "e_k", plain: "e_k"}], {anchor: "middle"});
  richNote(g, x0, y0 - 16, ["ошибка после шага", {tex: "e_{k+1}", plain: "e_k+1"}]);

  sketch(svg, g, `M${px(0)},${py(0)} L${px(span)},${py(span)}`, {key: "diagonal", tone: "s4", dash: [6, 5]});
  alongLine(g, [px(span * 0.55), py(span * 0.55)], -45, "e_{k+1} = e_k", "e_k+1 = e_k", 22);
  const xEnd = Math.min(span, (span - 1) / a), mid = xEnd * 0.42;
  sketchLine(svg, g, [[px(0), py(1)], [px(xEnd), py(a * xEnd + 1)]], {key: "map", cls: "s2", width: 2.4});
  alongLine(g, [px(mid), py(a * mid + 1)], -Math.atan(a) * 180 / Math.PI, "e_{k+1} = a\\,e_k + b", "e_k+1 = a·e_k + b", -10);

  let e = 0, d = `M${px(0)},${py(0)}`;
  for (let k = 0; k < SHOWN_COMMITS; k++) {
    const next = a * e + 1;
    if (next > span) break;
    d += ` V${py(next)} H${px(next)}`;
    e = next;
  }
  sketch(svg, g, d, {key: `stairs-${a}`, width: 1.2, tone: "ink-2", roughness: 0.4});
  drawCobwebNotes(svg, g, a, span, px, py, box);
}

function drawSecondsAxis(g, sx, y) {
  for (let s = 0; s <= 60; s += 10) {
    el("line", {x1: sx(s / SEC), x2: sx(s / SEC), y1: y, y2: y + 5, class: "axisline"}, g);
    text(g, sx(s / SEC), y + 18, `${s} с`, {class: "tick", "text-anchor": "middle"});
  }
}

function drawValueGrid(g, top, sy, {x0, y0, w, h}) {
  for (const v of ticks(top)) {
    el("line", {x1: x0, x2: x0 + w, y1: sy(v), y2: sy(v), class: "gridline"}, g);
    text(g, x0 - 8, sy(v) + 4, tickLabel(v), {class: "tick", "text-anchor": "end"});
  }
  el("line", {x1: x0, x2: x0 + w, y1: y0 + h, y2: y0 + h, class: "axisline"}, g);
}

// Hover over a time plot: a guide at the commit under the pointer and a tooltip built by tipAt(k).
function hoverCommits(svg, g, {x0, y0, w, h}, tipAt) {
  const guide = el("line", {x1: -99, x2: -99, y1: y0, y2: y0 + h, class: "guide"}, g);
  const hit = el("rect", {x: x0, y: y0, width: w, height: h, class: "hit"}, g);
  hit.addEventListener("mousemove", ev => {
    const k = Math.max(0, Math.min(MINUTE, Math.round((svgPoint(svg, ev).x - x0) / w * MINUTE)));
    const gx = x0 + k / MINUTE * w;
    guide.setAttribute("x1", gx);
    guide.setAttribute("x2", gx);
    showTip(ev, `${commits(k)} · ${fmt(k * SEC, 1)} с<br>${tipAt(k)}`);
  });
  hit.addEventListener("mouseleave", () => { guide.setAttribute("x1", -99); guide.setAttribute("x2", -99); hideTip(); });
}

function drawGrowth(svg, g, a, box) {
  const {x0, y0, w, h} = box, ceiling = a < 1 ? 1 / (1 - a) : null, final = errorAt(a, MINUTE);
  const top = Math.max(final, ceiling ?? 0) * 1.12;
  const sx = k => x0 + k / MINUTE * w, sy = v => y0 + h - v / top * h;
  drawValueGrid(g, top, sy, box);
  drawSecondsAxis(g, sx, y0 + h);
  text(g, x0 + w, y0 + h + 40, COMMIT_SECONDS, {class: "tick", "text-anchor": "end"});
  richNote(g, x0, y0 - 16, ["ошибка", {tex: "e_k", plain: "e_k"}, "в единицах", {tex: "b", plain: "b"}]);

  if (Math.abs(a - 1) > 1e-9) {
    const reach = Math.min(MINUTE, top);
    sketch(svg, g, `M${sx(0)},${sy(0)} L${sx(reach)},${sy(reach)}`, {key: "unit-growth", tone: "s4", dash: [5, 5]});
    if (reach < MINUTE) mathLabel(g, sx(reach) + 6, y0 + 16, "a = 1", "a = 1");
    else mathLabel(g, sx(reach) - 4, sy(reach) - 8, "a = 1", "a = 1", "end");
  }
  if (ceiling) {
    sketch(svg, g, `M${sx(0)},${sy(ceiling)} H${sx(MINUTE)}`, {key: "ceiling", tone: "s2", dash: [8, 6], width: 1.2});
    richNote(g, sx(MINUTE * 0.42), sy(ceiling) - 10, ["потолок", {tex: `b/(1-a) = ${texNum(ceiling)}\\,b`, plain: `${big(ceiling)} b`}]);
  }
  const points = [];
  for (let k = 0; k <= MINUTE; k += 3) points.push([sx(k), sy(errorAt(a, k))]);
  sketchLine(svg, g, points, {key: `growth-${a}`, cls: "s2", width: 2.4});
  richNote(g, x0 + w, sy(final) - (ceiling ? 34 : 12), ["за минуту", {tex: `${texNum(final)}\\,b`, plain: `${big(final)} b`}], {anchor: "end"});
  hoverCommits(svg, g, box, k => `ошибка ${big(errorAt(a, k))} · <i>b</i>`);
}

function drawModel() {
  const svg = document.getElementById("model");
  svg.innerHTML = "";
  svg.setAttribute("viewBox", "0 0 1040 450");
  const g = el("g", {}, svg), a = modelState.a;
  drawCobweb(svg, g, a, {x0: 64, y0: 44, size: 340});
  drawGrowth(svg, g, a, {x0: 560, y0: 44, w: 450, h: 340});
  document.getElementById("a-value").textContent = fmt(a, 3);
}

function setupModel() {
  const slider = document.getElementById("a-slider"), box = document.getElementById("a-presets");
  const mark = () => box.querySelectorAll("button").forEach(b => b.classList.toggle("on", Number(b.dataset.value) === modelState.a));
  tabs("a-presets", A_PRESETS, {a: "0.98"}, "a", () => {
    modelState.a = Number(box.querySelector("button.on").dataset.value);
    slider.value = modelState.a;
    drawModel();
  });
  slider.addEventListener("input", () => { modelState.a = Number(slider.value); mark(); drawModel(); });
}

// ---- Two levers ----
const LEVER_SCENARIOS = {runaway: "a = 1,01: разгон", ceiling: "a = 0,98: потолок"};
const LEVER_BASE = {runaway: 1.01, ceiling: 0.98};
const leverState = {scenario: "runaway"};

// Each lever moves one parameter of the starting model; notes are the extra lines under its end label.
function leverSeries(scenario) {
  const a = LEVER_BASE[scenario], runaway = scenario === "runaway";
  return [
    {key: "base", a, b: 1, cls: "s4", width: 2.6, tip: "как есть", notes: [],
      name: ["как есть:", {tex: `a = ${texFixed(a, 2)},\\ b`, plain: `a = ${fmt(a, 2)}, b`}]},
    {key: "b", a, b: 0.5, cls: "s1", width: 2.2, dash: [8, 5], tip: "<i>b</i> вдвое меньше",
      notes: runaway ? ["та же форма, вдвое ниже:", "разгон остался"] : [],
      name: [{tex: "b", plain: "b"}, "вдвое меньше"]},
    {key: "a", a: a - 0.02, b: 1, cls: "s2", width: 2.2, tip: "<i>a</i> меньше на 0,02",
      notes: runaway ? ["разгон сменился потолком;", "в масштабе графика — у самого дна"] : [],
      name: [{tex: "a", plain: "a"}, "меньше на 0,02:", {tex: texFixed(a - 0.02, 2), plain: fmt(a - 0.02, 2)}]},
  ];
}
const seriesError = (s, k) => s.b * errorAt(s.a, k);
const seriesOutcome = s => s.a < 1
  ? ["потолок", {tex: `${texNum(s.b / (1 - s.a))}\\,b`, plain: `${big(s.b / (1 - s.a))} b`}]
  : ["за минуту", {tex: `${texNum(seriesError(s, MINUTE))}\\,b`, plain: `${big(seriesError(s, MINUTE))} b`}];

// End labels sorted top to bottom and pushed apart so two-line labels never overlap.
function layoutLabels(ys, gap, low, high) {
  const order = ys.map((y, i) => [y, i]).sort((p, q) => p[0] - q[0]), placed = [];
  for (const [y] of order) placed.push(Math.max(y, placed.length ? placed[placed.length - 1] + gap : low));
  const overflow = Math.max(0, placed[placed.length - 1] - high), result = [];
  order.forEach(([, i], j) => { result[i] = placed[j] - overflow; });
  return result;
}

// Note positions are fractions of the minute, so the layout does not depend on the seconds per commit.
function drawLeverNotes(svg, g, scenario, sx, sy, series) {
  const at = f => Math.round(f * MINUTE);
  if (scenario === "runaway") {
    const capped = series[2], k = at(0.9);
    sketchEllipse(svg, g, [sx(k), sy(seriesError(capped, k)), 150, 26], {key: "capped-circle", tone: "s2", width: 1.6});
    return;
  }
  richNote(g, sx(at(0.4)), sy(35), ["оба рычага опускают потолок до", {tex: "25\\,b", plain: "25 b"}]);
  arrow(svg, g, [sx(at(0.693)), sy(35) + 8], [sx(at(0.773)), sy(31)], [sx(at(0.8)), sy(25) - 6], "note-both");
  const noteX = sx(at(0.253));
  richNote(g, noteX, sy(7), ["к потолку меньшее", {tex: "a", plain: "a"}, "выходит вдвое быстрее"]);
  // Aim where the two lower curves are about 34 px apart, so the head lands between them, and come in steeply
  // so the arrow crosses the dashed curve once instead of running along it.
  const k = at(0.12), between = (seriesError(series[1], k) + seriesError(series[2], k)) / 2;
  arrow(svg, g, [noteX - 6, sy(7) - 8], [sx(k) + 12, sy(7) - 4], [sx(k), sy(between)], "note-speed");
}

function drawLevers() {
  const svg = document.getElementById("levers");
  svg.innerHTML = "";
  svg.setAttribute("viewBox", "0 0 1040 400");
  const g = el("g", {}, svg), scenario = leverState.scenario, series = leverSeries(scenario);
  const box = {x0: 64, y0: 40, w: 690, h: 300}, {x0, y0, w, h} = box;
  const finals = series.map(s => seriesError(s, MINUTE)), top = Math.max(...finals) * 1.12;
  const sx = k => x0 + k / MINUTE * w, sy = v => y0 + h - v / top * h;
  drawValueGrid(g, top, sy, box);
  drawSecondsAxis(g, sx, y0 + h);
  richNote(g, x0, y0 - 16, ["ошибка", {tex: "e_k", plain: "e_k"}, "в единицах исходного", {tex: "b", plain: "b"}]);
  text(g, x0 + w, y0 + h + 40, COMMIT_SECONDS, {class: "tick", "text-anchor": "end"});

  for (const s of series) {
    const points = [];
    for (let k = 0; k <= MINUTE; k += 3) points.push([sx(k), sy(seriesError(s, k))]);
    sketchLine(svg, g, points, {key: `lever-${scenario}-${s.key}`, cls: s.cls, width: s.width, dash: s.dash});
  }
  const labelY = layoutLabels(finals.map(sy), 44, y0 + 12, y0 + h - 10);
  series.forEach((s, i) => {
    const ly = labelY[i], lx = x0 + w + 18;
    if (Math.abs(ly - sy(finals[i])) > 6) sketch(svg, g, `M${x0 + w + 3},${sy(finals[i])} L${lx - 4},${ly - 4}`, {key: `leader-${s.key}`, width: 1, tone: s.cls});
    const label = el("g", {class: s.cls}, g);
    richNote(label, lx, ly, s.name);
    richNote(label, lx, ly + 20, seriesOutcome(s), {cls: "tick"});
    s.notes.forEach((line, j) => text(label, lx, ly + 38 + 17 * j, line, {class: "tick"}));
  });
  drawLeverNotes(svg, g, scenario, sx, sy, series);
  hoverCommits(svg, g, box, k => series.map(s => `${s.tip}: ${big(seriesError(s, k))} · <i>b</i>`).join("<br>"));
}
