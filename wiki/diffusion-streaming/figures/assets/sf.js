// Figures of the Self Forcing note. Relies on the shared helpers of figures.js; every name here starts with sf/SF_.

// ---- Video constants of the Self Forcing setup ----
// Wan2.1: a latent is 4 video frames at 16 fps, except the first one, which encodes a single frame;
// a 5-second clip of 81 frames is 1 + 80 / 4 = 21 latents.
const SF_FPS = 16, SF_FRAMES_PER_LATENT = 4;
// Start and end time in seconds of latent i (0-based), counting the single-frame first latent.
const sfLatentStart = i => (i === 0 ? 0 : SF_FRAMES_PER_LATENT * i - (SF_FRAMES_PER_LATENT - 1)) / SF_FPS;
const sfLatentEnd = i => (SF_FRAMES_PER_LATENT * i + 1) / SF_FPS;
const SF_CHUNK = 3, SF_CHUNKS = 7, SF_N = SF_CHUNK * SF_CHUNKS;
// The 4-step schedule in timesteps t, noisiest first; σ is the noise share after Wan's timestep shift with k = 5.
const SF_STEPS = [1000, 750, 500, 250];
const SF_SHIFT = 5;
function sfSigma(t) {
  const u = t / 1000;
  return SF_SHIFT * u / (1 + (SF_SHIFT - 1) * u);
}
const sfChunkOf = i => Math.floor(i / SF_CHUNK);

// ---- Figure 1: where the history comes from, what goes under the loss, where the gradient flows ----
const SF_ROLL = {W: 1040, L: 20, R: 20, H: 56, rowGap: 206, top: 26, strip: 52, miniGap: 56, mini: 14};
// step is s from Algorithm 1: a chunk runs the steps t = 1000 … t_s and gets its gradient on t_s.
const sfRollState = {chunk: 3, step: "2", timer: null};
const SF_STEP_OPTIONS = {"1": "t = 250", "2": "t = 500", "3": "t = 750", "4": "t = 1000"};
const sfStepT = s => SF_STEPS[SF_STEPS.length - Number(s)];

// One fixed training sample for the parallel schemes: the noise of the learned chunk and of the noisy history.
const sfDraws = (() => {
  const rand = mulberry32(23);
  const pick = list => list[Math.floor(rand() * list.length)];
  return {
    current: Array.from({length: SF_CHUNKS}, () => pick(SF_STEPS)),
    noisyHistory: Array.from({length: SF_CHUNKS}, () => pick([0, ...SF_STEPS])),
  };
})();

const SF_ROWS = [
  {key: "tf", title: "Teacher forcing + DMD", note: "история — чистые латенты GT",
    history: () => ({t: 0, tone: "s3"}), historyLabel: "история: GT без шума", absent: "чанк их не видит", parallel: true},
  {key: "df", title: "Diffusion Forcing + DMD (CausVid)", note: "история — латенты GT, у каждого чанка свой шум",
    history: k => ({t: sfDraws.noisyHistory[k], tone: "s3"}), historyLabel: "история: GT с шумом", absent: "чанк их не видит", parallel: true},
  {key: "sf", title: "Self Forcing", note: "история — собственный прогон, как на инференсе",
    history: () => ({t: 0, tone: "s1"}), historyLabel: "история: свой прогон", absent: "ещё не сгенерированы", parallel: false},
];

function sfCurrent(row, cur) {
  return row.parallel ? {t: sfDraws.current[cur], tone: "s3"} : {t: sfStepT(sfRollState.step), tone: "s1"};
}

// σ and tone of every latent of a row; σ is null where the learned chunk does not see the latent.
function sfRowCells(row, cur) {
  return Array.from({length: SF_N}, (_, i) => {
    const k = sfChunkOf(i);
    if (k > cur) return null;
    const {t, tone} = k < cur ? row.history(k) : sfCurrent(row, cur);
    return {t, sigma: sfSigma(t), tone};
  });
}

function sfRollTip(row, i, cell, cur) {
  const k = sfChunkOf(i);
  const at = `латент ${i + 1} · ${fmt(sfLatentStart(i), 2)}–${fmt(sfLatentEnd(i), 2)} с · чанк ${k + 1}`;
  if (!cell) return `${at} · ${row.absent}`;
  const noise = cell.t ? `t = ${cell.t}, σ = ${fmt(cell.sigma, 2)}` : "σ = 0";
  if (k < cur) {
    if (row.key === "sf") return `${at} · свой выход, ${noise} · ключи и значения лежат в KV-cache без градиента`;
    return `${at} · данные, ${noise}`;
  }
  if (row.parallel) return `${at} · вход: GT с шумом, ${noise} · сеть предсказывает чистый чанк за один проход с градиентом`;
  return `${at} · вход шага ${noise} · этот проход считается с градиентом, его выход — итог чанка`;
}

