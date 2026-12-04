// Figures of the note 3_history-in-training.md. Every global name carries a hist/HIST prefix:
// figures.js and the other notes' scripts share one global scope.

// ---- Shared: a 5-second training window of Wan2.1 latents, 7 chunks of 3 ----
const HIST_CHUNK = 3, HIST_CHUNKS = 7, HIST_N = HIST_CHUNK * HIST_CHUNKS;
const HIST_SEC = 0.25;  // one Wan2.1 latent: 4 frames at 16 fps

const histClamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const histChunkOf = i => Math.floor(i / HIST_CHUNK);

// Runs [from, to) of consecutive indices whose value passes the test.
function histRuns(values, test) {
  const runs = [];
  values.forEach((v, i) => {
    if (!test(v)) return;
    const last = runs[runs.length - 1];
    if (last && last[1] === i) last[1] = i + 1;
    else runs.push([i, i + 1]);
  });
  return runs;
}

// A standard normal draw from two uniform draws (Box–Muller).
function histNormal(rand) {
  const u = 1 - rand(), v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// Resampling Forcing draws t_s from LogitNormal(0, 1) and shifts it with s = 0.6 toward low noise (Eqs. 6–7).
const HIST_RF_SHIFT = 0.6;
function histResampleLevel(rand) {
  const t = 1 / (1 + Math.exp(-histNormal(rand)));
  return HIST_RF_SHIFT * t / (1 + (HIST_RF_SHIFT - 1) * t);
}

// ---- Figure 1: what lies in the history window of one training sample, rung by rung ----
const HIST_RUNG = {W: 1040, L: 20, plotRight: 690, gap: 6, H: 56, top: 74, rowGap: 132, side: 714};
const HIST_RUNG_SEED = 21;
const histRungState = {sample: 0};

// x of latent i: latents of one chunk stand together, chunks are split by a small gap.
function histRungX(i) {
  const {L, plotRight, gap} = HIST_RUNG, cw = (plotRight - L - gap * (HIST_CHUNKS - 1)) / HIST_N;
  return L + i * cw + Math.min(histChunkOf(i), HIST_CHUNKS - 1) * gap;
}
const histRungWidth = () => histRungX(1) - histRungX(0);

const histPlace = i => `латент ${i + 1} из ${HIST_N} · чанк ${histChunkOf(i) + 1}`;

// One latent of a sample: σ is its noise share, err its error share (illustration), tone says whose it is.
const histGt = (i, sigma, tip) => ({sigma, err: 0, tone: "s3", tip: `${histPlace(i)} · ${tip}`});
const histOwn = (i, sigma, err, tip) => ({sigma, err, tone: "s1", tip: `${histPlace(i)} · ${tip} · ошибка ${fmt(err, 2)}, иллюстрация`});

// Teacher forcing, Diffusion Forcing and Resampling Forcing share the history length and the target chunk,
// so a row differs from the one above only in what the history holds.
function histParallelRows(rand) {
  const history = 2 + Math.floor(rand() * (HIST_CHUNKS - 2));  // 2..6 history chunks, the next one is the target
  const targetSigma = 0.15 + 0.8 * rand();
  const dfSigma = Array.from({length: HIST_CHUNKS}, () => 0.1 + 0.8 * rand());
  const ts = histResampleLevel(rand);
  const rfErr = Array.from({length: HIST_CHUNKS}, (_, c) => histClamp(ts * (0.35 + 0.1 * c) * (0.85 + 0.3 * rand()), 0.03, 0.9));
  const target = i => histGt(i, targetSigma, `GT с шумом σ = ${fmt(targetSigma, 2)} · на нём лосс`);
  const row = make => Array.from({length: HIST_N}, (_, i) => {
    const c = histChunkOf(i);
    return c < history ? make(i, c) : c === history ? target(i) : null;
  });
  const end = history * HIST_CHUNK, lossSpan = [end, end + HIST_CHUNK, "лосс"];
  return {
    tf: {levels: row(i => histGt(i, 0, "история из GT · σ = 0")), spans: [[0, end, "история из GT"], lossSpan]},
    df: {levels: row((i, c) => histGt(i, dfSigma[c], `история: GT с шумом σ = ${fmt(dfSigma[c], 2)}`)), spans: [[0, end, "GT с шумом"], lossSpan]},
    rf: {
      levels: row((i, c) => histOwn(i, 0, rfErr[c], `GT зашумлена до tₛ = ${fmt(ts, 2)} и очищена моделью без градиента`)),
      spans: [[0, end, `история, tₛ = ${fmt(ts, 2)}`], lossSpan],
    },
  };
}

// BAgger: chunk 1 is GT, chunks 2–7 are the model's own rollout; the clip is reversed in time,
// the first 4 chunks of the reversed clip are a clean prefix without loss, the last 3 get the DF loss.
const HIST_BAGGER_PREFIX = 4;
function histBaggerRow(rand) {
  const rollErr = Array.from({length: HIST_CHUNKS}, (_, j) => j === 0 ? 0 : histClamp((0.08 + 0.12 * (j - 1)) * (0.85 + 0.3 * rand()), 0.03, 0.85));
  const sigma = Array.from({length: HIST_CHUNKS}, () => 0.1 + 0.8 * rand());
  const levels = Array.from({length: HIST_N}, (_, i) => {
    const p = histChunkOf(i), source = HIST_CHUNKS - 1 - p, from = `чанк ${source + 1} прогона, взят задом наперёд`;
    if (p < HIST_BAGGER_PREFIX) return histOwn(i, 0, rollErr[source], `${from} · префикс без лосса`);
    if (source === 0) return histGt(i, sigma[p], `чанк 1 из GT, с него начинался прогон · σ = ${fmt(sigma[p], 2)} · на нём лосс`);
    return histOwn(i, sigma[p], rollErr[source], `${from} · σ = ${fmt(sigma[p], 2)} · на нём лосс`);
  });
  const prefixEnd = HIST_BAGGER_PREFIX * HIST_CHUNK;
  return {levels, spans: [[0, prefixEnd, "префикс: дрейф убывает слева направо"], [prefixEnd, HIST_N, "лосс DF"]]};
}

// Self Forcing: the whole window is the model's own rollout, the last chunk is still being denoised.
function histSelfRow(rand) {
  const sigma = 0.15 + 0.8 * rand();
  const levels = Array.from({length: HIST_N}, (_, i) => {
    const c = histChunkOf(i), err = histClamp((0.05 + 0.1 * c) * (0.85 + 0.3 * rand()), 0.03, 0.85);
    return c < HIST_CHUNKS - 1 ? histOwn(i, 0, err, "свой закоммиченный латент") : histOwn(i, sigma, err, `свой латент, ещё очищается · σ = ${fmt(sigma, 2)}`);
  });
  // The DMD loss scores the whole rollout, so one bracket spans all latents.
  return {levels, spans: [[0, HIST_N, "свой прогон · лосс DMD на весь ролик"]]};
}

const HIST_RUNGS = [
  {key: "tf", title: "Teacher forcing", note: "история из данных без шума",
    target: "цель: следующий чанк GT", cost: "цена: один проход, все чанки параллельно"},
  {key: "df", title: "Diffusion Forcing", note: "история из данных под гауссовым шумом",
    target: "цель: следующий чанк GT", cost: "цена: один проход, без чистых копий"},
  {key: "rf", title: "Resampling Forcing", note: "GT зашумлена до tₛ и очищена текущей моделью",
    target: "цель: следующий чанк GT", cost: "цена: + очистка истории без градиента"},
  {key: "bagger", title: "BAgger", note: "свой прогон от чанка GT, развёрнутый во времени",
    target: "цель: менее испорченные чанки и GT", cost: "цена: 27 тыс. прогонов на раунд"},
  {key: "sf", title: "Self Forcing", note: "весь ролик свой, разбор в заметке 4",
    target: "цели из GT нет: лосс DMD", cost: "цена: прогон при каждом шаге обучения"},
];

function histRungSample(index) {
  const rand = mulberry32(HIST_RUNG_SEED + index);
  return {...histParallelRows(rand), bagger: histBaggerRow(rand), sf: histSelfRow(rand)};
}

// One latent with its error drawn as an orange band at the bottom of its clean part.
function histDrawCell(svg, g, cell, [x, y, w, h], key) {
  drawLatent(svg, g, [x, y, w, h], {sigma: cell.sigma, tone: cell.tone, key});
  const band = cell.err * (1 - cell.sigma) * h;
  if (band > 0.5) sketchRect(svg, g, [x, y + h - band, w, band], {key: `${key}-err`, cls: "shape s2"});
}

function histDrawAbsent(svg, g, levels, y, key) {
  for (const [from, to] of histRuns(levels, v => v === null)) {
    const x1 = histRungX(from) + 1, w = histRungX(to - 1) + histRungWidth() - x1 - 1;
    sketch(svg, g, roundedRect(x1, y, w, HIST_RUNG.H, 4), {key: `${key}-absent-${from}`, tone: "s4", dash: [5, 5], width: 1.1});
    if (w > 130) text(g, x1 + w / 2, y + HIST_RUNG.H / 2 + 5, "не на входе сети", {class: "tick", "text-anchor": "middle"});
  }
}

function histHoverCells(g, levels, y) {
  const w = histRungWidth();
  levels.forEach((cell, i) => {
    const hit = el("rect", {x: histRungX(i), y, width: w, height: HIST_RUNG.H, class: "hit"}, g);
    const tip = cell ? cell.tip : `${histPlace(i)} · не на входе сети`;
    hit.addEventListener("mousemove", ev => showTip(ev, tip));
    hit.addEventListener("mouseleave", hideTip);
  });
}

function histDrawRungRow(svg, g, rung, {levels, spans}, y) {
  const title = text(g, HIST_RUNG.L, y - 14, rung.title, {class: "row-title"});
  text(g, HIST_RUNG.L + title.getComputedTextLength() + 14, y - 14, rung.note, {});
  const w = histRungWidth();
  levels.forEach((cell, i) => {
    if (cell) histDrawCell(svg, g, cell, [histRungX(i) + 1, y, w - 2, HIST_RUNG.H], `rung-${rung.key}-${i}`);
  });
  histDrawAbsent(svg, g, levels, y, `rung-${rung.key}`);
  for (const [from, to, label] of spans) {
    bracket(svg, g, histRungX(from) + 2, histRungX(to - 1) + w - 2, y + HIST_RUNG.H + 10, label, {key: `rung-${rung.key}-${from}`});
  }
  text(g, HIST_RUNG.side, y + 20, rung.target, {class: "note"});
  text(g, HIST_RUNG.side, y + 42, rung.cost, {});
  histHoverCells(g, levels, y);
}

// A small legend: what green, blue, orange and hatching mean; note goes to the right edge.
function histDrawLegend(svg, g, note) {
  const items = [
    [{sigma: 0, err: 0, tone: "s3"}, "данные (GT)"],
    [{sigma: 0, err: 0, tone: "s1"}, "выход модели"],
    [{sigma: 0, err: 0.5, tone: "s1"}, "ошибка (иллюстрация)"],
    [{sigma: 1, err: 0, tone: "s3"}, "шум"],
  ];
  let x = HIST_RUNG.L;
  items.forEach(([cell, label], k) => {
    histDrawCell(svg, g, cell, [x, 6, 14, 18], `legend-${k}`);
    const node = text(g, x + 22, 21, label, {class: "tick"});
    x += 22 + node.getComputedTextLength() + 26;
  });
  if (note) text(g, HIST_RUNG.W - 20, 21, note, {class: "tick", "text-anchor": "end"});
}

function drawHistoryRungs() {
  const svg = document.getElementById("history-rungs");
  svg.innerHTML = "";
  const {W, top, rowGap} = HIST_RUNG;
  svg.setAttribute("viewBox", `0 0 ${W} ${top + rowGap * HIST_RUNGS.length - 34}`);
  const g = el("g", {}, svg), sample = histRungSample(histRungState.sample);
  histDrawLegend(svg, g, `окно: ${HIST_CHUNKS} чанков по ${HIST_CHUNK} латента, ${fmt(HIST_N * HIST_SEC, 2)} с`);
  HIST_RUNGS.forEach((rung, r) => histDrawRungRow(svg, g, rung, sample[rung.key], top + r * rowGap));
}

function setupHistoryRungs() {
  document.getElementById("history-next").addEventListener("click", () => {
    histRungState.sample += 1;
    drawHistoryRungs();
  });
}

// ---- Figure 2: Resampling Forcing, Table 2 — three ways to corrupt the history, VBench on 0–15 s ----
const HIST_ABLATION = [
  {name: "шум в истории", cls: "s4", temp: 87.15, visual: 61.90, text: 21.44},
  {name: "параллельное пересэмплирование", cls: "s1", temp: 88.01, visual: 62.51, text: 24.51},
  {name: "авторегрессионное пересэмплирование", cls: "s2", temp: 90.46, visual: 64.25, text: 25.26},
];
const HIST_METRICS = {temp: "временное качество", visual: "визуальное качество", text: "соответствие тексту"};
const histAblationState = {metric: "temp"};
const HIST_ABL = {W: 1040, labelRight: 320, x0: 350, x1: 980, top: 54, rowGap: 56};

function drawHistoryAblation() {
  const svg = document.getElementById("history-ablation");
  svg.innerHTML = "";
  const {W, labelRight, x0, x1, top, rowGap} = HIST_ABL, metric = histAblationState.metric;
  const values = HIST_ABLATION.map(row => row[metric]);
  const lo = Math.floor(Math.min(...values)) - 1, hi = Math.ceil(Math.max(...values)) + 1;
  const sx = v => x0 + (v - lo) / (hi - lo) * (x1 - x0), bottom = top + rowGap * (HIST_ABLATION.length - 1) + 26;
  svg.setAttribute("viewBox", `0 0 ${W} ${bottom + 48}`);
  const g = el("g", {}, svg);

  for (const t of ticks(hi - lo)) {
    const v = lo + t;
    el("line", {x1: sx(v), x2: sx(v), y1: top - 24, y2: bottom, class: "gridline"}, g);
    text(g, sx(v), bottom + 18, tickLabel(v), {class: "tick", "text-anchor": "middle"});
  }
  el("line", {x1: x0, x2: x1, y1: bottom, y2: bottom, class: "axisline"}, g);
  text(g, x1, bottom + 40, `VBench, ${HIST_METRICS[metric]}, ролики 0–15 с · ось не от нуля`, {class: "tick", "text-anchor": "end"});

  HIST_ABLATION.forEach((row, r) => {
    const y = top + r * rowGap, v = row[metric];
    text(g, labelRight, y + 5, row.name, {class: "note", "text-anchor": "end"});
    sketch(svg, g, `M${x0},${y} H${sx(v)}`, {key: `abl-guide-${r}`, tone: "s4", dash: [3, 4], width: 1, roughness: 0.3});
    sketchDot(svg, g, [sx(v), y], {key: `abl-dot-${metric}-${r}`, cls: `dot ${row.cls}`, size: 14});
    text(g, sx(v) + 14, y + 5, fmt(v, 2), {class: "note"});
    const hit = el("rect", {x: 0, y: y - rowGap / 2, width: W, height: rowGap, class: "hit"}, g);
    hit.addEventListener("mousemove", ev => showTip(ev, `${row.name}<br>временное ${fmt(row.temp, 2)} · визуальное ${fmt(row.visual, 2)} · текст ${fmt(row.text, 2)}`));
    hit.addEventListener("mouseleave", hideTip);
  });

  const [noise, , ar] = HIST_ABLATION, gain = ar[metric] - noise[metric];
  text(g, x1, top - 30, `авторегрессионное пересэмплирование лучше шума на ${fmt(gain, 2)}`, {class: "note", "text-anchor": "end"});
}

function setupHistoryAblation() {
  tabs("history-metric", HIST_METRICS, histAblationState, "metric", drawHistoryAblation);
}

// ---- Figure: teacher forcing trains every chunk in one pass of the network ----
// The parallel variant follows Self Forcing, Fig. 2a: clean history chunks and noisy copies of every chunk share
// one sequence, and a block mask lets a noisy chunk see only itself and the clean chunks before it.
// Resampling Forcing keeps this mask and only swaps the clean GT history for the resampled one.
const HIST_TF = {W: 1040, chunks: 4, cell: 46, glyph: 34, mx: 150, my: 112, sigma: 0.6, panel: 610};
// The last clean chunk is history for nobody, so the sequence holds only the clean chunks before it.
const HIST_TF_CLEAN = HIST_TF.chunks - 1, HIST_TF_SLOTS = HIST_TF_CLEAN + HIST_TF.chunks;
const HIST_TF_HEIGHT = HIST_TF.my + HIST_TF_SLOTS * HIST_TF.cell + 16;

// Sequence slot s: the clean chunks come first, then the noisy copies of every chunk.
const histTfSlot = s => s < HIST_TF_CLEAN ? {noisy: false, chunk: s} : {noisy: true, chunk: s - HIST_TF_CLEAN};

// A clean chunk sees the clean chunks up to itself; a noisy chunk sees the clean chunks before it and itself.
function histTfSees(q, k) {
  if (!q.noisy) return !k.noisy && k.chunk <= q.chunk;
  return k.noisy ? k.chunk === q.chunk : k.chunk < q.chunk;
}

// What the history of a mask is made of: GT chunks for teacher forcing, resampled ones for Resampling Forcing.
const HIST_TF_GT_HISTORY = {
  key: "hist-tf", cls: "s3", self: "s2", bracket: "чистые из GT",
  cell: () => ({sigma: 0, err: 0, tone: "s3"}),
  name: c => `чистый чанк ${c + 1}`,
  seen: "из GT: это его чистая история",
};

const histTfName = (slot, history) => slot.noisy ? `зашумлённый чанк ${slot.chunk + 1}` : history.name(slot.chunk);

function histTfCell(q, k, history) {
  const qn = histTfName(q, history), kn = histTfName(k, history);
  if (!q.noisy) return {cls: "s4", tip: `${qn} смотрит на ${kn} · строка нужна только как история, лосса на ней нет`};
  if (k.noisy) return {cls: history.self, tip: `${qn} смотрит на себя: его сеть и расшумляет`};
  return {cls: history.cls, tip: `${qn} смотрит на ${kn} ${history.seen}`};
}

// A slot's glyph: history chunks are drawn as the history says, noisy chunks are GT under noise.
function histTfGlyph(svg, g, slot, box, history, key) {
  const cell = slot.noisy ? {sigma: HIST_TF.sigma, err: 0, tone: "s3"} : history.cell(slot.chunk);
  histDrawCell(svg, g, cell, box, key);
}

// The block mask with its top-left corner at (mx, my); labelX is where the row-group captions start.
function drawHistTfMatrix(svg, g, {mx, my, labelX, history}) {
  const {chunks, cell, glyph} = HIST_TF, n = HIST_TF_SLOTS, key = history.key;
  for (let s = 0; s < n; s++) {
    const slot = histTfSlot(s);
    histTfGlyph(svg, g, slot, [mx + s * cell + 3, my - glyph - 8, cell - 6, glyph], history, `${key}-col-${s}`);
    histTfGlyph(svg, g, slot, [mx - glyph - 10, my + s * cell + 3, glyph, cell - 6], history, `${key}-row-${s}`);
    text(g, mx + s * cell + cell / 2, my - glyph - 14, String(slot.chunk + 1), {class: "tick", "text-anchor": "middle"});
  }
  for (let q = 0; q < n; q++) {
    for (let k = 0; k < n; k++) {
      const x = mx + k * cell, y = my + q * cell, qs = histTfSlot(q), ks = histTfSlot(k);
      if (!histTfSees(qs, ks)) {
        el("rect", {x: x + 3, y: y + 3, width: cell - 6, height: cell - 6, rx: 3, class: "gridline", fill: "none"}, g);
        continue;
      }
      const {cls, tip} = histTfCell(qs, ks, history);
      sketchRect(svg, g, [x + 3, y + 3, cell - 6, cell - 6], {key: `${key}-cell-${q}-${k}`, cls: `shape ${cls}`});
      const hit = el("rect", {x, y, width: cell, height: cell, class: "hit"}, g);
      hit.addEventListener("mousemove", ev => showTip(ev, tip));
      hit.addEventListener("mouseleave", hideTip);
    }
  }
  const by = my - glyph - 30, split = mx + HIST_TF_CLEAN * cell;
  bracket(svg, g, mx + 3, split - 3, by, history.bracket, {below: false, key: `${key}-b-clean`});
  bracket(svg, g, split + 3, mx + n * cell - 3, by, "все чанки с шумом", {below: false, key: `${key}-b-noisy`});
  text(g, labelX, my + HIST_TF_CLEAN * cell / 2 + 5, "история", {class: "tick"});
  text(g, labelX, my + (HIST_TF_CLEAN + chunks / 2) * cell + 5, "цели", {class: "tick"});
  for (let c = 0; c < chunks; c++) {
    text(g, mx + n * cell + 10, my + (HIST_TF_CLEAN + c) * cell + cell / 2 + 5, "лосс", {class: "tick"});
  }
}

function drawHistTfPanel(svg, g) {
  const x = HIST_TF.panel, y = HIST_TF.my;
  text(g, x, y + 6, `1 проход сети на ролик из ${HIST_TF.chunks} чанков`, {class: "row-title"});
  const lines = [
    "лосс считается сразу на всех чанках",
    "без маски каждому чанку нужен свой проход сети",
    `цена: последовательность из ${HIST_TF_SLOTS} чанков вместо ${HIST_TF.chunks}`,
  ];
  lines.forEach((line, i) => text(g, x, y + 36 + 24 * i, line, {class: "note"}));
  const ly = y + 144;
  legendRow(svg, g, x, ly, "s3", "зашумлённый чанк смотрит на чистую историю", "hist-tf-lg-hist");
  legendRow(svg, g, x, ly + 30, "s2", "и на самого себя", "hist-tf-lg-self");
  legendRow(svg, g, x, ly + 60, "s4", "чистые чанки — только история, без лосса", "hist-tf-lg-clean");
  el("rect", {x, y: ly + 77, width: 18, height: 18, rx: 3, class: "gridline", fill: "none"}, g);
  text(g, x + 28, ly + 91, "маска запрещает", {class: "note"});
}

function drawHistTf() {
  const svg = document.getElementById("history-tf");
  svg.innerHTML = "";
  const g = el("g", {}, svg);
  drawHistTfMatrix(svg, g, {mx: HIST_TF.mx, my: HIST_TF.my, labelX: 20, history: HIST_TF_GT_HISTORY});
  drawHistTfPanel(svg, g);
  svg.setAttribute("viewBox", `0 0 ${HIST_TF.W} ${HIST_TF_HEIGHT}`);
}

// ---- Figure: Diffusion Forcing trains every chunk in one pass, each at its own noise level ----
// Each chunk is both a target and the history of the chunks after it, so the sequence needs no clean copies.
const HIST_DF = {W: 1040, chunks: 4, cell: 58, glyph: 40, mx: 150, my: 140, panel: 520};
const HIST_DF_HEIGHT = HIST_DF.my + Math.max(HIST_DF.chunks * HIST_DF.cell, 250) + 16;
// Flow matching levels t of the chunks in a few training examples; Diffusion Forcing draws them independently.
const HIST_DF_SAMPLES = [
  [0.15, 0.7, 0.4, 0.9],
  [0.85, 0.1, 0.6, 0.3],
  [0.5, 0.95, 0.05, 0.65],
];
const histDfState = {sample: 0};
const histDfLevel = c => `t = ${fmt(HIST_DF_SAMPLES[histDfState.sample % HIST_DF_SAMPLES.length][c])}`;

function histDfTip(q, k) {
  if (q === k) return `чанк ${q + 1} смотрит на себя: сеть расшумляет его с ${histDfLevel(q)}, лосс на нём есть`;
  return `чанк ${q + 1} смотрит на чанк ${k + 1}: это его история, зашумлённая до ${histDfLevel(k)}`;
}

function drawHistDfMatrix(svg, g) {
  const {chunks, cell, glyph, mx, my} = HIST_DF;
  const levels = HIST_DF_SAMPLES[histDfState.sample % HIST_DF_SAMPLES.length];
  for (let c = 0; c < chunks; c++) {
    const key = `hist-df-${histDfState.sample}-${c}`;
    drawLatent(svg, g, [mx + c * cell + 4, my - glyph - 10, cell - 8, glyph], {sigma: levels[c], tone: "s3", key: `${key}-col`});
    drawLatent(svg, g, [mx - glyph - 12, my + c * cell + 4, glyph, cell - 8], {sigma: levels[c], tone: "s3", key: `${key}-row`});
    text(g, mx + c * cell + cell / 2, my - glyph - 38, `чанк ${c + 1}`, {class: "tick", "text-anchor": "middle"});
    text(g, mx + c * cell + cell / 2, my - glyph - 18, fmt(levels[c]), {class: "tick", "text-anchor": "middle"});
    text(g, mx + chunks * cell + 10, my + c * cell + cell / 2 + 5, "лосс", {class: "tick"});
  }
  text(g, 20, my - glyph - 18, "уровень t", {class: "tick"});
  for (let q = 0; q < chunks; q++) {
    for (let k = 0; k < chunks; k++) {
      const x = mx + k * cell, y = my + q * cell;
      if (k > q) {
        el("rect", {x: x + 3, y: y + 3, width: cell - 6, height: cell - 6, rx: 3, class: "gridline", fill: "none"}, g);
        continue;
      }
      sketchRect(svg, g, [x + 3, y + 3, cell - 6, cell - 6], {key: `hist-df-cell-${q}-${k}`, cls: `shape ${k === q ? "s2" : "s3"}`});
      const hit = el("rect", {x, y, width: cell, height: cell, class: "hit"}, g);
      hit.addEventListener("mousemove", ev => showTip(ev, histDfTip(q, k)));
      hit.addEventListener("mouseleave", hideTip);
    }
  }
}

function drawHistDfPanel(svg, g) {
  const x = HIST_DF.panel, y = HIST_DF.my - 40;
  text(g, x, y + 6, `1 проход сети на ролик из ${HIST_DF.chunks} чанков`, {class: "row-title"});
  const lines = [
    "лосс считается сразу на всех чанках",
    "каждый чанк — и цель, и история для следующих",
    "у каждого чанка свой случайный уровень шума t",
    `цена: последовательность из ${HIST_DF.chunks} чанков, как сам ролик`,
  ];
  lines.forEach((line, i) => text(g, x, y + 36 + 24 * i, line, {class: "note"}));
  const ly = y + 168;
  legendRow(svg, g, x, ly, "s3", "чанк смотрит на зашумлённую историю", "hist-df-lg-hist");
  legendRow(svg, g, x, ly + 30, "s2", "и на самого себя", "hist-df-lg-self");
  el("rect", {x, y: ly + 47, width: 18, height: 18, rx: 3, class: "gridline", fill: "none"}, g);
  text(g, x + 28, ly + 61, "маска запрещает", {class: "note"});
}

function drawHistDf() {
  const svg = document.getElementById("history-df");
  svg.innerHTML = "";
  const g = el("g", {}, svg);
  drawHistDfMatrix(svg, g);
  drawHistDfPanel(svg, g);
  svg.setAttribute("viewBox", `0 0 ${HIST_DF.W} ${HIST_DF_HEIGHT}`);
}

function setupHistDf() {
  document.getElementById("history-df-next").addEventListener("click", () => {
    histDfState.sample += 1;
    drawHistDf();
  });
}

// ---- Figure: Diffusion Forcing history at training vs at inference ----
// Training draws a random level per history chunk; inference labels every generated chunk with one small level.
const HIST_DFI = {W: 1040, x0: 20, cell: 72, gap: 16, split: 30, H: 72, side: 540, rows: [116, 296], height: 410};
const HIST_DFI_HISTORY = 4;
const HIST_DFI_TRAIN_LEVELS = [0.65, 0.2, 0.85, 0.45], HIST_DFI_TARGET_LEVEL = 0.5;
const HIST_DFI_SMALL = 0.1;
// Errors of the model's own chunks grow along the rollout; the numbers only illustrate the drift.
const HIST_DFI_ERRORS = [0.08, 0.14, 0.2, 0.27];
const histDfiState = {mode: "label"};

// x of chunk c; the current chunk stands apart from the history.
const histDfiX = c => HIST_DFI.x0 + c * (HIST_DFI.cell + HIST_DFI.gap) + (c >= HIST_DFI_HISTORY ? HIST_DFI.split : 0);

function histDfiCells() {
  const noisy = histDfiState.mode === "noise";
  const train = HIST_DFI_TRAIN_LEVELS.map((t, c) => ({
    cell: {sigma: t, err: 0, tone: "s3"}, label: `t = ${fmt(t)}`,
    tip: `чанк ${c + 1} из GT, зашумлён до t = ${fmt(t)}: модель знает, насколько ему верить`,
  }));
  train.push({cell: {sigma: HIST_DFI_TARGET_LEVEL, err: 0, tone: "s3"}, label: `t = ${fmt(HIST_DFI_TARGET_LEVEL)}`,
    tip: "текущий чанк: модель учится расшумлять его, глядя на зашумлённую историю"});
  const infer = HIST_DFI_ERRORS.map((err, c) => ({
    cell: {sigma: noisy ? HIST_DFI_SMALL : 0, err, tone: "s1"}, label: `метка ${fmt(HIST_DFI_SMALL, 1)}`,
    tip: `свой чанк ${c + 1} с ошибкой ${fmt(err)} (иллюстрация) · ` +
      (noisy ? `латент подшумлён до t = ${fmt(HIST_DFI_SMALL, 1)}` : `шум не добавлен, модели только сказали t = ${fmt(HIST_DFI_SMALL, 1)}`),
  }));
  infer.push({cell: {sigma: 1, err: 0, tone: "s1"}, label: "t = 1",
    tip: "текущий чанк: модель расшумляет его из чистого шума, глядя на свою историю"});
  return [train, infer];
}

const HIST_DFI_ROWS = [
  {title: "На обучении", note: "история из GT, у каждого чанка свой случайный t",
    side: () => ["уровни шума от 0 до 1, часто большие", "искажение истории — гауссов шум"]},
  {title: "На инференсе", note: `история из своих чанков, у всех метка t = ${fmt(HIST_DFI_SMALL, 1)}`,
    side: () => [
      "уровень шума почти нулевой",
      "искажение истории — собственные ошибки модели",
      histDfiState.mode === "noise" ? `латент честно подшумлён до t = ${fmt(HIST_DFI_SMALL, 1)}` : "шум не добавлен, меняется только метка",
    ]},
];

function drawHistDfiRow(svg, g, row, cells, y, r) {
  const {cell: w, H, side} = HIST_DFI;
  const title = text(g, HIST_DFI.x0, y - 44, row.title, {class: "row-title"});
  text(g, HIST_DFI.x0 + title.getComputedTextLength() + 14, y - 44, row.note, {});
  cells.forEach(({cell, label, tip}, c) => {
    const x = histDfiX(c);
    histDrawCell(svg, g, cell, [x, y, w, H], `hist-dfi-${r}-${c}-${histDfiState.mode}`);
    text(g, x + w / 2, y - 10, label, {class: "tick", "text-anchor": "middle"});
    const hit = el("rect", {x, y, width: w, height: H, class: "hit"}, g);
    hit.addEventListener("mousemove", ev => showTip(ev, tip));
    hit.addEventListener("mouseleave", hideTip);
  });
  const last = histDfiX(HIST_DFI_HISTORY - 1) + w, cur = histDfiX(HIST_DFI_HISTORY);
  bracket(svg, g, histDfiX(0) + 2, last - 2, y + H + 10, "история", {key: `hist-dfi-b-hist-${r}`});
  bracket(svg, g, cur + 2, cur + w - 2, y + H + 10, "текущий", {key: `hist-dfi-b-cur-${r}`});
  row.side().forEach((line, i) => text(g, side, y + 14 + 24 * i, line, {class: i === 0 ? "note" : ""}));
}

function drawHistDfInference() {
  const svg = document.getElementById("history-dfi");
  svg.innerHTML = "";
  const g = el("g", {}, svg);
  histDrawLegend(svg, g);
  histDfiCells().forEach((cells, r) => drawHistDfiRow(svg, g, HIST_DFI_ROWS[r], cells, HIST_DFI.rows[r], r));
  svg.setAttribute("viewBox", `0 0 ${HIST_DFI.W} ${HIST_DFI.height}`);
}

function setupHistDfInference() {
  tabs("history-dfi-mode", {label: "только метка", noise: "подшумить"}, histDfiState, "mode", drawHistDfInference);
}

// ---- Figure: error at inference after teacher forcing and after Resampling Forcing (Fig. 3) ----
// A line stands for the GT distribution, a grey circle on it for the closest GT frame, depth below it for the error.
// Teacher forcing builds every prediction on top of an erroneous history, so errors add up; Resampling Forcing
// trains on a history pushed off GT, so every prediction lands one model error away from GT.
const HIST_ERR = {W: 1040, split: 560, single: [270, 390], chains: [620, 720, 820, 920], depth: 28, dot: 12,
  rows: [{key: "tf", title: "Teacher forcing", top: 64, h: 176}, {key: "rf", title: "Resampling Forcing", top: 248, h: 124}]};

// The GT line sits low enough in its row for the row title and the labels above the line.
const histErrLine = row => row.top + 44;

function histErrGt(svg, g, x, y, key) {
  sketchEllipse(svg, g, [x, y, HIST_ERR.dot, HIST_ERR.dot], {key, tone: "s4", width: 2});
}
function histErrHistory(svg, g, x, y, key) {
  sketchEllipse(svg, g, [x, y, HIST_ERR.dot, HIST_ERR.dot], {key, tone: "s1", width: 2});
}
function histErrPred(svg, g, x, y, key) {
  sketchDot(svg, g, [x, y], {key, cls: "dot s1", size: HIST_ERR.dot});
}
function histErrDrop(svg, g, x, y1, y2, key) {
  sketch(svg, g, `M${x},${y1 + 8} V${y2 - 8}`, {key, tone: "s4", dash: [4, 4], width: 1.2});
}

// A curly brace from y1 down to y2 at x, with its label lines to the right.
function histErrBrace(svg, g, x, y1, y2, lines, key) {
  const m = (y1 + y2) / 2;
  sketch(svg, g, `M${x},${y1} Q${x + 7},${y1} ${x + 7},${y1 + 7} V${m - 6} Q${x + 7},${m} ${x + 13},${m}`
    + ` Q${x + 7},${m} ${x + 7},${m + 6} V${y2 - 7} Q${x + 7},${y2} ${x},${y2}`, {key, tone: "s2", width: 1.8, roughness: 0.4});
  lines.forEach((line, i) => text(g, x + 20, m + 5 + 16 * (i - (lines.length - 1) / 2), line, {class: "tick"}));
}

// A straight green arrow down: the error simulated on the history during training.
function histErrSimulation(svg, g, x, y1, y2) {
  sketch(svg, g, `M${x},${y1} V${y2}`, {key: "hist-err-sim", tone: "s3", width: 2});
  sketch(svg, g, `M${x - 5},${y2 - 8} L${x},${y2} L${x + 5},${y2 - 8}`, {key: "hist-err-sim-head", tone: "s3", width: 2});
  text(g, x - 10, (y1 + y2) / 2 + 4, "имитация ошибки", {class: "tick", "text-anchor": "end"});
}

function drawHistErrSingle(svg, g, row) {
  const {single: [hx, px], depth} = HIST_ERR, line = histErrLine(row), key = `hist-err-${row.key}-single`;
  sketch(svg, g, `M${hx - 50},${line} H${px + 60}`, {key: `${key}-line`, tone: "s4", width: 2.4, roughness: 0.3});
  text(g, hx, line - 16, "история", {class: "tick", "text-anchor": "middle"});
  text(g, px, line - 16, "предсказание", {class: "tick", "text-anchor": "middle"});
  const historyY = row.key === "rf" ? line + depth : line, predY = line + depth;
  if (row.key === "rf") {
    histErrGt(svg, g, hx, line, `${key}-hgt`);
    histErrDrop(svg, g, hx, line, historyY, `${key}-hdrop`);
    histErrSimulation(svg, g, hx - 16, line + 6, historyY - 4);
  }
  histErrHistory(svg, g, hx, historyY, `${key}-h`);
  histErrGt(svg, g, px, line, `${key}-pgt`);
  histErrDrop(svg, g, px, line, predY, `${key}-pdrop`);
  histErrPred(svg, g, px, predY, `${key}-p`);
  if (row.key === "rf") {
    arrow(svg, g, [hx + 6, historyY + 8], [(hx + px) / 2, historyY + 34], [px - 6, predY + 8], `${key}-step`);
    text(g, (hx + px) / 2, historyY + 42, "шаг инференса", {class: "tick", "text-anchor": "middle"});
  } else {
    arrow(svg, g, [hx, historyY + 8], [hx + 6, predY], [px - 10, predY], `${key}-step`);
    text(g, hx + 20, predY + 22, "шаг инференса", {class: "tick"});
  }
  histErrBrace(svg, g, px + 12, line, predY, ["ошибка модели"], `${key}-brace`);
}

function drawHistErrChain(svg, g, row) {
  const {chains, depth} = HIST_ERR, line = histErrLine(row), key = `hist-err-${row.key}-chain`;
  const depthOf = k => row.key === "tf" ? depth * (k + 1) : depth;
  sketch(svg, g, `M${chains[0] - 36},${line} H${chains[chains.length - 1] + 24}`, {key: `${key}-line`, tone: "s4", width: 2.4, roughness: 0.3});
  text(g, chains[0] - 36, line - 16, "распределение GT", {class: "tick"});
  chains.forEach((x, k) => {
    const y = line + depthOf(k), last = k === chains.length - 1;
    histErrGt(svg, g, x, line, `${key}-gt-${k}`);
    histErrDrop(svg, g, x, line, y, `${key}-drop-${k}`);
    if (last) histErrPred(svg, g, x, y, `${key}-p-${k}`);
    else histErrHistory(svg, g, x, y, `${key}-h-${k}`);
    if (last) return;
    const nx = chains[k + 1], ny = line + depthOf(k + 1);
    if (row.key === "tf") arrow(svg, g, [x, y + 8], [x + 6, ny], [nx - 10, ny], `${key}-step-${k}`);
    else arrow(svg, g, [x + 6, y + 8], [(x + nx) / 2, y + 34], [nx - 6, ny + 8], `${key}-step-${k}`);
  });
  const x = chains[chains.length - 1] + 12, bottom = line + depthOf(chains.length - 1);
  const label = row.key === "tf" ? ["накопленная", "ошибка"] : ["ограниченная", "ошибка"];
  histErrBrace(svg, g, x, line, bottom, label, `${key}-brace`);
}

function drawHistErrLegend(svg, g, y) {
  const items = [
    [(x, key) => histErrGt(svg, g, x, y - 5, key), "ближайший кадр из GT"],
    [(x, key) => histErrHistory(svg, g, x, y - 5, key), "история"],
    [(x, key) => histErrPred(svg, g, x, y - 5, key), "предсказание"],
  ];
  let x = 28;
  items.forEach(([draw, label], k) => {
    draw(x, `hist-err-lg-${k}`);
    const node = text(g, x + 16, y, label, {class: "tick"});
    x += 16 + node.getComputedTextLength() + 30;
  });
  text(g, HIST_ERR.W - 20, y, "глубина под линией — ошибка", {class: "tick", "text-anchor": "end"});
}

function drawHistErrors() {
  const svg = document.getElementById("history-err");
  svg.innerHTML = "";
  const g = el("g", {}, svg), {W, split, rows, single, chains} = HIST_ERR;
  drawHistErrLegend(svg, g, 20);
  text(g, (single[0] + single[1]) / 2, 50, "Один шаг", {class: "note", "text-anchor": "middle"});
  text(g, (chains[0] + chains[chains.length - 1]) / 2, 50, "Авторегрессионная генерация →", {class: "note", "text-anchor": "middle"});
  const bottom = rows[rows.length - 1].top + rows[rows.length - 1].h;
  el("line", {x1: split, x2: split, y1: 34, y2: bottom, class: "gridline"}, g);
  rows.forEach(row => {
    el("line", {x1: 20, x2: W - 20, y1: row.top - 6, y2: row.top - 6, class: "gridline"}, g);
    text(g, 20, row.top + 20, row.title, {class: "row-title"});
    drawHistErrSingle(svg, g, row);
    drawHistErrChain(svg, g, row);
  });
  svg.setAttribute("viewBox", `0 0 ${W} ${bottom + 10}`);
}

// ---- Figure: Resampling Forcing in two steps, resampling without gradient, then the teacher forcing mask ----
// Step 1 (Fig. 4a): the history chunks of a GT clip are noised to one shared t_s and denoised back by the current
// weights one by one, each with the chunks resampled before it as history. Step 2 (Fig. 4b,c): the teacher forcing
// mask with the resampled chunks as history.
const HIST_RF = {W: 1040, x0: 20, cx: 160, cell: 64, gap: 40, H: 56, rows: [120, 216, 312], mx: 650, my: 166};
const HIST_RF_SEED = 31;
const histRfState = {sample: 0, step: "1"};

// t_s of the shown training step: the first sample is the median of the shifted logit-normal, s / (1 + s).
const histRfLevel = () => histRfState.sample === 0
  ? HIST_RF_SHIFT / (1 + HIST_RF_SHIFT)
  : histResampleLevel(mulberry32(HIST_RF_SEED + histRfState.sample));

// How far resampled chunk c drifts from GT: deeper resampling rewrites more, and the error builds up chunk by chunk.
const histRfError = (ts, c) => Math.min(0.6, ts * (0.35 + 0.25 * c));

const histRfHistory = ts => ({
  key: `hist-rf-${histRfState.sample}`, cls: "s1", self: "s3", bracket: "история",
  cell: c => ({sigma: 0, err: histRfError(ts, c), tone: "s1"}),
  name: c => `пересэмплированный чанк ${c + 1}`,
  seen: `: это его история, дочищенная моделью с t = ${fmt(ts, 3)}`,
});

const histRfX = c => HIST_RF.cx + c * (HIST_RF.cell + HIST_RF.gap);

function histRfHover(g, [x, y, w, h], tip) {
  const hit = el("rect", {x, y, width: w, height: h, class: "hit"}, g);
  hit.addEventListener("mousemove", ev => showTip(ev, tip));
  hit.addEventListener("mouseleave", hideTip);
}

// The two upper rows: the GT chunks and the same chunks noised to the shared t_s.
function drawHistRfInputs(svg, g, ts) {
  const {x0, cell: w, H, rows} = HIST_RF;
  text(g, x0, rows[0] + H / 2 + 5, "из GT", {class: "tick"});
  text(g, x0, rows[1] + H / 2 + 5, `зашумить до t = ${fmt(ts, 3)}`, {class: "tick"});
  for (let c = 0; c < HIST_TF_CLEAN; c++) {
    const x = histRfX(c), key = `hist-rf-in-${histRfState.sample}-${c}`;
    text(g, x + w / 2, rows[0] - 8, `чанк ${c + 1}`, {class: "tick", "text-anchor": "middle"});
    histDrawCell(svg, g, {sigma: 0, err: 0, tone: "s3"}, [x, rows[0], w, H], `${key}-gt`);
    histDrawCell(svg, g, {sigma: ts, err: 0, tone: "s3"}, [x, rows[1], w, H], `${key}-noised`);
    arrow(svg, g, [x + w / 2, rows[0] + H + 6], [x + w / 2 + 6, (rows[0] + H + rows[1]) / 2], [x + w / 2, rows[1] - 6], `${key}-down`);
    histRfHover(g, [x, rows[0], w, H], `чанк ${c + 1} из GT`);
    histRfHover(g, [x, rows[1], w, H], `чанк ${c + 1} из GT, зашумлён до t = ${fmt(ts, 3)}, как и остальные`);
  }
}

// The resampled row at the moment chunk `now` is being denoised: earlier chunks are done, later ones wait.
function drawHistRfResampled(svg, g, ts, now) {
  const {x0, cell: w, H, rows} = HIST_RF, y = rows[2];
  text(g, x0, y + H / 2 + 5, "дочистить моделью", {class: "tick"});
  for (let c = 0; c < HIST_TF_CLEAN; c++) {
    const x = histRfX(c), key = `hist-rf-out-${histRfState.sample}-${c}`;
    if (c > now) {
      sketch(svg, g, roundedRect(x, y, w, H, 4), {key: `${key}-wait`, tone: "s4", dash: [5, 5], width: 1.1});
      text(g, x + w / 2, y + H / 2 + 5, "ещё нет", {class: "tick", "text-anchor": "middle"});
      continue;
    }
    histDrawCell(svg, g, {sigma: 0, err: histRfError(ts, c), tone: "s1"}, [x, y, w, H], key);
    arrow(svg, g, [x + w / 2, rows[1] + H + 6], [x + w / 2 + 6, (rows[1] + H + y) / 2], [x + w / 2, y - 6], `${key}-down`);
    const tip = c === 0
      ? `чанк 1 дочищен моделью без истории · отличие от GT ${fmt(histRfError(ts, c))}, иллюстрация`
      : `чанк ${c + 1} дочищен моделью при уже пересэмплированных чанках 1–${c} · отличие от GT ${fmt(histRfError(ts, c))}, иллюстрация`;
    histRfHover(g, [x, y, w, H], tip);
  }
  const x = histRfX(now);
  sketchEllipse(svg, g, [x + w / 2, y + H / 2, w + 26, H + 26], {key: `hist-rf-now-${now}`, tone: "ink"});
  if (now === 0) {
    text(g, x + w / 2, y + H + 30, "у первого чанка истории нет", {class: "note", "text-anchor": "start"});
    return;
  }
  const end = histRfX(now - 1) + w;
  bracket(svg, g, histRfX(0) + 2, end - 2, y + H + 10, `история чанка ${now + 1}`, {key: `hist-rf-b-hist-${now}`});
  arrow(svg, g, [end + 4, y + H + 12], [x - 6, y + H + 14], [x + 8, y + H + 2], `hist-rf-feed-${now}`);
}

function drawHistRfStep(svg, g, ts) {
  const {x0, cell: w, H, rows} = HIST_RF, now = Number(histRfState.step);
  text(g, x0, 64, "1. Пересэмплировать историю", {class: "row-title"});
  text(g, x0, 88, "чанк за чанком, 1 шаг Эйлера, без градиента", {});
  drawHistRfInputs(svg, g, ts);
  drawHistRfResampled(svg, g, ts, now);
  // Into the lower part of the mask's history rows, clear of their caption.
  const last = histRfX(HIST_TF_CLEAN - 1) + w, y = rows[2];
  const end = [HIST_RF.mx - 52, HIST_RF.my + HIST_TF_CLEAN * HIST_TF.cell - 12];
  arrow(svg, g, [last + 20, y + H / 2], [end[0] - 60, y + H / 2 - 6], end, "hist-rf-flow");
  return y + H + 86;
}

function drawHistRfLegend(svg, g, y) {
  const x = HIST_RF.x0;
  text(g, x, y - 22, "маска: клетка окрашена тем, на что смотрит строка", {class: "tick"});
  legendRow(svg, g, x, y, "s1", "цель смотрит на пересэмплированную историю", "hist-rf-lg-hist");
  legendRow(svg, g, x, y + 30, "s3", "и на саму себя, зашумлённый чанк из GT", "hist-rf-lg-self");
  legendRow(svg, g, x, y + 60, "s4", "строки истории — без лосса", "hist-rf-lg-clean");
  return y + 76;
}

function drawHistRf() {
  const svg = document.getElementById("history-rf");
  svg.innerHTML = "";
  const g = el("g", {}, svg);
  const ts = histRfLevel();
  histDrawLegend(svg, g);
  const below = drawHistRfStep(svg, g, ts);
  text(g, HIST_RF.mx - 130, 64, "2. Обучить с маской teacher forcing", {class: "row-title"});
  drawHistTfMatrix(svg, g, {mx: HIST_RF.mx, my: HIST_RF.my, labelX: HIST_RF.mx - 104, history: histRfHistory(ts)});
  const bottom = Math.max(drawHistRfLegend(svg, g, below), HIST_RF.my + HIST_TF_SLOTS * HIST_TF.cell + 16);
  svg.setAttribute("viewBox", `0 0 ${HIST_RF.W} ${bottom}`);
}

function setupHistRf() {
  const steps = Object.fromEntries(Array.from({length: HIST_TF_CLEAN}, (_, c) => [String(c), `чанк ${c + 1}`]));
  tabs("history-rf-step", steps, histRfState, "step", drawHistRf);
  document.getElementById("history-rf-next").addEventListener("click", () => {
    histRfState.sample += 1;
    drawHistRf();
  });
}

// ---- Figure: how the shift s moves the resampling level t_s (Eqs. 6–7, Fig. 7) ----
const HIST_TS = {W: 1040, x0: 64, y0: 40, w: 560, h: 260, yMax: 3, side: 690, height: 360};
const HIST_TS_SHIFTS = {
  "0.1": {s: 0.1, label: "s = 0,1", verdict: ["слабое пересэмплирование:", "история почти GT, ошибка копится"]},
  "0.6": {s: 0.6, label: "s = 0,6", verdict: ["значение авторов:", "баланс между накоплением и дрейфом"]},
  "3": {s: 3, label: "s = 3", verdict: ["сильное пересэмплирование:", "пропадает содержимое начала"]},
};
const histTsState = {shift: "0.6"};

const histShift = (t, s) => s * t / (1 + (s - 1) * t);
const histSigmoid = z => 1 / (1 + Math.exp(-z));

// Density of t_s = shift(t, s) for logit(t) ~ N(0, 1): the logit-normal density of t times dt/dt_s.
function histTsDensity(u, s) {
  const t = u / (s - (s - 1) * u), z = Math.log(t / (1 - t));
  return Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) / (t * (1 - t)) * s / (s - (s - 1) * u) ** 2;
}

