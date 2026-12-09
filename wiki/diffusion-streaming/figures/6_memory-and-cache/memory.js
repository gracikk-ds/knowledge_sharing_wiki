// Figures of the note "memory-and-cache": what the KV cache holds on a long run, RoPE indices of a sink, FramePack budgets.
// Shared helpers (el, text, sketch, sketchRect, drawLatent, bracket, arrow, tabs, playback, showTip, fmt, plural...) come from figures.js.
// Every name here starts with MEM / mem so it cannot clash with figures.js, which shares the global scope.

// ---- Series scale: a Wan2.1 latent is 4 frames at 16 fps; Self Forcing commits chunks of 3 latents ----
const MEM_SEC = 0.25;
const MEM_CHUNK = 3;
const MEM_RUN = 240;                // 60 s of latents
const MEM_TOKENS = 1560;            // 832×480 → latent 104×60 → patch 2×2 → 52×30 tokens
const MEM_SINK = 3;                 // one chunk, as in Rolling Forcing and LongLive
const MEM_TEACHER = 21;             // the teacher's 5 s clip; distances 0..20 are the trained ones
const memLatents = n => plural(n, "латент", "латента", "латентов");
const memSeconds = i => `${fmt(i * MEM_SEC, 2)} с`;
const memThousands = v => `${fmt(v / 1000, v >= 10000 ? 0 : 1)} тыс.`;

// RELIC keeps old latents at 1×, 2× or 4× lower spatial resolution, cycling through this schedule (factor per side).
const MEM_RELIC_SCHEDULE = [1, 4, 2, 4, 4, 4, 2, 4, 4, 2, 4, 4, 4, 2, 4, 4, 2, 4];
const memRelicFactor = i => MEM_RELIC_SCHEDULE[i % MEM_RELIC_SCHEDULE.length];

// Illustration: the house is in view at 10–14 s, the camera turns away and comes back at 40–44 s.
const MEM_HOUSE = [[40, 56], [160, 176]];
const memHasHouse = i => MEM_HOUSE.some(([a, b]) => i >= a && i < b);
const memFirstVisit = i => i >= MEM_HOUSE[0][0] && i < MEM_HOUSE[0][1];
const MEM_RETURN = MEM_HOUSE[1];

// A small hand-drawn house; variant "a" is the facade seen first, "b" a facade the model makes up anew.
function memHouse(svg, g, [x, y], size, variant, key, tone = "s2") {
  const w = size, h = size * 0.62, top = y - h;
  if (variant === "a") {
    sketch(svg, g, `M${x},${y} V${top} H${x + w} V${y} Z`, {key: `${key}-body`, tone, width: 1.4});
    sketch(svg, g, `M${x - w * 0.08},${top} L${x + w / 2},${top - w * 0.42} L${x + w * 1.08},${top}`, {key: `${key}-roof`, tone, width: 1.4});
    sketch(svg, g, `M${x + w * 0.42},${y} V${y - h * 0.55} H${x + w * 0.6} V${y}`, {key: `${key}-door`, tone, width: 1.2});
  } else {
    sketch(svg, g, `M${x},${y} V${top - h * 0.3} H${x + w} V${y} Z`, {key: `${key}-body`, tone, width: 1.4});
    sketch(svg, g, `M${x - w * 0.05},${top - h * 0.3} H${x + w * 1.05}`, {key: `${key}-roof`, tone, width: 1.4});
    for (const fx of [0.18, 0.6]) {
      sketch(svg, g, `M${x + w * fx},${top + h * 0.05} h${w * 0.22} v${h * 0.3} h${-w * 0.22} Z`, {key: `${key}-win-${fx}`, tone, width: 1.1});
    }
  }
}

// ---- Figure 1: what the KV cache holds at each moment of a minute-long run ----
const MEM_POLICIES = {
  window: "скользящее окно",
  sink: "окно + sink",
  memory: "окно + sink + сжатая память",
};
const memWindowState = {chunk: 55, policy: "sink", timer: null};
const MEM_STATUS = {
  sink: {cls: "s3", name: "в sink: держится всю генерацию"},
  window: {cls: "s1", name: "в окне KV-cache"},
  memory: {cls: "s2", name: "в сжатой памяти"},
  current: {cls: "s1", name: "текущий чанк: сеть его очищает"},
  forgotten: {cls: "s4", name: "вытеснен из кэша: сеть его больше не видит"},
};