// Self Forcing's denoising steps of the current chunk: run without gradient, the gradient step, skipped.
function sfStepLadder(svg, g, cx, y) {
  const sIndex = SF_STEPS.indexOf(sfStepT(sfRollState.step));
  SF_STEPS.forEach((t, j) => {
    const dx = cx + (j - (SF_STEPS.length - 1) / 2) * 32;
    text(g, dx, y - 10, String(t), {class: "tick", "text-anchor": "middle"});
    if (j < sIndex) sketchDot(svg, g, [dx, y], {key: `sf-ladder-${j}`, cls: "dot s4", size: 10});
    else if (j === sIndex) sketchDot(svg, g, [dx, y], {key: `sf-ladder-${j}`, cls: "dot s2", size: 14});
    else el("circle", {cx: dx, cy: y, r: 5, fill: "none", stroke: "currentColor", "stroke-dasharray": "2 2", class: "s4"}, g);
  });
}

function sfDrawMini(svg, g, row, cur, y, x) {
  const levels = Array.from({length: SF_N}, (_, i) => row.parallel || sfChunkOf(i) <= cur ? 0 : null);
  levels.forEach((level, i) => {
    if (level !== null) sketchRect(svg, g, [x(i) + 1, y, x(i + 1) - x(i) - 2, SF_ROLL.mini], {key: `sf-mini-${row.key}-${i}`, cls: "shape s1"});
  });
  drawAbsent(svg, g, levels, x, y, SF_ROLL.mini, `sf-mini-${row.key}`, "");
  const done = SF_CHUNK * (cur + 1);
  const t = sfStepT(sfRollState.step);
  const process = t === SF_STEPS[SF_STEPS.length - 1]
    ? "тот же, что на инференсе"
    : `каждый чанк денойзен только до t = ${t}, а не до конца`;
  const label = row.parallel
    ? "ролик под DMD: все 7 чанков за один параллельный проход, каждый предсказан по истории из данных"
    : cur < SF_CHUNKS - 1
      ? `ролик под DMD: готово ${latents(done)} из ${SF_N}, лосс считается, когда собран весь прогон`
      : `ролик под DMD: весь прогон из ${latents(SF_N)} (${fmt(sfLatentEnd(SF_N - 1), 2)} с), ${process}`;
  text(g, SF_ROLL.L, y - 7, label, {class: "tick"});
}

function sfDrawRow(svg, g, row, y, x) {
  const cur = sfRollState.chunk - 1, ys = y + SF_ROLL.strip, cells = sfRowCells(row, cur);
  const title = text(g, SF_ROLL.L, y, row.title, {class: "row-title"});
  text(g, SF_ROLL.L + title.getComputedTextLength() + 14, y, row.note, {});
  cells.forEach((cell, i) => {
    if (cell) drawLatent(svg, g, [x(i) + 1, ys, x(i + 1) - x(i) - 2, SF_ROLL.H], {sigma: cell.sigma, tone: cell.tone, key: `sf-${row.key}-${i}-${cell.t}`});
  });
  drawAbsent(svg, g, cells, x, ys, SF_ROLL.H, `sf-${row.key}`, row.absent);

  const left = x(SF_CHUNK * cur), right = x(SF_CHUNK * (cur + 1)), cx = (left + right) / 2;
  sketch(svg, g, roundedRect(left - 2, ys - 4, right - left + 4, SF_ROLL.H + 8, 6), {key: `sf-${row.key}-focus-${cur}`, tone: "s2", width: 2});
  if (row.parallel) text(g, cx, ys - 12, "∇ один проход", {class: "note", "text-anchor": "middle"});
  else sfStepLadder(svg, g, cx, y + 34);

  if (cur > 0) {
    bracket(svg, g, x(0) + 2, left - 4, ys + SF_ROLL.H + 10, row.historyLabel, {key: `sf-${row.key}-history`, anchor: "start"});
    if (!row.parallel) {
      sketch(svg, g, `M${left - 1},${ys - 16} V${ys + SF_ROLL.H + 6}`, {key: `sf-cut-${cur}`, tone: "s2", dash: [5, 4], width: 1.6});
      text(g, left - 8, ys - 8, "✂ кэш без градиента", {class: "tick", "text-anchor": "end"});
    }
  }
  sfDrawMini(svg, g, row, cur, ys + SF_ROLL.H + SF_ROLL.miniGap, x);
  hoverCells(g, cells, x, ys, SF_ROLL.H, (i, cell) => sfRollTip(row, i, cell, cur));
}