// Quantile q of t_s: the shift is monotone, so it maps the logit-normal quantile directly.
const HIST_TS_Z = {0.1: -1.2816, 0.25: -0.6745, 0.5: 0, 0.75: 0.6745, 0.9: 1.2816};
const histTsQuantile = (q, s) => histShift(histSigmoid(HIST_TS_Z[q]), s);

function histTsAxes(g, px, py) {
  const {x0, y0, w, h, yMax} = HIST_TS;
  for (let v = 0; v <= 1.0001; v += 0.2) {
    el("line", {x1: px(v), x2: px(v), y1: y0 + h, y2: y0 + h + 5, class: "axisline"}, g);
    text(g, px(v), y0 + h + 20, tickLabel(v), {class: "tick", "text-anchor": "middle"});
  }
  for (let v = 0; v <= yMax; v++) {
    el("line", {x1: x0, x2: x0 + w, y1: py(v), y2: py(v), class: "gridline"}, g);
    text(g, x0 - 8, py(v) + 4, String(v), {class: "tick", "text-anchor": "end"});
  }
  el("line", {x1: x0, x2: x0 + w, y1: y0 + h, y2: y0 + h, class: "axisline"}, g);
  text(g, x0 + w, y0 + h + 44, "уровень пересэмплирования tₛ", {class: "tick", "text-anchor": "end"});
  // Zero resampling is the limit case of plain teacher forcing.
  text(g, px(0) - 4, y0 + h + 38, "↑ teacher forcing", {class: "tick"});
  text(g, x0 - 44, y0 - 16, "плотность", {class: "tick"});
}

