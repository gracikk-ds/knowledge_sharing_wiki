// Figures of the note "Обучение короче генерации" (5_long-horizon.md).
// Uses the toolkit from figures.js (el, text, sketch, sketchRect, sketchLine, sketchDot, roundedRect, bracket,
// mathLabel, richNote, plural, fmt, svgPoint, showTip, hideTip, tabs, drawLatent); everything else is local and
// prefixed with "long" so it cannot collide with other notes' globals.

// ---- Video parameters of the series: a Wan2.1 latent is 4 frames at 16 fps, a Self Forcing chunk is 3 latents ----
const LONG_SEC_PER_LATENT = 0.25;
const LONG_CHUNK = 3;
const LONG_SEC_PER_COMMIT = LONG_SEC_PER_LATENT * LONG_CHUNK;  // one commit = one chunk = 0.75 s
const LONG_MINUTE = 80;                                          // commits in a minute of stream
const longClamp01 = v => Math.min(1, Math.max(0, v));
const longCommits = n => plural(n, "коммит", "коммита", "коммитов");
const longLatents = n => plural(n, "латент", "латента", "латентов");
const longPasses = n => plural(n, "проход", "прохода", "проходов");
const longTex = (v, digits) => fmt(v, digits).replace(",", "{,}");
const longBig = v => v >= 100 ? String(Math.round(v)) : fmt(v, 1);
// Seconds without trailing zeros: 60 → "60", 19.5 → "19,5", 5.25 → "5,25".
const longSecondsText = s => fmt(s, Number.isInteger(s) ? 0 : Number.isInteger(s * 10) ? 1 : 2);