function drawSfRollout() {
  const svg = document.getElementById("sf-rollout");
  svg.innerHTML = "";
  const {W, L, R, top, rowGap} = SF_ROLL, x = i => L + i * (W - L - R) / SF_N;
  const rowHeight = SF_ROLL.strip + SF_ROLL.H + SF_ROLL.miniGap + SF_ROLL.mini;
  svg.setAttribute("viewBox", `0 0 ${W} ${top + rowGap * (SF_ROWS.length - 1) + rowHeight + 8}`);
  const g = el("g", {}, svg);
  SF_ROWS.forEach((row, r) => sfDrawRow(svg, g, row, top + r * rowGap, x));
  const cur = sfRollState.chunk - 1;
  document.getElementById("sf-readout").textContent =
    `чанк ${cur + 1} из ${SF_CHUNKS} · латенты ${SF_CHUNK * cur + 1}–${SF_CHUNK * (cur + 1)} · ${fmt(sfLatentStart(SF_CHUNK * cur), 2)}–${fmt(sfLatentEnd(SF_CHUNK * (cur + 1) - 1), 2)} с`;
}

function setupSfRollout() {
  playback("sf-chunk", "sf-play", sfRollState, "chunk", drawSfRollout, 700);
  tabs("sf-step", SF_STEP_OPTIONS, sfRollState, "step", drawSfRollout);
}

// ---- Figure 2: Self Forcing, table 2 — the history against the objective ----
// VBench Total / Quality / Semantic, exactly as in table 2 of arXiv 2506.08009.
const SF_ABL_DATA = {
  chunk: {
    "many-tf": [83.58, 84.34, 80.52], "many-df": [82.95, 83.66, 80.09],
    "tf-dmd": [82.32, 82.73, 80.67], "df-dmd": [82.76, 83.49, 79.85],
    "sf-dmd": [84.31, 85.07, 81.28], "sf-sid": [84.07, 85.52, 78.24], "sf-gan": [83.88, 85.06, 79.16],
  },
  frame: {
    "many-tf": [80.34, 81.34, 76.34], "many-df": [77.24, 79.72, 67.33],
    "tf-dmd": [78.12, 79.62, 72.11], "df-dmd": [80.56, 81.02, 78.71],
    "sf-dmd": [84.26, 85.25, 80.30], "sf-sid": [83.54, 84.71, 78.86], "sf-gan": [83.27, 84.57, 78.08],
  },
};
const SF_ABL_MODES = {chunk: "чанками по 3 латента", frame: "по одному латенту"};
const SF_ABL_METRICS = {total: "Total", quality: "Quality", semantic: "Semantic"};
const SF_METRIC_INDEX = {total: 0, quality: 1, semantic: 2};
const SF_ABL_GROUPS = [
  {title: "диффузионный лосс, 50×2 шагов", span: null, rows: [
    {key: "many-tf", label: "Teacher forcing", tone: "s3", hollow: true},
    {key: "many-df", label: "Diffusion Forcing", tone: "s2", hollow: true},
  ]},
  {title: "4 шага и цель DMD — меняется только история", span: "разброс по истории", rows: [
    {key: "tf-dmd", label: "Teacher forcing", tone: "s3"},
    {key: "df-dmd", label: "Diffusion Forcing (≈ CausVid)", tone: "s2"},
    {key: "sf-dmd", label: "Self Forcing", tone: "s1"},
  ]},
  {title: "история Self Forcing — меняется только цель", span: "разброс по цели", rows: [
    {key: "sf-dmd", label: "DMD", tone: "s1"},
    {key: "sf-sid", label: "SiD", tone: "s1"},
    {key: "sf-gan", label: "GAN", tone: "s1"},
  ]},
];
const sfAblState = {mode: "chunk", metric: "total"};
const SF_ABL = {W: 1040, labelX: 20, plotL: 330, plotR: 990, top: 22, header: 26, row: 32, span: 44, gap: 12};