function histTsCurve(svg, g, s, px, py, opts) {
  const {yMax} = HIST_TS, points = [];
  for (let u = 0.002; u < 0.999; u += 0.004) points.push([px(u), py(Math.min(yMax, histTsDensity(u, s)))]);
  return sketchLine(svg, g, points, opts);
}

function drawHistTsPlot(svg, g, current) {
  const {x0, y0, w, h, yMax} = HIST_TS;
  const px = v => x0 + v * w, py = v => y0 + h - v / yMax * h;
  histTsAxes(g, px, py);
  for (const [key, {s, label}] of Object.entries(HIST_TS_SHIFTS)) {
    if (key === histTsState.shift) continue;
    histTsCurve(svg, g, s, px, py, {key: `hist-ts-${key}`, cls: "s4", width: 1.4, dash: [5, 5]});
    const m = histTsQuantile(0.5, s);
    text(g, px(m), py(Math.min(yMax, histTsDensity(m, s))) - 10, label, {class: "tick", "text-anchor": "middle"});
  }
  const {s} = current, median = histTsQuantile(0.5, s);
  histTsCurve(svg, g, s, px, py, {key: `hist-ts-main-${histTsState.shift}`, cls: "s1", width: 2.6});
  el("line", {x1: px(median), x2: px(median), y1: y0 + 20, y2: y0 + h, class: "guide"}, g);
  text(g, px(median) + 6, y0 + 34, `медиана ${fmt(median, 3)}`, {class: "note"});
  let peak = 0, at = 0;
  for (let u = 0.002; u < 0.999; u += 0.002) if (histTsDensity(u, s) > peak) [peak, at] = [histTsDensity(u, s), u];
  if (peak > yMax) text(g, px(at) + 8, py(yMax) + 16, `↑ пик ${fmt(peak, 1)}`, {class: "tick"});
}