// Where latent i is while chunk c (1-based) is being denoised; null for latents not generated yet.
function memStatus(i, c, policy) {
  const start = MEM_CHUNK * (c - 1);
  if (i >= start + MEM_CHUNK) return null;
  if (i >= start) return "current";
  const budget = 18;  // 6 chunks of history, the Self Forcing budget as reported by Rolling Sink; a sink takes one of them
  if (policy === "window") return i >= start - budget ? "window" : "forgotten";
  if (i < MEM_SINK) return "sink";
  if (i >= start - (budget - MEM_SINK)) return "window";
  return policy === "memory" ? "memory" : "forgotten";
}

function memCacheTokens(statuses) {
  let full = 0, compressed = 0;
  statuses.forEach((s, i) => {
    if (s === "sink" || s === "window") full += MEM_TOKENS;
    if (s === "memory") compressed += MEM_TOKENS / memRelicFactor(i) ** 2;
  });
  return {full, compressed};
}

function memStatusTip(i, s) {
  const at = `латент ${i} · ${memSeconds(i)}${memHasHouse(i) ? " · в кадре дом" : ""}`;
  if (s === null) return `${at} · ещё не сгенерирован`;
  const factor = memRelicFactor(i);
  const extra = s !== "memory" ? ""
    : factor === 1 ? ` · без сжатия, ${MEM_TOKENS} токенов`
    : ` · разрешение ниже в ${factor} раза по стороне, ${fmt(MEM_TOKENS / factor ** 2, 0)} токенов`;
  return `${at} · ${MEM_STATUS[s].name}${extra}`;
}

const MEM_STRIP = {L: 20, R: 20, W: 1040, y: 74, h: 24};

function memDrawStrip(svg, g, statuses, c) {
  const {L, R, W, y, h} = MEM_STRIP, cw = (W - L - R) / MEM_RUN, x = i => L + i * cw;
  text(g, L, 22, "Поток за минуту: 240 латентов", {class: "row-title"});
  const groups = {};
  for (const [key, {cls}] of Object.entries(MEM_STATUS)) {
    groups[key] = el("g", {class: `shape ${cls}`, ...(key === "forgotten" && {opacity: 0.45})}, g);
  }
  statuses.forEach((s, i) => {
    if (s) el("rect", {x: x(i) + 0.3, y, width: cw - 0.6, height: h, "stroke-width": 0.5}, groups[s]);
  });
  el("line", {x1: L, x2: W - R, y1: y + h + 0.5, y2: y + h + 0.5, class: "axisline"}, g);
  for (let sec = 0; sec <= 60; sec += 10) {
    el("line", {x1: x(sec / MEM_SEC), x2: x(sec / MEM_SEC), y1: y + h, y2: y + h + 5, class: "axisline"}, g);
    text(g, x(sec / MEM_SEC), y + h + 19, `${sec} с`, {class: "tick", "text-anchor": "middle"});
  }
  MEM_HOUSE.forEach(([a, b], k) => {
    memHouse(svg, g, [x(a) + 3, y - 10], 18, "a", `strip-house-${k}`);
    text(g, x(b) + 4, y - 12, k ? "камера вернулась к дому" : "дом в кадре", {class: "tick"});
  });
  const cx = x(MEM_CHUNK * (c - 1) + 1.5);
  sketch(svg, g, `M${cx},${y + h + 26} L${cx - 6},${y + h + 36} L${cx + 6},${y + h + 36} Z`, {key: "strip-now", tone: "accent", width: 1.4});
  statuses.forEach((s, i) => {
    const hit = el("rect", {x: x(i), y: y - 4, width: cw, height: h + 8, class: "hit"}, g);
    hit.addEventListener("mousemove", ev => showTip(ev, memStatusTip(i, s)));
    hit.addEventListener("mouseleave", hideTip);
  });
}

// One big cell per latent the network attends to; latents with the house carry a small house on top.
function memCacheCell(svg, g, i, s, [x, y, w, h]) {
  drawLatent(svg, g, [x, y, w, h], {sigma: s === "current" ? 0.6 : 0, tone: MEM_STATUS[s].cls, key: `cell-${i}`});
  if (memHasHouse(i)) memHouse(svg, g, [x + w * 0.25, y + h - 6], w * 0.5, "a", `cell-house-${i}`, "ink");
  text(g, x + w / 2, y + h + 14, fmt(i * MEM_SEC, 1), {class: "tick", "text-anchor": "middle"});
  const hit = el("rect", {x, y, width: w, height: h, class: "hit"}, g);
  hit.addEventListener("mousemove", ev => showTip(ev, memStatusTip(i, s)));
  hit.addEventListener("mouseleave", hideTip);
}