// The axis stays fixed for a metric across both modes, so switching the mode moves the dots, not the scale.
function sfAblDomain(metric) {
  const index = SF_METRIC_INDEX[metric];
  const values = Object.values(SF_ABL_DATA).flatMap(mode => Object.values(mode).map(v => v[index]));
  return [Math.floor(Math.min(...values)) - 1, Math.ceil(Math.max(...values)) + 1];
}

// y of every group header, row and span bracket, and the axis line under them.
function sfAblLayout() {
  let y = SF_ABL.top;
  const groups = SF_ABL_GROUPS.map(group => {
    const header = y;
    y += SF_ABL.header;
    const rows = group.rows.map(() => { const at = y; y += SF_ABL.row; return at; });
    const span = group.span ? y - SF_ABL.row / 2 + 14 : null;
    if (group.span) y += SF_ABL.span - SF_ABL.row / 2;
    y += SF_ABL.gap;
    return {header, rows, span};
  });
  return {groups, axis: y};
}

function sfAblTip(row) {
  const modeName = SF_ABL_MODES[sfAblState.mode];
  const [total, quality, semantic] = SF_ABL_DATA[sfAblState.mode][row.key];
  return `<strong>${row.label}</strong> · ${modeName}<br>Total ${fmt(total, 2)} · Quality ${fmt(quality, 2)} · Semantic ${fmt(semantic, 2)}`;
}

// Gridlines run only across the rows of each group, so they never cross the group titles.
function sfDrawAblAxis(g, xv, [lo, hi], layout) {
  const step = hi - lo > 12 ? 2 : 1, axis = layout.axis;
  const bands = layout.groups.map(at => [at.rows[0] - SF_ABL.row / 2, at.rows[at.rows.length - 1] + SF_ABL.row / 2]);
  bands[bands.length - 1][1] = axis;
  for (let v = lo; v <= hi; v += step) {
    bands.forEach(([y1, y2]) => el("line", {x1: xv(v), x2: xv(v), y1, y2, class: "gridline"}, g));
    text(g, xv(v), axis + 18, String(v), {class: "tick", "text-anchor": "middle"});
  }
  el("line", {x1: SF_ABL.plotL, x2: SF_ABL.plotR, y1: axis, y2: axis, class: "axisline"}, g);
  text(g, SF_ABL.plotL, axis + 40, `VBench ${SF_ABL_METRICS[sfAblState.metric]}, баллы · ось начинается с ${lo}, а не с нуля`, {class: "tick"});
}

function sfDrawAblRow(svg, g, row, y, xv, value) {
  text(g, SF_ABL.labelX + 14, y + 5, row.label, {class: "note"});
  el("line", {x1: SF_ABL.plotL, x2: SF_ABL.plotR, y1: y, y2: y, class: "guide"}, g);
  const cx = xv(value);
  if (row.hollow) el("circle", {cx, cy: y, r: 6, fill: "none", stroke: "currentColor", "stroke-width": 2, class: row.tone}, g);
  else sketchDot(svg, g, [cx, y], {key: `sf-abl-${row.key}-${row.label}`, cls: `dot ${row.tone}`, size: 13});
  text(g, cx + 12, y - 8, fmt(value, 2), {class: "tick"});
  const hit = el("rect", {x: SF_ABL.labelX, y: y - SF_ABL.row / 2, width: SF_ABL.plotR - SF_ABL.labelX, height: SF_ABL.row, class: "hit"}, g);
  hit.addEventListener("mousemove", ev => showTip(ev, sfAblTip(row)));
  hit.addEventListener("mouseleave", hideTip);
}

function drawSfAblation() {
  const svg = document.getElementById("sf-ablation");
  svg.innerHTML = "";
  const domain = sfAblDomain(sfAblState.metric), [lo, hi] = domain;
  const xv = v => SF_ABL.plotL + (v - lo) / (hi - lo) * (SF_ABL.plotR - SF_ABL.plotL);
  const layout = sfAblLayout(), data = SF_ABL_DATA[sfAblState.mode], index = SF_METRIC_INDEX[sfAblState.metric];
  svg.setAttribute("viewBox", `0 0 ${SF_ABL.W} ${layout.axis + 50}`);
  const g = el("g", {}, svg);
  sfDrawAblAxis(g, xv, domain, layout);
  SF_ABL_GROUPS.forEach((group, k) => {
    const at = layout.groups[k];
    text(g, SF_ABL.labelX, at.header + 4, group.title, {class: "row-title"});
    const values = group.rows.map(row => data[row.key][index]);
    group.rows.forEach((row, r) => sfDrawAblRow(svg, g, row, at.rows[r], xv, values[r]));
    if (group.span) {
      const min = Math.min(...values), max = Math.max(...values);
      bracket(svg, g, xv(min), xv(max), at.span, `${group.span}: ${fmt(max - min, 2)}`, {key: `sf-abl-span-${k}`});
    }
  });
}