function drawHistTsSide(svg, g, current) {
  const {side, y0} = HIST_TS, {s, label, verdict} = current;
  text(g, side, y0 + 6, `сдвиг ${label}`, {class: "row-title"});
  const quartiles = [0.25, 0.5, 0.75];
  text(g, side, y0 + 40, "чанк перед дочисткой: квартили tₛ", {});
  quartiles.forEach((q, k) => {
    const t = histTsQuantile(q, s), x = side + k * 92;
    histDrawCell(svg, g, {sigma: t, err: 0, tone: "s3"}, [x, y0 + 56, 64, 64], `hist-ts-q-${histTsState.shift}-${k}`);
    text(g, x + 32, y0 + 140, fmt(t), {class: "tick", "text-anchor": "middle"});
  });
  const share = (lo, hi) => Math.round(100 * (histTsCdf(hi, s) - histTsCdf(lo, s)));
  text(g, side, y0 + 176, `tₛ < 0,2 в ${share(0, 0.2)} % шагов, tₛ > 0,6 в ${share(0.6, 1)} %`, {});
  verdict.forEach((line, i) => text(g, side, y0 + 212 + 24 * i, line, {class: i === 0 ? "note" : ""}));
}

// P(t_s < u): invert the shift and take the normal CDF of the logit.
function histTsCdf(u, s) {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const t = u / (s - (s - 1) * u), z = Math.log(t / (1 - t));
  return 0.5 * (1 + histErf(z / Math.SQRT2));
}