// Deterministic draws, so the page always opens on the same picture.
function longRandom(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Tick values counted by index, so steps like 0,2 do not drift into 0,6000000001.
function longTicks(span, count = 5) {
  const raw = span / count, power = 10 ** Math.floor(Math.log10(raw)), f = raw / power;
  const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * power, values = [];
  for (let i = 0; i * step <= span + 1e-9; i++) values.push(i * step);
  return values;
}

function longHover(node, tipOf) {
  node.addEventListener("mousemove", ev => showTip(ev, tipOf(ev)));
  node.addEventListener("mouseleave", hideTip);
}

// A slider with a play button: playing steps state[key] up to the slider's maximum and stops there.
function longPlayback(sliderId, buttonId, state, key, draw, interval) {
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
}

// ---- 1. Training horizon K: the slope is trained only on the errors a K-commit rollout reaches ----
// Illustration, not a measurement: inside the trained zone the step damps history error (a_in), outside it the
// slope is whatever training left there (a_out > 1).
const LONG_MODEL = {aIn: 0.95, aOut: 1.02, b: 1};
const LONG_CEILING = LONG_MODEL.b / (1 - LONG_MODEL.aIn);
const LONG_K_PRESETS = {"7": "≈5 с, как учитель", "26": "≈20 с", "80": "вся минута"};
const longHorizonState = {K: 7};

// e_K: the largest history error a training rollout of K commits produces, in units of b.
const longTrainedEdge = K => LONG_MODEL.b * (1 - LONG_MODEL.aIn ** K) / (1 - LONG_MODEL.aIn);

// One step of the stream: the trained slope up to e_K, the untrained slope beyond it; continuous at e_K.
function longStep(e, edge) {
  const {aIn, aOut, b} = LONG_MODEL;
  return aIn * Math.min(e, edge) + aOut * Math.max(0, e - edge) + b;
}

// Error after k = 0..LONG_MINUTE commits of a model trained on K-commit rollouts.
function longPath(K) {
  const edge = longTrainedEdge(K), path = [0];
  for (let k = 0; k < LONG_MINUTE; k++) path.push(longStep(path[k], edge));
  return path;
}

const LONG_MAP_SPAN = 30;

function longSquareGrid(g, span, px, py, {x0, y0, size}) {
  for (const v of longTicks(span)) {
    el("line", {x1: px(v), x2: px(v), y1: y0, y2: y0 + size, class: "gridline"}, g);
    el("line", {x1: x0, x2: x0 + size, y1: py(v), y2: py(v), class: "gridline"}, g);
    text(g, px(v), y0 + size + 17, String(v), {class: "tick", "text-anchor": "middle"});
    text(g, x0 - 8, py(v) + 4, String(v), {class: "tick", "text-anchor": "end"});
  }
  el("line", {x1: x0, x2: x0 + size, y1: y0 + size, y2: y0 + size, class: "axisline"}, g);
  el("line", {x1: x0, x2: x0, y1: y0, y2: y0 + size, class: "axisline"}, g);
}

// Left panel: the step as a map from the error in history to the error after the step.
function drawLongMap(svg, g, edge, box) {
  const {x0, y0, size} = box, span = LONG_MAP_SPAN, {aIn, aOut, b} = LONG_MODEL;
  const px = v => x0 + v / span * size, py = v => y0 + size - v / span * size;
  el("rect", {x: px(0), y: y0, width: px(edge) - px(0), height: size, class: "long-band s3"}, g);
  longSquareGrid(g, span, px, py, box);
  richNote(g, x0 + size / 2, y0 + size + 58, ["ошибка в истории", {tex: "e_k", plain: "e_k"}, "в единицах", {tex: "b", plain: "b"}], {anchor: "middle"});
  richNote(g, x0, y0 - 18, ["ошибка после шага", {tex: "e_{k+1}", plain: "e_k+1"}]);

  sketch(svg, g, `M${px(0)},${py(0)} L${px(span)},${py(span)}`, {key: "long-diagonal", tone: "s4", dash: [6, 5]});
  const atEdge = longStep(edge, edge), outEnd = edge + (span - atEdge) / aOut;
  sketchLine(svg, g, [[px(edge), py(atEdge)], [px(span), py(aIn * span + b)]], {key: `long-ghost-${edge}`, cls: "s3", width: 1.2, dash: [4, 5]});
  sketchLine(svg, g, [[px(0), py(b)], [px(edge), py(atEdge)]], {key: `long-trained-${edge}`, cls: "s3", width: 2.8});
  sketchLine(svg, g, [[px(edge), py(atEdge)], [px(outEnd), py(span)]], {key: `long-untrained-${edge}`, cls: "s2", width: 2.4});

  sketch(svg, g, `M${px(edge)},${py(0)} V${y0}`, {key: `long-edge-${edge}`, tone: "s3", dash: [3, 4], width: 1});
  mathLabel(g, px(edge), y0 + size + 36, `e_K = ${longTex(edge, 1)}\\,b`, `e_K = ${fmt(edge, 1)} b`, "middle", 15);
  // A very narrow band (K ≤ 3) cannot hold its label: put it right of the band, pointing back at it, one line
  // below the a_out note so the two do not collide.
  const narrow = px(edge) - x0 < 40;
  richNote(g, narrow ? px(edge) + 6 : x0 + 8, narrow ? y0 + 58 : y0 + 18, [narrow ? "← обучение видело" : "обучение видело", {tex: "e \\le e_K", plain: "e ≤ e_K"}]);

  const label = el("g", {class: "s2"}, g);
  richNote(label, px(outEnd) - 12, y0 + 18, ["наклон", {tex: `a_{\\text{out}} = ${longTex(aOut, 2)}`, plain: `a_out = ${fmt(aOut, 2)}`}], {anchor: "end"});
  text(label, px(outEnd) - 12, y0 + 38, "здесь обучения не было", {class: "tick", "text-anchor": "end"});

  sketchDot(svg, g, [px(LONG_CEILING), py(LONG_CEILING)], {key: "long-ceiling", cls: "dot s3", size: 9});
  const ceilingNote = el("g", {class: "s3"}, g);
  richNote(ceilingNote, px(LONG_CEILING) + 10, py(LONG_CEILING) + 24, ["потолок при", {tex: `a_{\\text{in}} = ${longTex(aIn, 2)}`, plain: `a_in = ${fmt(aIn, 2)}`}]);
  mathLabel(ceilingNote, px(LONG_CEILING) + 10, py(LONG_CEILING) + 46, `e^{*} = ${longTex(LONG_CEILING, 0)}\\,b`, `e* = ${LONG_CEILING} b`);
}

function longSecondsAxis(g, sx, y) {
  for (let s = 0; s <= 60; s += 10) {
    const x = sx(s / LONG_SEC_PER_COMMIT);
    el("line", {x1: x, x2: x, y1: y, y2: y + 5, class: "axisline"}, g);
    text(g, x, y + 18, `${s} с`, {class: "tick", "text-anchor": "middle"});
  }
}

// The label of the vertical "training rollout ends" line. It sits at the top, right of the line, unless that
// collides with the "за минуту" note (then it drops to the bottom of the plot, where the curves never reach once
// K is that large) or runs past the plot (then it goes left of the line).
function drawLongEdgeNote(g, x, {x0, y0, w, h}, finalNote) {
  const node = text(g, x + 6, y0 + 14, "обучающий прогон кончается", {class: "note"});
  const width = node.getComputedTextLength();
  if (x + 6 + width > x0 + w) {
    node.setAttribute("x", x - 6);
    node.setAttribute("text-anchor", "end");
  } else if (x + 6 + width > finalNote.left - 8 && Math.abs(finalNote.y - (y0 + 14)) < 24) {
    node.setAttribute("y", y0 + h - 8);
  }
}

const longPoints = (path, from, to, sx, sy) => path.slice(from, to + 1).map((e, i) => [sx(from + i), sy(e)]);

// Right panel: the error over a minute of stream for the chosen K and for training on the whole minute.
function drawLongGrowth(svg, g, K, edge, path, box) {
  const {x0, y0, w, h} = box, full = longPath(LONG_MINUTE), final = path[LONG_MINUTE];
  const top = Math.max(...path, 22) * 1.1;
  const sx = k => x0 + k / LONG_MINUTE * w, sy = v => y0 + h - v / top * h;
  el("rect", {x: x0, y: sy(edge), width: w, height: sy(0) - sy(edge), class: "long-band s3"}, g);
  for (const v of longTicks(top)) {
    el("line", {x1: x0, x2: x0 + w, y1: sy(v), y2: sy(v), class: "gridline"}, g);
    text(g, x0 - 8, sy(v) + 4, String(v), {class: "tick", "text-anchor": "end"});
  }
  el("line", {x1: x0, x2: x0 + w, y1: y0 + h, y2: y0 + h, class: "axisline"}, g);
  longSecondsAxis(g, sx, y0 + h);
  text(g, x0 + w, y0 + h + 40, "время потока · 1 коммит = чанк = 0,75 с", {class: "tick", "text-anchor": "end"});
  richNote(g, x0, y0 - 18, ["ошибка", {tex: "e_k", plain: "e_k"}, "в единицах", {tex: "b", plain: "b"}]);
  mathLabel(el("g", {class: "s3"}, g), x0 + w + 6, sy(edge) + 5, "e_K", "e_K", "start", 15);

  sketch(svg, g, `M${sx(K)},${y0} V${y0 + h}`, {key: `long-k-${K}`, tone: "s3", dash: [5, 4], width: 1.3});

  if (K < LONG_MINUTE) {
    sketchLine(svg, g, longPoints(full, 0, LONG_MINUTE, sx, sy), {key: "long-full", cls: "s4", width: 2, dash: [7, 5]});
    const ref = el("g", {class: "s4"}, g);
    richNote(ref, x0 + w - 4, sy(full[LONG_MINUTE]) + 22, ["обучение на всю минуту:", {tex: `${longTex(full[LONG_MINUTE], 1)}\\,b`, plain: `${fmt(full[LONG_MINUTE], 1)} b`}], {anchor: "end", cls: "tick"});
    sketchLine(svg, g, longPoints(path, K, LONG_MINUTE, sx, sy), {key: `long-out-${K}`, cls: "s2", width: 2.6});
  }
  sketchLine(svg, g, longPoints(path, 0, K, sx, sy), {key: `long-in-${K}`, cls: "s3", width: 2.8});
  const finalY = sy(final) - 12;
  const finalNote = richNote(g, x0 + w - 4, finalY, ["за минуту", {tex: `${longTex(final, final >= 100 ? 0 : 1)}\\,b`, plain: `${longBig(final)} b`}], {anchor: "end"});
  drawLongEdgeNote(g, sx(K), {x0, y0, w, h}, {left: x0 + w - 4 - finalNote.getBBox().width, y: finalY});

  const guide = el("line", {x1: -99, x2: -99, y1: y0, y2: y0 + h, class: "guide"}, g);
  const hit = el("rect", {x: x0, y: y0, width: w, height: h, class: "hit"}, g);
  longHover(hit, ev => {
    const k = Math.max(0, Math.min(LONG_MINUTE, Math.round((svgPoint(svg, ev).x - x0) / w * LONG_MINUTE)));
    guide.setAttribute("x1", sx(k));
    guide.setAttribute("x2", sx(k));
    const seen = path[k] <= edge + 1e-9 ? "такую ошибку модель видела при обучении" : "такой ошибки при обучении не было";
    return `${longCommits(k)} · ${fmt(k * LONG_SEC_PER_COMMIT, 2)} с<br>ошибка ${longBig(path[k])} · <i>b</i>, ${seen}`
      + (K < LONG_MINUTE ? `<br>при обучении на всю минуту: ${longBig(full[k])} · <i>b</i>` : "");
  });
  hit.addEventListener("mouseleave", () => { guide.setAttribute("x1", -99); guide.setAttribute("x2", -99); });
}

function drawLongHorizon() {
  const svg = document.getElementById("long-horizon");
  svg.innerHTML = "";
  svg.setAttribute("viewBox", "0 0 1040 470");
  const g = el("g", {}, svg), K = longHorizonState.K, edge = longTrainedEdge(K);
  drawLongMap(svg, g, edge, {x0: 64, y0: 50, size: 340});
  drawLongGrowth(svg, g, K, edge, longPath(K), {x0: 530, y0: 50, w: 470, h: 340});
  document.getElementById("long-k-value").textContent = `${longCommits(K)} · ${longSecondsText(K * LONG_SEC_PER_COMMIT)} с`;
}

function setupLongHorizon() {
  const slider = document.getElementById("long-k"), box = document.getElementById("long-k-presets");
  const mark = () => box.querySelectorAll("button").forEach(b => b.classList.toggle("on", Number(b.dataset.value) === longHorizonState.K));
  tabs("long-k-presets", LONG_K_PRESETS, {K: String(longHorizonState.K)}, "K", () => {
    longHorizonState.K = Number(box.querySelector("button.on").dataset.value);
    slider.value = longHorizonState.K;
    drawLongHorizon();
  });
  slider.addEventListener("input", () => { longHorizonState.K = Number(slider.value); mark(); drawLongHorizon(); });
}

// ---- 2. A long rollout scored by short segments: AAPT, Self-Forcing++, LongLive next to Self Forcing ----
const LONG_SEG = {W: 1040, L: 20, R: 20, top: 58, rowGap: 112, H: 34, span: 100};
// LongLive: +5 s per iteration up to 60 s, then restart; attention sees 9 latents back plus the first chunk as sink.
const LONG_LIVE = {clip: 5, max: 60, window: 9 * LONG_SEC_PER_LATENT, sink: LONG_CHUNK * LONG_SEC_PER_LATENT};
const LONG_AAPT = {segment: 10, overlap: 1, segments: 6}; // AAPT: 10 s segments overlapping by 1 s, 55 s in total
// Self-Forcing++: rollouts up to 100 s, a 5 s loss window, a rolling KV cache of 21 latents.
const LONG_SFPP = {rollout: 100, window: 5, cache: 21 * LONG_SEC_PER_LATENT};
const longSegState = {step: 3, timer: null};
const longSeconds = s => `${fmt(s, Number.isInteger(s) ? 0 : 2)} с`;

const LONG_KIND = {
  loss: {cls: "shape s2", tip: "под лоссом: градиент идёт в генератор"},
  context: {cls: "shape s4", tip: "отсоединённый контекст в окне внимания: сеть видит его через KV-cache, градиента нет"},
  far: {cls: "shape s4", extra: {fillStyle: "hachure", hachureGap: 5, hachureAngle: -45, fillWeight: 0.8},
    tip: "отсоединено и уже вне окна внимания: на отрезок под лоссом влияет только через кадры, сгенерированные после"},
  waste: {cls: null, tip: "сгенерировано, но в лосс не попало"},
};

// LongLive's detached context before the new clip: the sink chunk and the last 9 latents are attended to, the rest
// has left the attention window.
function longLiveContext(clipStart) {
  const windowStart = Math.max(0, clipStart - LONG_LIVE.window);
  if (windowStart <= LONG_LIVE.sink) {
    return [{from: 0, to: clipStart, kind: "context", note: "кадры прошлых итераций в окне внимания, отсоединены"}];
  }
  return [
    {from: 0, to: LONG_LIVE.sink, kind: "context", note: "первый чанк ролика — frame sink: всегда в KV-cache, отсоединён"},
    {from: LONG_LIVE.sink, to: windowStart, kind: "far", note: "кадры прошлых итераций, выпавшие из окна внимания"},
    {from: windowStart, to: clipStart, kind: "context", note: "последние 9 латентов прошлых итераций: в окне внимания, отсоединены"},
  ];
}

function longSegRows(step) {
  const rand = longRandom(1000 + step);
  const sfppStart = Math.floor(rand() * (LONG_SFPP.rollout - LONG_SFPP.window) * 4) / 4;
  const iteration = (step - 1) % (LONG_LIVE.max / LONG_LIVE.clip) + 1, liveEnd = iteration * LONG_LIVE.clip;
  const aapt = Array.from({length: LONG_AAPT.segments}, (_, i) => {
    const from = i * (LONG_AAPT.segment - LONG_AAPT.overlap);
    return {from, to: from + LONG_AAPT.segment, kind: "loss", lane: i % 2, note: `отрезок ${i + 1}: дискриминатор сравнивает его с реальными клипами по 5–10 с`};
  });
  const aaptEnd = aapt[aapt.length - 1].to;
  return [
    {key: "sf", title: "Self Forcing", note: "прогон длиной с горизонт учителя",
      spans: [{from: 0, to: 5, kind: "loss", note: "DMD на весь прогон"}],
      cost: "генерируем 5 с, лосс на 5 с"},
    {key: "aapt", title: "AAPT", note: `отрезки по ${LONG_AAPT.segment} с с перекрытием ${LONG_AAPT.overlap} с`,
      spans: aapt, cost: `генерируем ${aaptEnd} с, лосс на всех отрезках; кэш прошлого отрезка отсоединён`},
    {key: "sfpp", title: "Self-Forcing++", note: "случайное окно в длинном прогоне",
      spans: [
        {from: 0, to: Math.max(0, sfppStart - LONG_SFPP.cache), kind: "far", note: "начало прогона, выпавшее из скользящего KV-cache"},
        {from: Math.max(0, sfppStart - LONG_SFPP.cache), to: sfppStart, kind: "context", note: "история окна в KV-cache на 21 латент, без градиента"},
        {from: sfppStart, to: sfppStart + LONG_SFPP.window, kind: "loss", note: "окно 5 с: DMD учителя после повторного зашумления"},
        {from: sfppStart + LONG_SFPP.window, to: LONG_SFPP.rollout, kind: "waste", note: "хвост прогона"},
      ].filter(s => s.to > s.from),
      cost: `генерируем до ${LONG_SFPP.rollout} с, лосс на ${LONG_SFPP.window} с`},
    {key: "live", title: "LongLive", note: `итерация ${iteration}: прогон растёт на ${LONG_LIVE.clip} с`,
      spans: [
        ...longLiveContext(liveEnd - LONG_LIVE.clip),
        {from: liveEnd - LONG_LIVE.clip, to: liveEnd, kind: "loss", note: "новый отрезок: DMD учителя"},
      ].filter(s => s.to > s.from),
      cost: `генерируем ${LONG_LIVE.clip} с, лосс на ${LONG_LIVE.clip} с; на ${LONG_LIVE.max} с прогон начинается заново`},
  ];
}

function drawLongSpan(svg, g, row, span, sx, y) {
  const lanes = row.key === "aapt", h = lanes ? LONG_SEG.H / 2 - 1 : LONG_SEG.H;
  const top = y + (lanes ? span.lane * (LONG_SEG.H / 2 + 1) : 0);
  const [x, w] = [sx(span.from) + 1, sx(span.to) - sx(span.from) - 2];
  const key = `long-seg-${row.key}-${span.from}-${span.to}`;
  if (span.kind === "waste") sketch(svg, g, roundedRect(x, top, w, h, 4), {key, tone: "s4", dash: [5, 5], width: 1.1});
  else sketchRect(svg, g, [x, top, w, h], {key, cls: LONG_KIND[span.kind].cls, extra: LONG_KIND[span.kind].extra});
  const hit = el("rect", {x, y: top, width: w, height: h, class: "hit"}, g);
  longHover(hit, () => `<b>${row.title}</b> · ${longSeconds(span.from)} – ${longSeconds(span.to)}<br>${span.note}<br>${LONG_KIND[span.kind].tip}`);
}

function drawLongSegments() {
  const svg = document.getElementById("long-segments");
  svg.innerHTML = "";
  const {W, L, R, top, rowGap, H, span} = LONG_SEG, rows = longSegRows(longSegState.step);
  const sx = s => L + s / span * (W - L - R), axisY = top + rowGap * rows.length - 40;
  svg.setAttribute("viewBox", `0 0 ${W} ${axisY + 30}`);
  const g = el("g", {}, svg);
  rows.forEach((row, r) => {
    const y = top + r * rowGap;
    const title = text(g, L, y - 12, row.title, {class: "row-title"});
    text(g, L + title.getComputedTextLength() + 14, y - 12, row.note, {});
    row.spans.forEach(s => drawLongSpan(svg, g, row, s, sx, y));
    text(g, L, y + H + 20, row.cost, {class: "tick"});
  });
  for (let s = 0; s <= span; s += 10) {
    el("line", {x1: sx(s), x2: sx(s), y1: axisY, y2: axisY + 5, class: "axisline"}, g);
    text(g, sx(s), axisY + 18, `${s} с`, {class: "tick", "text-anchor": s === span ? "end" : "middle"});
  }
  el("line", {x1: sx(0), x2: sx(span), y1: axisY, y2: axisY, class: "axisline"}, g);
  const legendX = [W - R - 700, W - R - 590, W - R - 445, W - R - 290];
  ["loss", "context", "far"].forEach((kind, i) => {
    sketchRect(svg, g, [legendX[i], 12, 22, 14], {key: `long-legend-${kind}`, cls: LONG_KIND[kind].cls, extra: LONG_KIND[kind].extra});
    text(g, legendX[i] + 30, 24, {loss: "под лоссом", context: "контекст в окне", far: "контекст вне окна"}[kind], {class: "tick"});
  });
  sketch(svg, g, roundedRect(legendX[3], 12, 22, 14, 3), {key: "long-legend-waste", tone: "s4", dash: [4, 4], width: 1.1});
  text(g, legendX[3] + 30, 24, "сгенерировано, но не оценено", {class: "tick"});
  document.getElementById("long-step-readout").textContent = `шаг обучения ${longSegState.step}`;
}

function setupLongSegments() {
  longPlayback("long-step", "play-long-step", longSegState, "step", drawLongSegments, 600);
}

// ---- 3. The ladder: Rolling Forcing's window with rising noise next to Self Forcing's chunks ----
const LONG_LADDER = {W: 1040, L: 20, R: 20, N: 36, H: 56, top: 46, rowGap: 176, steps: 4, window: 5};
const longLadderState = {pass: 7, timer: null};

// σ of latent i after p passes, or null while its chunk has not started.
const LONG_LADDER_SIGMA = {
  // Self Forcing: chunk c gets its 4 denoising steps on passes 4c + 1 .. 4c + 4.
  sf: (i, p) => {
    const start = Math.floor(i / LONG_CHUNK) * LONG_LADDER.steps;
    return p > start ? longClamp01(1 - (p - start) / LONG_LADDER.steps) : null;
  },
  // Rolling Forcing: chunk c enters the noisy edge of the window on pass c + 1 and loses a fifth of its noise per pass.
  rf: (i, p) => {
    const c = Math.floor(i / LONG_CHUNK);
    return p > c ? longClamp01(1 - (p - c) / LONG_LADDER.window) : null;
  },
};

// Chunks [from, to) that pass p denoised.
const LONG_LADDER_ACTIVE = {
  sf: p => { const c = Math.floor((p - 1) / LONG_LADDER.steps); return [c, c + 1]; },
  rf: p => [Math.max(0, p - LONG_LADDER.window), p],
};

const LONG_LADDER_ROWS = [
  {key: "sf", title: "Self Forcing", note: `чанк из ${LONG_CHUNK} латентов, ${longPasses(LONG_LADDER.steps)} на чанк; внутри чанка внимание в обе стороны, на историю — назад`,
    frame: "чанк прохода", cost: `проход обрабатывает ${longLatents(LONG_CHUNK)}`},
  {key: "rf", title: "Rolling Forcing", note: `окно из ${LONG_LADDER.window} чанков, шум растёт к краю, внимание внутри окна в обе стороны`,
    frame: "окно прохода", cost: `проход обрабатывает ${longLatents(LONG_CHUNK * LONG_LADDER.window)}`},
];

function longLadderTip(row, i, sigma, p) {
  const c = Math.floor(i / LONG_CHUNK), at = `латент ${i} · чанк ${c} · ${fmt(i * LONG_SEC_PER_LATENT, 2)} с`;
  if (sigma === null) return `${at}<br>ещё не начат`;
  if (sigma === 0) return `${at}<br>закоммичен: на выходе и в истории, больше не меняется`;
  if (row === "sf") return `${at} · σ = ${fmt(sigma, 2)}<br>денойзится вместе с латентами своего чанка на том же уровне шума; соседей с другим уровнем шума нет, история — только чистая`;
  const [from, to] = LONG_LADDER_ACTIVE.rf(p + 1), left = Math.round(sigma * LONG_LADDER.window);
  const neighbours = Math.max(0, Math.min(to, Math.ceil(LONG_LADDER.N / LONG_CHUNK)) - from - 1);
  const together = plural(neighbours, "соседним чанком", "соседними чанками", "соседними чанками");
  return `${at} · σ = ${fmt(sigma, 2)}<br>ещё ${longPasses(left)} до коммита; на следующем проходе денойзится вместе с ${together} окна`;
}

function drawLongLadderRow(svg, g, row, y, x) {
  const p = longLadderState.pass, {N, H} = LONG_LADDER;
  const levels = Array.from({length: N}, (_, i) => LONG_LADDER_SIGMA[row.key](i, p));
  const title = text(g, LONG_LADDER.L, y - 14, row.title, {class: "row-title"});
  text(g, LONG_LADDER.L + title.getComputedTextLength() + 14, y - 14, row.note, {});
  levels.forEach((sigma, i) => {
    if (sigma === null) return;
    drawLatent(svg, g, [x(i) + 1, y, x(i + 1) - x(i) - 2, H], {sigma, tone: "s1", key: `long-ladder-${row.key}-${i}`});
  });
  const firstAbsent = levels.indexOf(null);
  if (firstAbsent >= 0) {
    sketch(svg, g, roundedRect(x(firstAbsent) + 1, y, x(N) - x(firstAbsent) - 2, H, 4), {key: `long-ladder-${row.key}-absent-${firstAbsent}`, tone: "s4", dash: [5, 5], width: 1.1});
  }
  if (p > 0) {
    const [from, to] = LONG_LADDER_ACTIVE[row.key](p).map(c => Math.min(c * LONG_CHUNK, N));
    if (to > from) sketch(svg, g, roundedRect(x(from) - 2, y - 5, x(to) - x(from) + 4, H + 10, 6), {key: `long-ladder-${row.key}-frame-${p}`, tone: "accent", width: 1.8});
  }
  const out = levels.filter(s => s === 0).length;
  text(g, LONG_LADDER.W - LONG_LADDER.R, y + H + 22, out ? `на выходе ${longLatents(out)} · ${fmt(out * LONG_SEC_PER_LATENT, 2)} с` : "на выходе пока ничего", {class: "note", "text-anchor": "end"});
  text(g, LONG_LADDER.L, y + H + 22, `рамка — ${row.frame}; ${row.cost}`, {class: "tick"});
  levels.forEach((sigma, i) => {
    const hit = el("rect", {x: x(i), y, width: x(i + 1) - x(i), height: H, class: "hit"}, g);
    longHover(hit, () => longLadderTip(row.key, i, sigma, p));
  });
}

// Training of Rolling Forcing: every window-th pass carries the gradient; those windows tile the video.
function drawLongGradientWindows(svg, g, y, x) {
  const p = longLadderState.pass, {window: T, N} = LONG_LADDER;
  if (p < T) text(g, LONG_LADDER.L, y + 14, `при обучении градиент получает окно каждого ${T}-го прохода`, {class: "tick"});
  for (let end = T; end <= p; end += T) {
    const from = (end - T) * LONG_CHUNK, to = Math.min(end * LONG_CHUNK, N);
    if (from >= N) break;
    const band = el("g", {class: "s2"}, g);
    bracket(svg, band, x(from) + 2, x(to) - 2, y + 10, `обучение: DMD на окне прохода ${end}`, {key: `long-grad-${end}`});
  }
}

function drawLongLadder() {
  const svg = document.getElementById("long-ladder");
  svg.innerHTML = "";
  const {W, L, R, N, top, rowGap} = LONG_LADDER, x = i => L + i * (W - L - R) / N;
  svg.setAttribute("viewBox", `0 0 ${W} ${top + rowGap * 2 + 6}`);
  const g = el("g", {}, svg);
  LONG_LADDER_ROWS.forEach((row, r) => drawLongLadderRow(svg, g, row, top + r * rowGap, x));
  drawLongGradientWindows(svg, g, top + rowGap + LONG_LADDER.H + 40, x);
  const p = longLadderState.pass, chunks = Math.ceil(N / LONG_CHUNK);
  // Rolling Forcing commits its last chunk on pass chunks + window − 1; after that only the Self Forcing row moves.
  const rfDone = p >= chunks + LONG_LADDER.window - 1 ? ` · Rolling Forcing уже выдал все ${chunks} чанков` : "";
  document.getElementById("long-ladder-readout").textContent = (p ? `после прохода ${p}` : "до первого прохода") + rfDone;
}

function setupLongLadder() {
  longPlayback("long-pass", "play-long-pass", longLadderState, "pass", drawLongLadder, 450);
}