function setupSfAblation() {
  tabs("sf-abl-mode", SF_ABL_MODES, sfAblState, "mode", drawSfAblation);
  tabs("sf-abl-metric", SF_ABL_METRICS, sfAblState, "metric", drawSfAblation);
}

// ---- In-Context Forcing: at denoising step j the frame k back is taken at step j − k (clean once j − k ≤ 0) ----
// Inputs of a 4-step schedule from noise to clean: level index 4 is pure noise, 0 is the clean frame.
const SF_ICF = {x0: 210, step: 76, cell: 64, H: 56, rowA: 84, rowB: 196, context: 5, side: 700, height: 290};
const SF_ICF_LEVELS = [0, 0.25, 0.5, 0.75, 1];
const SF_ICF_STEPS = {"4": "шаг 1 из 4", "3": "шаг 2", "2": "шаг 3", "1": "шаг 4"};
const sfIcfState = {step: "4"};

function sfIcfRow(svg, g, levels, y, title, notes, key) {
  const {x0, step, cell, H, side} = SF_ICF;
  text(g, 20, y + H / 2 + 5, title, {class: "row-title"});
  levels.forEach((sigma, k) => {
    const x = x0 + k * step, current = k === levels.length - 1;
    drawLatent(svg, g, [x, y, cell, H], {sigma, tone: "s1", key: `${key}-${k}-${sigma}`});
    if (current) sketch(svg, g, roundedRect(x - 4, y - 4, cell + 8, H + 8, 6), {key: `${key}-focus`, tone: "s2", width: 2});
    const hit = el("rect", {x, y, width: cell, height: H, class: "hit"}, g);
    const tip = current ? `текущий кадр · уровень шума ${fmt(sigma, 2)}` : `кадр на ${levels.length - 1 - k} назад · уровень шума ${fmt(sigma, 2)}`;
    hit.addEventListener("mousemove", ev => showTip(ev, tip));
    hit.addEventListener("mouseleave", hideTip);
  });
  notes.forEach((line, i) => text(g, side, y + 18 + 20 * i, line, {class: i === 0 ? "note" : ""}));
}

function sfIcfLegend(svg, g) {
  let x = 20;
  [[0, "свой кадр"], [1, "шум"]].forEach(([sigma, label]) => {
    drawLatent(svg, g, [x, 6, 14, 18], {sigma, tone: "s1", key: `sf-icf-legend-${sigma}`});
    const node = text(g, x + 22, 21, label, {class: "tick"});
    x += 22 + node.getComputedTextLength() + 26;
  });
  text(g, SF_ROLL.W - 20, 21, "оранжевая рамка — текущий кадр", {class: "tick", "text-anchor": "end"});
}

function drawSfIcf() {
  const svg = document.getElementById("sf-icf");
  svg.innerHTML = "";
  const g = el("g", {}, svg), {x0, step, cell, rowA, rowB, context} = SF_ICF, j = Number(sfIcfState.step);
  sfIcfLegend(svg, g);
  for (let k = 0; k <= context; k++) {
    const back = context - k;
    text(g, x0 + k * step + cell / 2, rowA - 14, back ? `i − ${back}` : "i", {class: "tick", "text-anchor": "middle"});
  }
  const current = SF_ICF_LEVELS[j];
  const selfForcing = Array.from({length: context}, () => 0).concat([current]);
  const inContext = Array.from({length: context}, (_, k) => SF_ICF_LEVELS[Math.max(j - (context - k), 0)]).concat([current]);
  sfIcfRow(svg, g, selfForcing, rowA, "Self Forcing", ["история всегда чистая:", "на первых шагах модель", "копирует из неё детали"], "sf-icf-sf");
  sfIcfRow(svg, g, inContext, rowB, "In-Context Forcing", ["соседний кадр на шаг впереди,", "дальние кадры чище:", "детали приходят к концу"], "sf-icf-ic");
  svg.setAttribute("viewBox", `0 0 ${SF_ROLL.W} ${SF_ICF.height}`);
}

function setupSfIcf() {
  tabs("sf-icf-step", SF_ICF_STEPS, sfIcfState, "step", drawSfIcf);
}