// Abramowitz–Stegun 7.1.26, accurate to 1.5e-7: plenty for a percentage.
function histErf(x) {
  const sign = Math.sign(x), a = Math.abs(x), t = 1 / (1 + 0.3275911 * a);
  const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  return sign * (1 - poly * Math.exp(-a * a));
}

function drawHistTs() {
  const svg = document.getElementById("history-ts");
  svg.innerHTML = "";
  const g = el("g", {}, svg), current = HIST_TS_SHIFTS[histTsState.shift];
  drawHistTsPlot(svg, g, current);
  drawHistTsSide(svg, g, current);
  svg.setAttribute("viewBox", `0 0 ${HIST_TS.W} ${HIST_TS.height}`);
}

function setupHistTs() {
  const options = Object.fromEntries(Object.entries(HIST_TS_SHIFTS).map(([key, {label}]) => [key, label]));
  tabs("history-ts-shift", options, histTsState, "shift", drawHistTs);
}

// ---- Figure: BAgger turns a drifting rollout into a corrective one by reversing it in time (Fig. 2) ----
// Chunk 1 is GT, chunks 2–7 are the model's own rollout and drift further from GT. Reversed, the clip starts in the
// worst state and walks back to GT; the four most drifted chunks become clean history, the last three carry the loss.
const HIST_BAG = {W: 1040, x0: 150, step: 94, cell: 72, H: 56, line: 84, depth: 15, row: 238, side: 820};
const HIST_BAG_CHUNKS = 7, HIST_BAG_HISTORY = 4;
// Drift of chunk c (0 is the GT chunk) in units of the depth step; the band shares are an illustration.
const histBagDrift = c => c;
const histBagErr = c => Math.min(0.62, 0.1 * c);
const histBagState = {mode: "forward"};