function memDrawCache(svg, g, statuses, top) {
  text(g, 20, top - 20, "Что видит сеть, пока очищает текущий чанк", {class: "row-title"});
  const cw = 34, h = 58, gap = 18, y = top;
  let cursor = 20;
  const indices = kind => statuses.map((s, i) => s === kind ? i : -1).filter(i => i >= 0);
  const block = (kind, label) => {
    const ids = indices(kind);
    if (!ids.length) return;
    const from = cursor;
    ids.forEach(i => { memCacheCell(svg, g, i, kind, [cursor + 1, y, cw - 2, h]); cursor += cw; });
    bracket(svg, g, from + 2, cursor - 2, y + h + 26, label(ids), {key: `bracket-${kind}`, anchor: ids.length < 4 ? "start" : "middle"});
    cursor += gap;
  };
  block("sink", () => "sink");
  const memoryIds = indices("memory");
  if (memoryIds.length) {
    const w = 170, tokens = memCacheTokens(statuses).compressed;
    sketchRect(svg, g, [cursor, y, w, h], {key: "memory-block", cls: "shape s2", extra: {fillStyle: "cross-hatch", hachureGap: 5}});
    text(g, cursor + 8, y + 22, memLatents(memoryIds.length), {class: "note"});
    text(g, cursor + 8, y + 44, `≈ ${memThousands(tokens)} токенов`, {class: "note"});
    const houses = memoryIds.filter(memHasHouse).length;
    if (houses) memHouse(svg, g, [cursor + w - 34, y + h - 8], 24, "a", "memory-house", "ink");
    bracket(svg, g, cursor + 2, cursor + w - 2, y + h + 26, "сжатая память", {key: "bracket-memory"});
    cursor += w + gap;
  }
  block("window", ids => `окно: ${memLatents(ids.length)}, ${fmt(ids.length * MEM_SEC, 2)} с`);
  block("current", () => "текущий чанк");
}

// The verdict when the camera comes back: is the house still somewhere in the cache?
function memDrawVerdict(svg, g, statuses, c, top) {
  const start = MEM_CHUNK * (c - 1);
  const kept = statuses.filter((s, i) => memFirstVisit(i) && (s === "sink" || s === "window" || s === "memory")).length;
  const forgotten = statuses.filter(s => s === "forgotten").length;
  const {full, compressed} = memCacheTokens(statuses);
  text(g, 20, top, `В кэше ${fmt((full + compressed) / 1000, 1)} тыс. токенов; вытеснено ${memLatents(forgotten)} (${fmt(forgotten * MEM_SEC, 2)} с истории).`, {class: "note"});
  const houseNote = kept ? `Латентов с домом с 10–14 с в кэше: ${kept}.` : "Ни одного латента с домом с 10–14 с в кэше нет.";
  text(g, 20, top + 24, houseNote, {class: "note"});

  const y = top + 96, x0 = 640;
  memHouse(svg, g, [x0, y], 52, "a", "verdict-a");
  text(g, x0 + 26, y + 22, "фасад на 10–14 с", {class: "tick", "text-anchor": "middle"});
  if (start < MEM_RETURN[0]) {
    text(g, 20, top + 48, "Камера вернётся к дому на 40-й секунде.", {class: "note"});
    return;
  }
  arrow(svg, g, [x0 + 70, y - 20], [x0 + 110, y - 44], [x0 + 150, y - 20], "verdict-arrow");
  memHouse(svg, g, [x0 + 170, y], 52, kept ? "a" : "b", "verdict-b", kept ? "s2" : "s4");
  if (!kept) text(g, x0 + 232, y - 20, "?", {class: "row-title"});
  const verdict = kept ? "Дом в кэше: модели есть что повторить." : "Дома в кэше нет: фасад модель придумывает заново.";
  text(g, x0 + 196, y + 22, start < MEM_RETURN[1] ? "что модель рисует сейчас" : "что модель нарисовала на 40 с", {class: "tick", "text-anchor": "middle"});
  text(g, 20, top + 48, verdict, {class: "note"});
}

