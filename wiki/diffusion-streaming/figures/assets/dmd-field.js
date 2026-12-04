// DMD in a 2D toy for the rollout-training note: the teacher, critic and step fields.
// Relies on figures.js (el, text, tabs, mulberry32, showTip, ...); every name here starts with dmf/DMF_.

// ---- Toy model: isotropic Gaussian mixtures, noise x_t = x + σ ε, every denoiser exact ----
// Data has three modes. The student piles up narrowly on mode A, keeps a blob in empty space and copies mode C exactly;
// mode B is missed. One picture then holds all cases: pull to the data, spreading out, balance and a missed mode.
const DMF_DATA = [
  {m: [-1.7, 0.8], s: 0.28, w: 0.45},
  {m: [1.6, 1.0], s: 0.28, w: 0.3},
  {m: [0.6, -1.3], s: 0.28, w: 0.25},
];
const DMF_GEN = [
  {m: [-1.7, 0.8], s: 0.12, w: 0.5},
  {m: [-0.3, -0.1], s: 0.2, w: 0.25},
  {m: [0.6, -1.3], s: 0.28, w: 0.25},
];
const DMF_NOISE = {low: {tab: "малый шум", sigma: 0.35}, high: {tab: "большой шум", sigma: 0.8}};

// Posterior mean E[x | x_t] of a mixture: what a perfectly trained denoiser answers for this mixture.
function dmfDenoise(mix, x, y, sigma) {
  const s2 = sigma * sigma;
  let top = -Infinity;
  const logs = new Array(mix.length);
  for (let k = 0; k < mix.length; k++) {
    const c = mix[k], v = c.s * c.s + s2, dx = x - c.m[0], dy = y - c.m[1];
    logs[k] = Math.log(c.w) - Math.log(v) - (dx * dx + dy * dy) / (2 * v);
    if (logs[k] > top) top = logs[k];
  }
  let total = 0, mx = 0, my = 0;
  for (let k = 0; k < mix.length; k++) {
    const c = mix[k], r = Math.exp(logs[k] - top), shrink = c.s * c.s / (c.s * c.s + s2);
    total += r;
    mx += r * (c.m[0] + shrink * (x - c.m[0]));
    my += r * (c.m[1] + shrink * (y - c.m[1]));
  }
  return [mx / total, my / total];
}

// σ² s(x_t) = μ(x_t) − x_t: the score as a displacement in units of x.
function dmfVectors(x, y, sigma, gen = DMF_GEN) {
  const real = dmfDenoise(DMF_DATA, x, y, sigma), fake = dmfDenoise(gen, x, y, sigma);
  return {
    real, fake,
    teacher: [real[0] - x, real[1] - y],
    critic: [fake[0] - x, fake[1] - y],
    step: [real[0] - fake[0], real[1] - fake[1]],
  };
}

function dmfSample(mix, n, seed) {
  const rand = mulberry32(seed), normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  return mix.flatMap(c => Array.from({length: Math.round(c.w * n)}, () => [c.m[0] + c.s * normal(), c.m[1] + c.s * normal()]));
}
const DMF_DATA_POINTS = dmfSample(DMF_DATA, 180, 5);
const DMF_GEN_POINTS = dmfSample(DMF_GEN, 40, 7);

// ---- Shared layout and drawing ----
// The plot box shows the plane around the origin at a fixed number of pixels per unit.
const DMF = {W: 1040, box: {x: 30, y: 14, w: 648, h: 476}, panel: 712};
const dmfView = {c: [0, 0], scale: 108};
const dmfPx = x => DMF.box.x + DMF.box.w / 2 + (x - dmfView.c[0]) * dmfView.scale;
const dmfPy = y => DMF.box.y + DMF.box.h / 2 - (y - dmfView.c[1]) * dmfView.scale;
const dmfP = ([x, y]) => [dmfPx(x), dmfPy(y)];
const dmfFromPixel = ([px, py]) => [dmfView.c[0] + (px - DMF.box.x - DMF.box.w / 2) / dmfView.scale, dmfView.c[1] - (py - DMF.box.y - DMF.box.h / 2) / dmfView.scale];