// Chunk indices in screen order: the rollout as generated, or reversed in time.
const histBagOrder = () => {
  const order = Array.from({length: HIST_BAG_CHUNKS}, (_, c) => c);
  return histBagState.mode === "forward" ? order : order.reverse();
};
const histBagX = slot => HIST_BAG.x0 + slot * HIST_BAG.step;
const histBagTex = c => c === 0 ? "\\mathbf{x}^{1}" : `\\hat{\\mathbf{x}}^{${c + 1}}`;
const histBagPlain = c => c === 0 ? "x1" : `x̂${c + 1}`;

function drawHistBagDrift(svg, g, order) {
  const {line, depth, cell} = HIST_BAG, mid = slot => histBagX(slot) + cell / 2;
  sketch(svg, g, `M${histBagX(0) - 20},${line} H${histBagX(HIST_BAG_CHUNKS - 1) + cell + 20}`, {key: "hist-bag-line", tone: "s4", width: 2.4, roughness: 0.3});
  text(g, 20, line + 5, "распределение GT", {class: "tick"});
  text(g, 20, line + 60, "глубина — ошибка", {class: "tick"});
  order.forEach((c, slot) => {
    const x = mid(slot), y = line + depth * histBagDrift(c);
    if (c > 0) sketch(svg, g, `M${x},${line + 7} V${y - 7}`, {key: `hist-bag-drop-${c}`, tone: "s4", dash: [4, 4], width: 1.2});
    sketchDot(svg, g, [x, y], {key: `hist-bag-dot-${c}`, cls: `dot ${c === 0 ? "s3" : "s1"}`, size: 12});
    if (slot === 0) return;
    const prev = order[slot - 1], py = line + depth * histBagDrift(prev);
    arrow(svg, g, [mid(slot - 1) + 8, py], [(mid(slot - 1) + x) / 2, (py + y) / 2 - 8], [x - 9, y], `hist-bag-step-${histBagState.mode}-${slot}`);
  });
}

function drawHistBagRow(svg, g, order) {
  const {row, cell: w, H} = HIST_BAG, forward = histBagState.mode === "forward";
  order.forEach((c, slot) => {
    const x = histBagX(slot), cell = c === 0 ? {sigma: 0, err: 0, tone: "s3"} : {sigma: 0, err: histBagErr(c), tone: "s1"};
    histDrawCell(svg, g, cell, [x, row, w, H], `hist-bag-cell-${c}`);
    mathLabel(g, x + w / 2, row - 12, histBagTex(c), histBagPlain(c), "middle");
    const role = forward ? "" : slot < HIST_BAG_HISTORY ? " · история: подаётся чистой, лосса нет" : " · на нём считается лосс";
    const what = c === 0 ? "чанк из GT, с него начинается прогон" : `чанк ${c + 1} прогона, ошибка ${fmt(histBagErr(c))} (иллюстрация)`;
    const hit = el("rect", {x, y: row, width: w, height: H, class: "hit"}, g);
    hit.addEventListener("mousemove", ev => showTip(ev, what + role));
    hit.addEventListener("mouseleave", hideTip);
  });
  const y = row + H + 10, end = slot => histBagX(slot) + w;
  if (forward) {
    bracket(svg, g, histBagX(0) + 2, end(0) - 2, y, "старт из GT", {key: "hist-bag-b-gt"});
    bracket(svg, g, histBagX(1) + 2, end(HIST_BAG_CHUNKS - 1) - 2, y, "6 чанков генерирует модель", {key: "hist-bag-b-roll"});
  } else {
    bracket(svg, g, histBagX(0) + 2, end(HIST_BAG_HISTORY - 1) - 2, y, "история, без лосса", {key: "hist-bag-b-hist"});
    bracket(svg, g, histBagX(HIST_BAG_HISTORY) + 2, end(HIST_BAG_CHUNKS - 1) - 2, y, "лосс", {key: "hist-bag-b-loss"});
  }
  text(g, 20, row + H / 2 + 5, forward ? "прогон" : "ролик для обучения", {class: "tick"});
}

const HIST_BAG_NOTES = {
  forward: ["прямой прогон", "старт с чанка GT,", "дальше ошибка растёт"],
  reversed: ["развёрнутый ролик", "старт в худшем состоянии,", "финиш — чанк GT", "в промпте «in reverse»"],
};

function drawHistBagger() {
  const svg = document.getElementById("history-bagger");
  svg.innerHTML = "";
  const g = el("g", {}, svg), order = histBagOrder();
  histDrawLegend(svg, g);
  drawHistBagDrift(svg, g, order);
  drawHistBagRow(svg, g, order);
  HIST_BAG_NOTES[histBagState.mode].forEach((line, i) => text(g, HIST_BAG.side, HIST_BAG.line + 6 + 24 * i, line, {class: i === 0 ? "note" : ""}));
  text(g, HIST_BAG.side, HIST_BAG.row + HIST_BAG.H + 4, histBagState.mode === "forward" ? "время →" : "время ролика →", {class: "tick"});
  svg.setAttribute("viewBox", `0 0 ${HIST_BAG.W} ${HIST_BAG.row + HIST_BAG.H + 40}`);
}

function setupHistBagger() {
  tabs("history-bagger-mode", {forward: "прямой прогон", reversed: "развёрнутый"}, histBagState, "mode", drawHistBagger);
}

// ---- Figure: BAgger rounds (Fig. 4, Alg. 1, Sec. 4) ----
// Every round rolls out the current model, reverses the rollouts, adds 27K of them to the 55K GT clips and the
// earlier rounds, and retrains from the base model on all of it. Verdicts per round follow Fig. 6.
const HIST_ROUND = {W: 1040, boxY: 40, boxH: 66, barY: 236, barH: 46, x0: 20, x1: 1020};
const HIST_ROUND_GT = 55, HIST_ROUND_ADD = 27, HIST_ROUNDS = 3;
const HIST_ROUND_STEPS = [
  ["прогнать текущую модель:", "чанк GT + 6 своих"],
  ["развернуть во времени,", "пометить «in reverse»"],
  [`добавить ${HIST_ROUND_ADD}K роликов`, "к датасету"],
  ["обучить заново", "на всём датасете"],
];
const HIST_ROUND_VERDICTS = [
  "только GT (Diffusion Forcing): к 30 с кадры перенасыщены",
  "раунд 1: модель перекорректирует, кадры блёклые",
  "раунд 2: цвет и контраст выравниваются",
  "раунд 3: возвращаются детали, ролик стабильнее во времени",
];
const histRoundState = {round: "0"};