function drawMemoryWindow() {
  const svg = document.getElementById("memory-window");
  svg.innerHTML = "";
  svg.setAttribute("viewBox", "0 0 1040 470");
  const g = el("g", {}, svg), {chunk, policy} = memWindowState;
  const statuses = Array.from({length: MEM_RUN}, (_, i) => memStatus(i, chunk, policy));
  memDrawStrip(svg, g, statuses, chunk);
  memDrawCache(svg, g, statuses, 196);
  memDrawVerdict(svg, g, statuses, chunk, 340);
  const start = MEM_CHUNK * (chunk - 1);
  document.getElementById("memory-window-readout").textContent = `чанк ${chunk} · латенты ${start}–${start + 2} · ${fmt(start * MEM_SEC, 2)} с`;
}

function setupMemoryWindow() {
  tabs("memory-window-policy", MEM_POLICIES, memWindowState, "policy", drawMemoryWindow);
  playback("memory-window-chunk", "memory-window-play", memWindowState, "chunk", drawMemoryWindow, 120);
}

// ---- Figure 2: RoPE indices of a sink while the window slides ----
// Illustration config: a 3-latent sink, 15 latents of recent history and a 3-latent chunk, 21 in all like the teacher.
const MEM_ROPE = {W: 1040, L: 20, R: 20, rowGap: 170, top: 46, h: 40, recent: 15};
const memRopeState = {chunk: 30, timer: null};
const MEM_ROPE_ROWS = [
  {key: "fixed", title: "Sink с исходными индексами", note: "индексы sink навсегда 0, 1, 2"},
  {key: "shifted", title: "Sink с переиндексацией", note: "перед каждым шагом sink получает индексы сразу перед окном"},
];
const MEM_ROLE = {sink: "s3", recent: "s1", current: "s2"};
const MEM_ROLE_NAME = {sink: "sink", recent: "окно", current: "текущий чанк"};

// Latents the network attends to at chunk c, with the RoPE index each one gets in a row.
function memRopeCells(c, rowKey) {
  const start = MEM_CHUNK * (c - 1), cells = [];
  for (let i = start; i < start + MEM_CHUNK; i++) cells.push({latent: i, index: i, role: "current"});
  const recentFrom = Math.max(MEM_SINK, start - MEM_ROPE.recent);
  for (let i = recentFrom; i < start; i++) cells.push({latent: i, index: i, role: "recent"});
  const shift = rowKey === "shifted" ? recentFrom - MEM_SINK : 0;
  for (let i = 0; i < Math.min(MEM_SINK, start); i++) cells.push({latent: i, index: i + shift, role: "sink"});
  return cells;
}

function memRopeRow(svg, g, row, c, y, x, cw) {
  // The title sits higher than the band label below it, so the two lines never touch.
  const title = text(g, MEM_ROPE.L, y - 28, row.title, {class: "row-title"});
  text(g, MEM_ROPE.L + title.getComputedTextLength() + 14, y - 28, row.note, {});
  const cells = memRopeCells(c, row.key), end = MEM_CHUNK * c - 1;
  const bandFrom = x(Math.max(0, end - (MEM_TEACHER - 1)));
  el("rect", {x: bandFrom, y: y - 6, width: x(end + 1) - bandFrom, height: MEM_ROPE.h + 12, rx: 6, style: "fill: var(--accent-soft)", opacity: 0.55}, g);
  // Anchored at the band's right edge, but never so far left that the label leaves the chart.
  text(g, Math.max(x(end + 1), MEM_ROPE.L + 240), y - 10, "дистанции, которые видел учитель: 0–20", {class: "tick", "text-anchor": "end"});
  for (const cell of cells) {
    const w = Math.max(cw - 1, 1.2);
    sketchRect(svg, g, [x(cell.index) + 0.5, y, w, MEM_ROPE.h], {key: `${row.key}-${cell.latent}`, cls: `shape ${MEM_ROLE[cell.role]}`});
    const hit = el("rect", {x: x(cell.index), y, width: cw, height: MEM_ROPE.h, class: "hit"}, g);
    const tip = `латент ${cell.latent} (${memSeconds(cell.latent)}) · ${MEM_ROLE_NAME[cell.role]} · индекс RoPE ${cell.index} · дистанция до конца чанка ${end - cell.index}`;
    hit.addEventListener("mousemove", ev => showTip(ev, tip));
    hit.addEventListener("mouseleave", hideTip);
  }
  const sinkCells = cells.filter(cell => cell.role === "sink");
  if (!sinkCells.length) return;
  const far = Math.min(...sinkCells.map(cell => cell.index)), distance = end - far, out = distance > MEM_TEACHER - 1;
  bracket(svg, g, x(far) + 1, x(end + 1) - 1, y + MEM_ROPE.h + 40, `от sink до конца чанка ${memLatents(distance)}${out ? " — учитель таких дистанций не видел" : ""}`,
    {key: `${row.key}-distance-${out}`, anchor: x(far) < 300 ? "start" : "end"});
  if (row.key === "shifted" && far > 0) {
    for (let i = 0; i < MEM_SINK; i++) sketch(svg, g, `M${x(i)},${y} h${Math.max(cw - 1, 3)} v${MEM_ROPE.h} h${-Math.max(cw - 1, 3)} Z`, {key: `ghost-${i}`, tone: "s3", dash: [3, 3], width: 1});
    text(g, x(0), y + MEM_ROPE.h + 76, "пунктир — исходные места sink", {class: "tick"});
    const sx = x(MEM_SINK) + 6, ex = x(far) - 4, mid = (sx + ex) / 2;
    if (ex - sx > 40) arrow(svg, g, [sx, y + 8], [mid, y - 30], [ex, y + 8], `shift-arrow-${c > 40}`);
  }
}