// Returns the svg, an outer group for the side panel and a group clipped to the plot box.
function dmfStart(id) {
  const svg = document.getElementById(id), {x, y, w, h} = DMF.box;
  svg.innerHTML = "";
  const g = el("g", {}, svg);
  el("rect", {x, y, width: w, height: h, rx: 10, class: "dmf-plot"}, g);
  const clip = el("clipPath", {id: `${id}-clip`}, el("defs", {}, svg));
  el("rect", {x, y, width: w, height: h, rx: 10}, clip);
  const plot = el("g", {"clip-path": `url(#${id}-clip)`}, g);
  svg.setAttribute("viewBox", `0 0 ${DMF.W} ${y + h + 8}`);
  return {svg, g, plot};
}

function dmfPoints(g, points, tone, r) {
  const layer = el("g", {class: `dot ${tone}`}, g);
  points.forEach(p => el("circle", {cx: dmfPx(p[0]), cy: dmfPy(p[1]), r}, layer));
}

// A crisp arrow in pixels; hand-drawn strokes would turn a dense field into noise.
function dmfArrow(g, [sx, sy], [ex, ey], {tone, width = 1.6, head = 6, dash, opacity = 1}) {
  const layer = el("g", {class: tone, opacity}, g), len = Math.hypot(ex - sx, ey - sy);
  if (len < 1.5) return layer;
  el("line", {x1: sx, y1: sy, x2: ex, y2: ey, stroke: "currentColor", "stroke-width": width, "stroke-linecap": "round", ...(dash && {"stroke-dasharray": dash})}, layer);
  const angle = Math.atan2(ey - sy, ex - sx), h = Math.min(head, len * 0.6);
  const wing = turn => `${ex - h * Math.cos(angle + turn)},${ey - h * Math.sin(angle + turn)}`;
  el("path", {d: `M${wing(0.45)} L${ex},${ey} L${wing(-0.45)}`, fill: "none", stroke: "currentColor", "stroke-width": width, "stroke-linejoin": "round"}, layer);
  return layer;
}

// Legend rows on the right: a marker drawn by draw(g, x, y) and a label of one or two lines.
function dmfLegend(g, y, rows) {
  for (const [draw, label] of rows) {
    draw(g, DMF.panel + 12, y - 4);
    [].concat(label).forEach((line, k) => text(g, DMF.panel + 34, y + k * 19, line, {class: "note"}));
    y += 8 + 19 * [].concat(label).length;
  }
  return y;
}
const dmfDotMark = (tone, r) => (g, x, y) => el("circle", {cx: x, cy: y, r}, el("g", {class: `dot ${tone}`}, g));
const dmfArrowMark = tone => (g, x, y) => dmfArrow(g, [x - 10, y], [x + 12, y], {tone, width: 2});

// Wraps a paragraph into lines of at most `width` characters.
function dmfParagraph(g, x, y, str, width = 38, cls = "note") {
  const lines = [];
  for (const word of str.split(" ")) {
    const last = lines.length - 1;
    if (last >= 0 && (lines[last] + " " + word).length <= width) lines[last] += " " + word;
    else lines.push(word);
  }
  lines.forEach((line, k) => text(g, x, y + k * 20, line, {class: cls}));
  return y + lines.length * 20;
}

// Mode labels above the modes, so that the text can name them.
function dmfModeLabels(g) {
  ["A", "B", "C"].forEach((name, k) => {
    const {m, s} = DMF_DATA[k];
    text(g, dmfPx(m[0]), dmfPy(m[1]) - 2.6 * s * dmfView.scale - 8, `мода ${name}`, {class: "tick", "text-anchor": "middle"});
  });
}

function dmfBackground(plot) {
  dmfPoints(plot, DMF_DATA_POINTS, "s3", 2.2);
  dmfModeLabels(plot);
}

// Density of the noisy student, to tell where its outputs can land.
function dmfGenDensity(x, y, sigma) {
  return DMF_GEN.reduce((acc, c) => {
    const v = c.s * c.s + sigma * sigma;
    return acc + c.w / (2 * Math.PI * v) * Math.exp(-((x - c.m[0]) ** 2 + (y - c.m[1]) ** 2) / (2 * v));
  }, 0);
}