function drawHistRoundLoop(svg, g) {
  const {boxY, boxH, x0, x1} = HIST_ROUND, n = HIST_ROUND_STEPS.length, gap = 40;
  const w = (x1 - x0 - gap * (n - 1)) / n, bx = k => x0 + k * (w + gap);
  HIST_ROUND_STEPS.forEach((lines, k) => {
    sketch(svg, g, roundedRect(bx(k), boxY, w, boxH, 10), {key: `hist-round-box-${k}`, width: 1.4});
    lines.forEach((line, i) => text(g, bx(k) + w / 2, boxY + 28 + 20 * i, line, {"text-anchor": "middle", class: i === 0 ? "note" : ""}));
    if (k < n - 1) arrow(svg, g, [bx(k) + w + 6, boxY + boxH / 2], [bx(k) + w + gap / 2, boxY + boxH / 2 - 6], [bx(k + 1) - 6, boxY + boxH / 2], `hist-round-arrow-${k}`);
  });
  // Back from training to the next rollout: the loop that makes it a round.
  const y = boxY + boxH;
  arrow(svg, g, [bx(n - 1) + w / 2, y + 6], [(bx(0) + bx(n - 1) + w) / 2, y + 70], [bx(0) + w / 2, y + 6], "hist-round-back");
  text(g, (bx(0) + bx(n - 1) + w) / 2, y + 30, "следующий раунд", {class: "tick", "text-anchor": "middle"});
}

// A strip of 7 tiny chunks inside a dataset block: GT clips are all green, a reversed rollout ends in its GT chunk.
function drawHistRoundStrip(svg, g, x, y, round, key) {
  const n = HIST_BAG_CHUNKS, w = 14, gap = 3;
  for (let c = 0; c < n; c++) {
    const gt = round === 0 || c === n - 1;
    // Rollouts of later rounds drift less, so their bands are thinner (illustration).
    const err = gt ? 0 : (0.12 + 0.06 * (n - 2 - c)) * (1 - 0.25 * (round - 1));
    histDrawCell(svg, g, {sigma: 0, err, tone: gt ? "s3" : "s1"}, [x + c * (w + gap), y, w, 22], `${key}-${c}`);
  }
}

function drawHistRoundData(svg, g) {
  const {barY, barH, x0, x1} = HIST_ROUND, round = Number(histRoundState.round);
  const total = HIST_ROUND_GT + HIST_ROUNDS * HIST_ROUND_ADD, scale = (x1 - x0) / total;
  const blocks = [{size: HIST_ROUND_GT, round: 0, label: `ролики GT, ${HIST_ROUND_GT}K`}]
    .concat(Array.from({length: HIST_ROUNDS}, (_, k) => ({size: HIST_ROUND_ADD, round: k + 1, label: `прогоны раунда ${k + 1}, ${HIST_ROUND_ADD}K`})));
  const used = HIST_ROUND_GT + round * HIST_ROUND_ADD;
  text(g, x0, barY - 14, `датасет, на котором обучается модель раунда ${round}: ${used}K роликов`, {class: "note"});
  let x = x0;
  blocks.forEach(block => {
    const w = block.size * scale - 6, key = `hist-round-data-${block.round}`;
    if (block.round <= round) {
      sketch(svg, g, roundedRect(x, barY, w, barH, 6), {key: `${key}-frame`, tone: block.round === 0 ? "s3" : "s1", width: 1.6});
      drawHistRoundStrip(svg, g, x + 12, barY + 12, block.round, key);
    } else {
      sketch(svg, g, roundedRect(x, barY, w, barH, 6), {key: `${key}-wait`, tone: "s4", dash: [5, 5], width: 1.1});
    }
    text(g, x + 4, barY + barH + 18, block.label, {class: "tick"});
    x += w + 6;
  });
  text(g, x0, barY + barH + 50, HIST_ROUND_VERDICTS[round], {class: "note"});
}

function drawHistRounds() {
  const svg = document.getElementById("history-bagger-rounds");
  svg.innerHTML = "";
  const g = el("g", {}, svg);
  histDrawLegend(svg, g);
  drawHistRoundLoop(svg, g);
  drawHistRoundData(svg, g);
  svg.setAttribute("viewBox", `0 0 ${HIST_ROUND.W} ${HIST_ROUND.barY + HIST_ROUND.barH + 64}`);
}

function setupHistRounds() {
  const options = Object.fromEntries(Array.from({length: HIST_ROUNDS + 1}, (_, k) => [String(k), k === 0 ? "до BAgger" : `раунд ${k}`]));
  tabs("history-bagger-round", options, histRoundState, "round", drawHistRounds);
}

// ---- Figure: the seam between a rewritten history and a GT target (Fréchet Forcing v1, Sec. 5.4, Table 4) ----
// A 1D "scene state" over 4 history chunks and the target chunk (illustration). The model's rewritten history departs
// from GT, the target stays GT, so the sample jumps at the seam. The measured ratio is the change across a chunk
// boundary over the change between frames within a chunk, frames 1–125 after 150 fine-tuning steps; 1 means no
// redraw. The GT-history value (1.10) and the untuned base (1.16) come from the text of Sec. 5.4.
const HIST_SEAM = {W: 1040, x0: 40, cw: 104, base: 300, scale: 62, labelX: 650, plotX: 878, plotW: 130, rowTop: 136, rowGap: 34};
const HIST_SEAM_HISTORY = 4;
const HIST_SEAM_MODES = {
  gt: {tab: "из GT", row: "история из GT", ratio: 1.10, amp: 0, own: 0,
    verdict: ["история из GT, и цель её продолжает: скачка почти нет"]},
  t04: {tab: "переписана, tₛ = 0,4", row: "переписана, tₛ = 0,4", ratio: 1.20, amp: 0.45, own: HIST_SEAM_HISTORY,
    verdict: ["история отошла от GT, а цель осталась из GT:", "лосс учит модель перерисовывать сцену на стыке"]},
  t07: {tab: "переписана, tₛ = 0,7", row: "переписана, tₛ = 0,7", ratio: 1.31, amp: 0.8, own: HIST_SEAM_HISTORY,
    verdict: ["чем глубже модель переписала историю,", "тем больше скачок, которому учит лосс"]},
  last: {tab: "tₛ = 0,7, последний чанк из GT", row: "tₛ = 0,7, последний из GT", ratio: 1.07, amp: 0.8, own: HIST_SEAM_HISTORY - 1,
    verdict: ["скачок остался внутри истории, где лосса нет;", "цель продолжает последний чанк, стык гладкий"]},
};
// Rows without a tab: the model before fine-tuning; real video is the reference line.
const HIST_SEAM_BASE = {row: "исходная модель", ratio: 1.16};
const HIST_SEAM_REAL = 1.03;
const histSeamState = {mode: "t07"};

const histSeamGt = t => 0.28 * t + 0.18 * Math.sin(1.4 * t);
const histSeamX = t => HIST_SEAM.x0 + t * HIST_SEAM.cw;
const histSeamY = s => HIST_SEAM.base - HIST_SEAM.scale * s;

function histSeamCurve(from, to, state) {
  const n = 16;
  return Array.from({length: n + 1}, (_, k) => {
    const t = from + (to - from) * k / n;
    return [histSeamX(t), histSeamY(state(t))];
  });
}

function drawHistSeamLegend(svg, g) {
  const items = [["s3", null, "GT в примере"], ["s3", [5, 5], "GT, которого в примере нет"], ["s1", null, "история, переписанная моделью"], ["s2", null, "скачок"]];
  let x = 20;
  items.forEach(([cls, dash, label], k) => {
    sketchLine(svg, g, [[x, 16], [x + 26, 16]], {key: `hist-seam-legend-${k}`, cls, width: dash ? 1.3 : 2.6, dash});
    const node = text(g, x + 34, 21, label, {class: "tick"});
    x += 34 + node.getComputedTextLength() + 26;
  });
}

function drawHistSeamPlot(svg, g, mode) {
  const {base} = HIST_SEAM, top = 104, end = HIST_SEAM_HISTORY + 1;
  text(g, histSeamX(0), top - 10, "состояние сцены (иллюстрация)", {class: "tick"});
  for (let c = 0; c <= end; c++) el("line", {x1: histSeamX(c), x2: histSeamX(c), y1: top, y2: base + 4, class: "guide"}, g);
  const own = t => histSeamGt(t) + mode.amp * (0.55 + 0.45 * t / HIST_SEAM_HISTORY);
  for (let c = 0; c < end; c++) {
    const inSample = c >= mode.own;
    sketchLine(svg, g, histSeamCurve(c, c + 1, histSeamGt), {key: `hist-seam-gt-${c}`, cls: "s3", width: inSample ? 2.6 : 1.3, dash: inSample ? null : [5, 5]});
    if (!inSample) sketchLine(svg, g, histSeamCurve(c, c + 1, own), {key: `hist-seam-own-${c}`, cls: "s1", width: 2.6});
  }
  if (mode.own > 0) {
    const t = mode.own, x = histSeamX(t), y1 = histSeamY(own(t)), y2 = histSeamY(histSeamGt(t));
    sketch(svg, g, `M${x},${y1} V${y2}`, {key: "hist-seam-jump", tone: "s2", width: 3});
    text(g, x, y1 - 12, mode.own === HIST_SEAM_HISTORY ? "скачок на стыке" : "скачок внутри истории", {class: "note", "text-anchor": "middle"});
  }
  const y = base + 20;
  bracket(svg, g, histSeamX(0) + 2, histSeamX(HIST_SEAM_HISTORY) - 2, y, "история", {key: "hist-seam-b-hist"});
  bracket(svg, g, histSeamX(HIST_SEAM_HISTORY) + 2, histSeamX(end) - 2, y, "цель из GT", {key: "hist-seam-b-target"});
  mode.verdict.forEach((line, i) => text(g, histSeamX(0), base + 76 + 22 * i, line, {class: "note"}));
}

// Measured seam ratios as a dot plot; the axis starts at the no-redraw level, so it is marked.
function drawHistSeamSide(svg, g, current) {
  const {labelX, plotX, plotW, rowTop, rowGap} = HIST_SEAM, lo = 0.95, hi = 1.4;
  const px = v => plotX + (v - lo) / (hi - lo) * plotW;
  text(g, labelX, 72, "скачок на стыке после дообучения", {class: "note"});
  text(g, labelX, 94, "изменение на стыке / внутри чанка", {class: "tick"});
  const rows = [["base", HIST_SEAM_BASE], ...Object.entries(HIST_SEAM_MODES)], last = rowTop + rowGap * (rows.length - 1);
  el("line", {x1: px(HIST_SEAM_REAL), x2: px(HIST_SEAM_REAL), y1: rowTop - 16, y2: last + 14, class: "guide"}, g);
  rows.forEach(([key, mode], k) => {
    const y = rowTop + rowGap * k, on = key === current;
    text(g, labelX, y + 5, mode.row, {class: on ? "note" : "tick"});
    sketchDot(svg, g, [px(mode.ratio), y], {key: `hist-seam-dot-${key}`, cls: `dot ${on ? "s2" : "s4"}`, size: on ? 13 : 10});
    text(g, px(mode.ratio) + 11, y + 5, fmt(mode.ratio), {class: on ? "note" : "tick"});
  });
  [1, 1.1, 1.2, 1.3, 1.4].forEach(v => text(g, px(v), last + 34, fmt(v, 1), {class: "tick", "text-anchor": "middle"}));
  text(g, px(HIST_SEAM_REAL), last + 56, `реальное видео: ${fmt(HIST_SEAM_REAL)}`, {class: "tick", "text-anchor": "middle"});
}