function drawMemoryRope() {
  const svg = document.getElementById("memory-rope");
  svg.innerHTML = "";
  const {W, L, R, rowGap, top} = MEM_ROPE, c = memRopeState.chunk;
  svg.setAttribute("viewBox", `0 0 ${W} ${top + rowGap * MEM_ROPE_ROWS.length + 10}`);
  const span = Math.max(MEM_TEACHER + 3, MEM_CHUNK * c + 1), cw = (W - L - R) / span, x = i => L + i * cw;
  const g = el("g", {}, svg);
  MEM_ROPE_ROWS.forEach((row, r) => {
    const y = top + 14 + r * rowGap, axisY = y + MEM_ROPE.h + 6;
    el("line", {x1: L, x2: W - R, y1: axisY, y2: axisY, class: "axisline"}, g);
    for (const v of ticks(span - 1)) {
      el("line", {x1: x(v) + cw / 2, x2: x(v) + cw / 2, y1: axisY, y2: axisY + 4, class: "axisline"}, g);
      text(g, x(v) + cw / 2, axisY + 17, tickLabel(v), {class: "tick", "text-anchor": "middle"});
    }
    memRopeRow(svg, g, row, c, y, x, cw);
  });
  const start = MEM_CHUNK * (c - 1);
  document.getElementById("memory-rope-readout").textContent = `чанк ${c} · ${fmt(start * MEM_SEC, 2)} с`;
}

function setupMemoryRope() {
  playback("memory-rope-chunk", "memory-rope-play", memRopeState, "chunk", drawMemoryRope, 160);
}

// ---- Figure 3: FramePack, how many tokens each past latent frame gets ----
// Kernels relative to (1,2,2): (2,4,4) holds 8× fewer tokens per frame, (4,8,8) 64×, (8,16,16) 512×.
const MEM_KERNEL_SHARE = {k1: 1, k2: 1 / 8, k4: 1 / 64, k8: 1 / 512};
const MEM_KERNEL_NAME = {k1: "(1, 2, 2)", k2: "(2, 4, 4)", k4: "(4, 8, 8)", k8: "(8, 16, 16)"};
// Packings from FramePack table 1, newest frame first; td deletes everything older.
const MEM_PACKINGS = {
  full: {name: "без сжатия", parts: null},
  small: {name: "f16k4 f2k2 f1k1", parts: [[1, "k1"], [2, "k2"], [16, "k4"]]},
  deep: {name: "f8k8 f4k4 f2k2 f1k1", parts: [[1, "k1"], [2, "k2"], [4, "k4"], [8, "k8"]]},
  wide: {name: "f64k8 f16k4 f4k2 f1k1", parts: [[1, "k1"], [4, "k2"], [16, "k4"], [64, "k8"]]},
  huge: {name: "f512k8 f64k4 f8k2 f1k1", parts: [[1, "k1"], [8, "k2"], [64, "k4"], [512, "k8"]]},
  geometric: {name: "геометрия λ = 2", parts: "geometric"},
};
const memPackState = {packing: "wide"};
const MEM_MAX_AGE = 1000;