// ---- The field at a grid of noisy points, one tab per term ----
const DMF_FIELD_TERMS = {
  teacher: {tab: "учитель", tone: "s3", legend: "куда тянет учитель",
    note: "Учитель везде тянет к ближайшим данным. Если бы действовала только эта сила, все выходы ученика стянулись бы в центры мод."},
  critic: {tab: "критик", tone: "s1", legend: "куда тянет критик",
    note: "Критик тянет туда, где ученик уже выдаёт много. В шаг DMD он входит с минусом, то есть отталкивает выходы от их собственных скоплений."},
  step: {tab: "разность — шаг DMD", tone: "s2", legend: "учитель минус критик",
    note: {
      low: "Разность ведёт выходы из пустоты к данным и растаскивает слишком плотное скопление на моде A. На моде C ученик совпал с данными, и стрелки почти нулевые. Бледные стрелки стоят там, куда выходы ученика не попадают: у моды B поле тянет, но тянуть там некого.",
      high: "Большой шум стирает детали и оставляет грубую картину: у ученика лишняя масса между модами и нет массы у моды B. Поле сносит выходы в сторону B, и теперь до неё дотягиваются выходы из середины. Мелкие поправки у мод A и C даёт малый шум.",
    }},
};
const dmfFieldState = {term: "step", noise: "low"};
const DMF_GRID = {x: [-2.6, 2.6], y: [-1.8, 1.8], step: 0.4, gain: 0.7, cap: 0.3};

function drawDmfField() {
  const {svg, g, plot} = dmfStart("dmd-field"), term = DMF_FIELD_TERMS[dmfFieldState.term];
  const sigma = DMF_NOISE[dmfFieldState.noise].sigma, {step, gain, cap} = DMF_GRID;
  dmfBackground(plot);
  dmfPoints(plot, DMF_GEN_POINTS, "s1", 3.2);
  // Only the step is dimmed: it acts on the student's outputs, while each score alone is a property of the whole plane.
  const peak = dmfGenDensity(...DMF_GEN[0].m, sigma);
  for (let x = DMF_GRID.x[0]; x <= DMF_GRID.x[1] + 1e-9; x += step) for (let y = DMF_GRID.y[0]; y <= DMF_GRID.y[1] + 1e-9; y += step) {
    const v = dmfVectors(x, y, sigma)[dmfFieldState.term], len = Math.hypot(...v);
    if (len < 1e-3) continue;
    const shown = Math.min(cap, gain * len) / len;
    const reach = dmfFieldState.term === "step" ? Math.min(1, 40 * dmfGenDensity(x, y, sigma) / peak) : 1;
    dmfArrow(plot, dmfP([x, y]), dmfP([x + v[0] * shown, y + v[1] * shown]), {tone: term.tone, width: 1.6, head: 5, opacity: 0.2 + 0.8 * reach});
  }
  const hit = el("rect", {...Object.fromEntries(["x", "y"].map(k => [k, DMF.box[k]])), width: DMF.box.w, height: DMF.box.h, class: "hit"}, g);
  hit.addEventListener("mousemove", ev => {
    const p = svgPoint(svg, ev), [x, y] = dmfFromPixel([p.x, p.y]), v = dmfVectors(x, y, sigma), len = u => fmt(Math.hypot(...u));
    showTip(ev, `длина стрелки в этой точке<br>учитель: ${len(v.teacher)}<br>критик: ${len(v.critic)}<br>учитель минус критик: ${len(v.step)}`);
  });
  hit.addEventListener("mouseleave", hideTip);
  const y = dmfLegend(g, DMF.box.y + 14, [
    [dmfDotMark("s3", 3), "данные"],
    [dmfDotMark("s1", 3.5), "выходы ученика"],
    [dmfArrowMark(term.tone), term.legend],
  ]);
  // Only the step changes its story with the noise level; each score alone reads the same at any level.
  dmfParagraph(g, DMF.panel + 12, y + 16, typeof term.note === "string" ? term.note : term.note[dmfFieldState.noise]);
}

function setupDmfField() {
  tabs("dmd-field-term", Object.fromEntries(Object.entries(DMF_FIELD_TERMS).map(([k, t]) => [k, t.tab])), dmfFieldState, "term", drawDmfField);
  tabs("dmd-field-noise", Object.fromEntries(Object.entries(DMF_NOISE).map(([k, t]) => [k, t.tab])), dmfFieldState, "noise", drawDmfField);
}