function drawHistSeam() {
  const svg = document.getElementById("history-seam");
  svg.innerHTML = "";
  const g = el("g", {}, svg), mode = HIST_SEAM_MODES[histSeamState.mode];
  drawHistSeamLegend(svg, g);
  drawHistSeamPlot(svg, g, mode);
  drawHistSeamSide(svg, g, histSeamState.mode);
  svg.setAttribute("viewBox", `0 0 ${HIST_SEAM.W} ${HIST_SEAM.base + 110}`);
}

function setupHistSeam() {
  const options = Object.fromEntries(Object.entries(HIST_SEAM_MODES).map(([key, mode]) => [key, mode.tab]));
  tabs("history-seam-mode", options, histSeamState, "mode", drawHistSeam);
}

// ---- Figure: where the target comes from once the history is the model's own ----
// Resampling Forcing keeps the GT chunk; BAgger takes the next chunks of the same reversed rollout; Clean Forcing takes
// the frozen model's velocity at the same noisy state under a clean history (Eq. 4); a distribution loss drops the
// paired target. CLIP-FD values: Fréchet Forcing v1, Table 2, DROID, frames 2,997–4,001.
const HIST_TGT = {W: 1040, x0: 170, step: 74, cell: 64, H: 44, rowA: 64, rowB: 176, side: 780, height: 282};
const HIST_TGT_MODES = {rf: "Resampling Forcing", bagger: "BAgger", clean: "Clean Forcing", dist: "лосс на распределение"};
const HIST_TGT_FD = [["базовая модель", 431, "s4"], ["flow matching на своей истории", 401, "s4"], ["+ лоссы на распределение", 44, "s1"]];
const histTgtState = {mode: "rf"};

const histTgtX = slot => HIST_TGT.x0 + slot * HIST_TGT.step;
const histTgtEnd = slot => histTgtX(slot) + HIST_TGT.cell;
const histTgtMid = slot => histTgtX(slot) + HIST_TGT.cell / 2;
const HIST_TGT_GT = {sigma: 0, err: 0, tone: "s3"};
const histTgtOwn = err => ({sigma: 0, err, tone: "s1"});

function histTgtRow(svg, g, cells, y, title, key) {
  text(g, 20, y + HIST_TGT.H / 2 + 5, title, {class: "tick"});
  cells.forEach((cell, slot) => histDrawCell(svg, g, cell, [histTgtX(slot), y, HIST_TGT.cell, HIST_TGT.H], `${key}-${slot}`));
}

function histTgtSpans(svg, g, y, spans, key) {
  spans.forEach(([from, to, label], k) => bracket(svg, g, histTgtX(from) + 2, histTgtEnd(to) - 2, y + HIST_TGT.H + 10, label, {key: `${key}-${k}`}));
}

function histTgtNotes(g, lines) {
  lines.forEach((line, i) => text(g, HIST_TGT.side, HIST_TGT.rowA + 16 + 24 * i, line, {class: i === 0 ? "note" : ""}));
}

function drawHistTgtRf(svg, g) {
  const {rowA, rowB, H} = HIST_TGT, errs = [0.14, 0.2, 0.17, 0.24];
  histTgtRow(svg, g, Array(5).fill(HIST_TGT_GT), rowA, "ролик из GT", "hist-tgt-rf-a");
  histTgtRow(svg, g, errs.map(histTgtOwn).concat([HIST_TGT_GT]), rowB, "пример", "hist-tgt-rf-b");
  for (let slot = 0; slot < 5; slot++) {
    const x = histTgtMid(slot);
    arrow(svg, g, [x, rowA + H + 6], [x + 8, (rowA + H + rowB) / 2], [x, rowB - 6], `hist-tgt-rf-arrow-${slot}`);
  }
  histTgtSpans(svg, g, rowB, [[0, 3, "история, переписанная моделью"], [4, 4, "цель"]], "hist-tgt-rf-b");
  histTgtNotes(g, ["цель — чанк из GT", "годится, пока история", "близка к GT: малый tₛ"]);
}

function drawHistTgtBagger(svg, g) {
  const {rowA, rowB, H} = HIST_TGT, n = HIST_BAG_CHUNKS;
  const cellOf = c => c === 0 ? HIST_TGT_GT : histTgtOwn(histBagErr(c));
  const forward = Array.from({length: n}, (_, c) => c);
  histTgtRow(svg, g, forward.map(cellOf), rowA, "прогон", "hist-tgt-bag-a");
  histTgtRow(svg, g, forward.slice().reverse().map(cellOf), rowB, "развёрнутый", "hist-tgt-bag-b");
  const x = HIST_TGT.x0 - 18, mid = (rowA + H + rowB) / 2;
  arrow(svg, g, [x, rowA + H / 2], [x - 46, mid], [x, rowB + H / 2], "hist-tgt-bag-turn");
  text(g, 20, mid + 5, "развернуть", {class: "tick"});
  histTgtSpans(svg, g, rowB, [[0, HIST_BAG_HISTORY - 1, "история, без лосса"], [HIST_BAG_HISTORY, n - 1, "цель"]], "hist-tgt-bag-b");
  histTgtNotes(g, ["цель — следующие чанки", "того же прогона: она", "продолжает историю", "по построению"]);
}

function drawHistTgtClean(svg, g) {
  const {rowA, rowB, H} = HIST_TGT, history = 3, noisy = {sigma: 0.6, err: 0.45, tone: "s1"};
  const boxX = histTgtEnd(history) + 28, boxW = 184, outX = boxX + boxW + 18;
  const rows = [
    [rowA, "прогон", [0.3, 0.4, 0.5].map(histTgtOwn), "модель + LoRA", "v"],
    [rowB, "чистый ролик", Array(history).fill(HIST_TGT_GT), "замороженная модель", "v*"],
  ];
  rows.forEach(([y, title, cells, box, out], r) => {
    histTgtRow(svg, g, cells.concat([noisy]), y, title, `hist-tgt-clean-${r}`);
    arrow(svg, g, [histTgtEnd(history) + 4, y + H / 2], [boxX - 12, y + H / 2 - 4], [boxX - 4, y + H / 2], `hist-tgt-clean-in-${r}`);
    sketch(svg, g, roundedRect(boxX, y, boxW, H, 8), {key: `hist-tgt-clean-box-${r}`, width: 1.4});
    text(g, boxX + boxW / 2, y + H / 2 + 5, box, {"text-anchor": "middle", class: "note"});
    text(g, outX, y + H / 2 + 6, out, {class: "note"});
  });
  const mid = (rowA + H + rowB) / 2;
  text(g, histTgtMid(history), mid + 5, "одно и то же шумное состояние", {class: "tick", "text-anchor": "middle"});
  arrow(svg, g, [outX + 8, rowB - 4], [outX + 16, mid], [outX + 8, rowA + H + 4], "hist-tgt-clean-loss");
  text(g, outX + 24, mid + 5, "лосс", {class: "note"});
  histTgtNotes(g, ["цель — скорость той же", "модели при чистой", "истории; шумное состояние", "общее, и цель подходит", "к истории"]);
}

function histTgtClips(svg, g, x, tone, key) {
  const w = 24, gap = 4, n = 6;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < n; c++) {
      const cell = tone === "s3" ? HIST_TGT_GT : histTgtOwn(0.12 + 0.07 * ((c + 2 * r) % 5));
      histDrawCell(svg, g, cell, [x + c * (w + gap), HIST_TGT.rowA + r * 28, w, 20], `${key}-${r}-${c}`);
    }
  }
  return x + n * (w + gap) - gap;
}

function drawHistTgtDist(svg, g) {
  const {rowA, rowB, x0} = HIST_TGT, right = 520;
  text(g, x0, rowA - 12, "ролики модели", {class: "tick"});
  text(g, right, rowA - 12, "ролики из данных или учителя", {class: "tick"});
  const leftEnd = histTgtClips(svg, g, x0, "s1", "hist-tgt-dist-own");
  histTgtClips(svg, g, right, "s3", "hist-tgt-dist-gt");
  const y = rowA + 34;
  arrow(svg, g, [leftEnd + 14, y], [(leftEnd + right) / 2, y - 10], [right - 14, y], "hist-tgt-dist-compare");
  text(g, (leftEnd + right) / 2, y - 16, "похожи?", {class: "note", "text-anchor": "middle"});
  text(g, x0, rowB - 6, "CLIP-FD на кадрах 3000–4000, меньше — лучше (Fréchet Forcing)", {class: "tick"});
  const barX = 470, scale = 260 / 431;
  HIST_TGT_FD.forEach(([label, value, cls], k) => {
    const by = rowB + 8 + 28 * k;
    text(g, x0, by + 14, label, {class: k === HIST_TGT_FD.length - 1 ? "note" : ""});
    sketchRect(svg, g, [barX, by, value * scale, 18], {key: `hist-tgt-dist-bar-${k}`, cls: `shape ${cls}`});
    text(g, barX + value * scale + 8, by + 14, String(value), {class: "tick"});
  });
  histTgtNotes(g, ["парной цели нет:", "ролик модели сравнивают", "с роликами из данных", "или учителя: DMD, GAN,", "расстояние Фреше"]);
}

const HIST_TGT_DRAW = {rf: drawHistTgtRf, bagger: drawHistTgtBagger, clean: drawHistTgtClean, dist: drawHistTgtDist};

function drawHistTargets() {
  const svg = document.getElementById("history-targets");
  svg.innerHTML = "";
  const g = el("g", {}, svg);
  histDrawLegend(svg, g);
  HIST_TGT_DRAW[histTgtState.mode](svg, g);
  svg.setAttribute("viewBox", `0 0 ${HIST_TGT.W} ${HIST_TGT.height}`);
}

function setupHistTargets() {
  tabs("history-targets-mode", HIST_TGT_MODES, histTgtState, "mode", drawHistTargets);
}