// Tokens of the frame that is `age` frames old (age 1 is the newest) and the kernel that encodes it; null once deleted.
function memFrameTokens(packing, age) {
  const {parts} = MEM_PACKINGS[packing];
  if (parts === null) return {tokens: MEM_TOKENS, kernel: "k1"};
  if (parts === "geometric") return {tokens: MEM_TOKENS / 2 ** (age - 1), kernel: null};
  let seen = 0;
  for (const [count, kernel] of parts) {
    seen += count;
    if (age <= seen) return {tokens: MEM_TOKENS * MEM_KERNEL_SHARE[kernel], kernel};
  }
  return null;
}

// Running totals per packing, computed once: totals[a] is the context of the a newest latents.
const memTotals = Object.fromEntries(Object.keys(MEM_PACKINGS).map(key => {
  const totals = [0];
  for (let age = 1; age <= MEM_MAX_AGE; age++) totals.push(totals[age - 1] + (memFrameTokens(key, age)?.tokens ?? 0));
  return [key, totals];
}));
const memTotalTokens = (packing, frames) => memTotals[packing][frames];

const MEM_PACK = {W: 1040, top: 40, h: 270, panelW: 400, left: 90, right: 590};
const memLogX = (x0, w) => age => x0 + Math.log10(age) / Math.log10(MEM_MAX_AGE) * w;
const memLogY = (y0, h, lo, hi) => v => y0 + h - (Math.log10(v) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)) * h;

function memPackAxes(g, x, y, {x0, y0, w, h}, yTicks) {
  for (const v of yTicks) {
    el("line", {x1: x0, x2: x0 + w, y1: y(v), y2: y(v), class: "gridline"}, g);
    text(g, x0 - 8, y(v) + 4, v.toLocaleString("ru-RU"), {class: "tick", "text-anchor": "end"});
  }
  for (const a of [1, 10, 100, 1000]) {
    el("line", {x1: x(a), x2: x(a), y1: y0, y2: y0 + h, class: "gridline"}, g);
    text(g, x(a), y0 + h + 18, a.toLocaleString("ru-RU"), {class: "tick", "text-anchor": "middle"});
  }
  el("line", {x1: x0, x2: x0 + w, y1: y0 + h, y2: y0 + h, class: "axisline"}, g);
  el("line", {x1: x0, x2: x0, y1: y0, y2: y0 + h, class: "axisline"}, g);
  text(g, x0 + w, y0 + h + 38, "сколько латентов назад", {class: "tick", "text-anchor": "end"});
}

// Points of a step line: a level per run of equal values, so a kernel's share reads as one flat segment.
function memStepPoints(packing, value, x, y, floor) {
  const points = [];
  let level = null, lastAge = 0;
  for (let age = 1; age <= MEM_MAX_AGE; age++) {
    const v = value(packing, age);
    if (v === null || v < floor) break;
    if (level === null || Math.abs(v - level) > 1e-9 * Math.max(1, v)) {
      if (level !== null) points.push([x(age), y(level)]);
      points.push([x(age), y(v)]);
      level = v;
    }
    lastAge = age;
  }
  if (level !== null) points.push([x(lastAge), y(level)]);
  return points;
}

// The running total changes every latent, so it is drawn through log-spaced samples instead of steps.
const MEM_SAMPLE_AGES = [...new Set(Array.from({length: 121}, (_, k) => Math.round(10 ** (k / 40))))];
function memSmoothPoints(packing, value, x, y) {
  return MEM_SAMPLE_AGES.map(age => [x(age), y(value(packing, age))]);
}

function memPerFrame(packing, age) {
  return memFrameTokens(packing, age)?.tokens ?? null;
}
function memCumulative(packing, age) {
  return memTotalTokens(packing, age) / MEM_TOKENS;
}

function memPackTip(packing, age) {
  const frame = memFrameTokens(packing, age), total = memTotalTokens(packing, age);
  const when = `${age}-й латент с конца · ${fmt(age * MEM_SEC, 2)} с назад в масштабе серии`;
  const own = frame === null ? "удалён (хвост td)"
    : `${fmt(frame.tokens, frame.tokens < 10 ? 2 : frame.tokens < 100 ? 1 : 0)} токенов${frame.kernel ? `, ядро ${MEM_KERNEL_NAME[frame.kernel]}` : ""}`;
  return `${when}<br>${MEM_PACKINGS[packing].name}: ${own}<br>всего за ${memLatents(age)}: ${Math.round(total).toLocaleString("ru-RU")} токенов = ${fmt(total / MEM_TOKENS, 2)} L<sub>f</sub>`;
}

function drawMemoryFramePack() {
  const svg = document.getElementById("memory-framepack");
  svg.innerHTML = "";
  const {W, top, h, panelW, left, right} = MEM_PACK;
  svg.setAttribute("viewBox", `0 0 ${W} ${top + h + 56}`);
  const g = el("g", {}, svg), selected = memPackState.packing;
  const panels = [
    {x0: left, title: "Токенов на один латент истории", lo: 1, hi: 2000, ticks: [1, 10, 100, 1000], value: memPerFrame, floor: 1},
    {x0: right, title: null, lo: 1, hi: 1000, ticks: [1, 10, 100, 1000], value: memCumulative, floor: 0, smooth: true},
  ];
  for (const p of panels) {
    const box = {x0: p.x0, y0: top, w: panelW, h};
    const x = memLogX(p.x0, panelW), y = memLogY(top, h, p.lo, p.hi);
    const series = key => p.smooth ? memSmoothPoints(key, p.value, x, y) : memStepPoints(key, p.value, x, y, p.floor);
    memPackAxes(g, x, y, box, p.ticks);
    if (p.title) text(g, p.x0, top - 16, p.title, {class: "row-title"});
    else richNote(g, p.x0, top - 16, ["Вся история, в единицах", {tex: "L_f", plain: "L_f"}], {cls: "row-title"});
    for (const key of Object.keys(MEM_PACKINGS)) {
      if (key === selected) continue;
      const points = series(key);
      if (points.length > 1) sketchLine(svg, g, points, {key: `pack-${p.x0}-${key}`, cls: "s4", width: 1.1});
    }
    const points = series(selected);
    if (points.length > 1) sketchLine(svg, g, points, {key: `pack-${p.x0}-${selected}-on`, cls: "s1", width: 2.6});
    memPackEnd(svg, g, selected, p, x, y, points);
    memPackHover(svg, g, selected, box, x);
  }
}

// Where the selected packing stops: deleted tail, a frame below one token, or a plateau in the total.
function memPackEnd(svg, g, packing, panel, x, y, points) {
  const {parts} = MEM_PACKINGS[packing];
  if (!points.length || parts === null) return;
  const [ex, ey] = points[points.length - 1];
  if (panel.value === memPerFrame) {
    sketch(svg, g, `M${ex - 5},${ey - 5} L${ex + 5},${ey + 5} M${ex - 5},${ey + 5} L${ex + 5},${ey - 5}`, {key: `end-${packing}`, tone: "s1", width: 1.6});
    const label = parts === "geometric" ? "дальше меньше токена на латент" : "старше — удалены (td)";
    text(g, Math.min(ex + 8, panel.x0 + MEM_PACK.panelW - 150), ey - 10, label, {class: "note"});
    return;
  }
  const total = memTotalTokens(packing, MEM_MAX_AGE) / MEM_TOKENS;
  text(g, ex - 6, y(total) - 10, `потолок ${fmt(total, 2)}`, {class: "note", "text-anchor": "end"});
}

function memPackHover(svg, g, packing, {x0, y0, w, h}, x) {
  const guide = el("line", {x1: -99, x2: -99, y1: y0, y2: y0 + h, class: "guide"}, g);
  const hit = el("rect", {x: x0, y: y0, width: w, height: h, fill: "transparent"}, g);
  hit.addEventListener("mousemove", ev => {
    const px = svgPoint(svg, ev).x;
    const age = Math.min(MEM_MAX_AGE, Math.max(1, Math.floor(10 ** ((px - x0) / w * Math.log10(MEM_MAX_AGE)))));
    guide.setAttribute("x1", x(age));
    guide.setAttribute("x2", x(age));
    showTip(ev, memPackTip(packing, age));
  });
  hit.addEventListener("mouseleave", () => { guide.setAttribute("x1", -99); guide.setAttribute("x2", -99); hideTip(); });
}

function setupMemoryFramePack() {
  const options = Object.fromEntries(Object.entries(MEM_PACKINGS).map(([k, v]) => [k, v.name]));
  tabs("memory-framepack-tabs", options, memPackState, "packing", drawMemoryFramePack);
}
