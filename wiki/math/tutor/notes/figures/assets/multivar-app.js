// Figures of the note on extrema of functions of several variables. Relies on figures.js, plot.js, surface.js and
// the small helpers of multivar.js (fvLayers, fvClear, fvArrow, fvPlaceBox); every name here starts with ma/MA.

const MA_W = 760;

// A number for TeX with a decimal comma and at most two decimals; values that round to zero give a plain 0.
function maTexNum(v) {
  const r = Math.round(v * 100) / 100;
  if (Math.abs(r) < 1e-9) return "0";
  return String(r).replace(".", "{,}");
}
// The same number in parentheses when it is negative, for products like a·c.
const maTexPar = v => maTexNum(v).startsWith("-") ? `(${maTexNum(v)})` : maTexNum(v);

// Sign of a value with a tolerance: the sliders move by 0,1, and products like 0,6² should read as exact.
const maSign = v => Math.abs(v) < 1e-9 ? 0 : Math.sign(v);
// The series of a sign: positive values are green, negative orange, as on the level map of the note's example.
const maTone = s => s > 0 ? "s3" : s < 0 ? "s2" : "ink-2";

// A row of toggle buttons; on(value) says which ones are lit. Returns a function that relights them.
function maButtons(id, items, pick, on) {
  const box = document.getElementById(id);
  const buttons = items.map((item, k) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = item.name;
    button.addEventListener("click", () => pick(k));
    box.appendChild(button);
    return button;
  });
  const relight = () => buttons.forEach((b, k) => b.classList.toggle("on", on(k)));
  relight();
  return relight;
}

// ======== Sign of the quadratic form Q = a dx² + 2b dx dy + c dy² ========

const MA_Q_PRESETS = [
  {a: 2, b: 0, c: 4, name: "2dx² + 4dy²"},
  {a: -2, b: 0, c: -4, name: "−2dx² − 4dy²"},
  {a: 2, b: 0, c: -4, name: "2dx² − 4dy²"},
  {a: 0, b: 1, c: 0, name: "2dx dy"},
  {a: 2, b: 0, c: 0, name: "2dx² (вырожденная)"},
];
// Half the vertical range of the 3D box is the first of these that holds the largest |Q| on the square.
const MA_Q_ZMAX = [1, 2, 4, 8, 12, 16];
const maQ = {a: 2, b: 0, c: 4, view: {az: -34, el: 30}};
let maQL = null;

const maQf = (x, y) => maQ.a * x * x + 2 * maQ.b * x * y + maQ.c * y * y;

function maSetupQuadform() {
  const svg = document.getElementById("ma-quadform");
  const layers = fvLayers(svg, MA_W, 596, ["three", "labels", "map", "panel"]);
  const drag = el("rect", {x: 0, y: 64, width: 450, height: 400, class: "surf-drag"}, svg);
  const P = plotPlane({x: [-1, 1], y: [-1, 1], box: [490, 78, 240, 240]});
  const hit = el("rect", {x: P.bx, y: P.by, width: P.bw, height: P.bh, class: "hit-area"}, svg);
  const scene = surfScene({svg, f: maQf, box: [0, 70, 450, 390], scale: 128, x: [-1, 1], y: [-1, 1], z: [-8, 8], height: 1.25,
    n: 32, every: 4, view: maQ.view, section: 0, names: {x: "dx", y: "dy", z: "z"}, xTicks: [-0.5, 0, 0.5], yTicks: [-0.5, 0, 0.5],
    extras: (cam, light) => maQZeroPieces(cam, light)});
  maQL = {svg, layers, scene, P};
  const sliders = Object.fromEntries(["a", "b", "c"].map(k => [k, plotSlider(`ma-q-${k}`, maQ, k, v => fmt(v, 1), () => { relight(); maDrawQuadform(); })]));
  const relight = maButtons("ma-q-presets", MA_Q_PRESETS, k => {
    for (const key of ["a", "b", "c"]) { sliders[key].value = MA_Q_PRESETS[k][key]; maQ[key] = MA_Q_PRESETS[k][key]; }
    for (const key of ["a", "b", "c"]) document.getElementById(`ma-q-${key}-value`).textContent = fmt(maQ[key], 1);
    relight();
    maDrawQuadform();
  }, k => ["a", "b", "c"].every(key => Math.abs(MA_Q_PRESETS[k][key] - maQ[key]) < 1e-9));
  document.getElementById("ma-q-reset").addEventListener("click", () => { surfHome(scene); maDrawQuadform3D(false); });
  surfRotate(maQ.view, drag, light => maDrawQuadform3D(light));
  hit.addEventListener("mousemove", ev => {
    const [x, y] = P.inv([svgPoint(svg, ev).x, svgPoint(svg, ev).y]);
    showTip(ev, `dx = ${fvNum(x)}, dy = ${fvNum(y)}<br>Q = ${fvNum(maQf(x, y))}`);
  });
  hit.addEventListener("mouseleave", hideTip);
}

// For screenshots and the console: turn the view, or set the coefficients.
function maQuadformView(az, el) { Object.assign(maQ.view, {az, el}); maDrawQuadform3D(false); }
function maQuadformSet(a, b, c) {
  for (const [k, v] of Object.entries({a, b, c})) {
    document.getElementById(`ma-q-${k}`).value = v;
    document.getElementById(`ma-q-${k}`).dispatchEvent(new Event("input"));
  }
}

// What the form is: its minors, the verdict and the directions where it vanishes. Q(cos φ, sin φ) = A + R cos(2φ − δ),
// so Q = 0 on the lines at the angles (δ ± arccos(−A/R))/2; their number depends on the sign of A² − R² = ac − b².
function maQInfo() {
  const {a, b, c} = maQ, d1 = a, d2 = a * c - b * b, s1 = maSign(d1), s2 = maSign(d2);
  const A = (a + c) / 2, B = (a - c) / 2, R = Math.hypot(B, b), delta = Math.atan2(b, B);
  const zero = Math.abs(a) < 1e-9 && Math.abs(b) < 1e-9 && Math.abs(c) < 1e-9;
  let lines = [];
  if (!zero && s2 < 0) lines = [1, -1].map(k => (delta + k * Math.acos(Math.max(-1, Math.min(1, -A / R)))) / 2);
  else if (!zero && s2 === 0) lines = [(delta + (A > 0 ? Math.PI : 0)) / 2];
  const kind = zero ? "zero" : s2 < 0 ? "saddle" : s2 === 0 ? "degenerate" : s1 > 0 ? "min" : "max";
  let zmax = 0;
  for (let i = 0; i <= 40; i++) for (let j = 0; j <= 40; j++) zmax = Math.max(zmax, Math.abs(maQf(-1 + i / 20, -1 + j / 20)));
  zmax = MA_Q_ZMAX.find(v => v >= zmax - 1e-9) || MA_Q_ZMAX[MA_Q_ZMAX.length - 1];
  return {d1, d2, s1, s2, kind, lines, zmax, zero};
}

// A point where the ray from the origin at the angle t leaves the square [−1, 1]².
const maQEdge = t => { const c = Math.cos(t), s = Math.sin(t), r = 1 / Math.max(Math.abs(c), Math.abs(s)); return [r * c, r * s]; };

// The lines Q = 0 at height 0, cut into short pieces sorted among the cells. The surface only touches the plane
// along a line of a degenerate form, where the level lines of surface.js find nothing; these pieces draw it.
function maQZeroPieces(cam, light) {
  const info = maQL.info, P = cam.project, items = [], segs = light ? 8 : 24;
  for (const t of info.lines) {
    const [ex, ey] = maQEdge(t);
    for (let s = 0; s < segs; s++) {
      const u = -1 + 2 * s / segs, v = -1 + 2 * (s + 1) / segs;
      const a = P([u * ex, u * ey, 0]), b = P([v * ex, v * ey, 0]);
      items.push({depth: (a[2] + b[2]) / 2 + 0.08, draw: g => el("line", {x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: "surf-section"}, g)});
    }
  }
  return items;
}

function maDrawQuadform() {
  if (!maQL) return;
  maQL.info = maQInfo();
  maDrawQuadform3D(false);
  maDrawQuadformLabels();
  maDrawQuadformMap();
  maDrawQuadformPanel();
}

// Level lines of Q: three on each side of zero, a quarter of the box height apart.
const maQLevels = zmax => [1, 2, 3].flatMap(k => [{c: k * zmax / 4, cls: "s3"}, {c: -k * zmax / 4, cls: "s2"}]);

function maDrawQuadform3D(light) {
  const {scene, info} = maQL, g = fvClear(maQL.layers.three), zm = info.zmax;
  if (scene.zmax !== zm || scene.key !== `${maQ.a},${maQ.b},${maQ.c}`) {
    scene.cache.clear();
    scene.key = `${maQ.a},${maQ.b},${maQ.c}`;
    scene.zmax = zm;
  }
  scene.z = [-zm, zm];
  scene.zTicks = [-zm, -zm / 2, 0, zm / 2, zm];
  scene.zTick = v => fvNum(v, Math.abs(v - Math.round(v)) < 1e-9 ? 0 : 1);
  scene.levels = maQLevels(zm);
  scene.marks = [{at: [0, 0, 0], cls: "ink"}];
  surfDraw(scene, g, {light});
}

// Title, legend and hint of the 3D panel; they do not move with the view.
function maDrawQuadformLabels() {
  const g = fvClear(maQL.layers.labels);
  richNote(el("g", {class: "ink"}, g), 16, 20, ["поверхность", {tex: "z = Q(dx, dy)", plain: "z = Q(dx, dy)"}]);
  el("rect", {x: 16, y: 34, width: 30, height: 16, class: "surf-plane"}, g);
  el("line", {x1: 16, y1: 42, x2: 46, y2: 42, class: "surf-section"}, g);
  richNote(el("g", {class: "ink"}, g), 54, 47, ["плоскость", {tex: "z = 0", plain: "z = 0"}, "и линии", {tex: "Q = 0", plain: "Q = 0"}], {cls: "tick"});
  text(g, 16, 68, "перетащите мышью, чтобы повернуть", {class: "tick"});
}

// The top view: the square split by the lines Q = 0 into parts where Q > 0 and Q < 0, with the level lines.
function maDrawQuadformMap() {
  const {svg, P, info} = maQL, g = fvClear(maQL.layers.map);
  richNote(el("g", {class: "ink"}, g), 490, 20, ["вид сверху: знак", {tex: "Q", plain: "Q"}]);
  // Fill: runs of angles with one sign of Q on the unit circle become sectors cut by the square.
  if (!info.zero) {
    const angles = [...Array.from({length: 361}, (_, i) => i * Math.PI / 180), ...[1, 3, 5, 7].map(k => k * Math.PI / 4),
      ...info.lines.flatMap(t => [0, 1, 2, 3].map(k => ((t + k * Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)))].sort((u, v) => u - v);
    const signAt = t => maSign(maQf(Math.cos(t), Math.sin(t)));
    let run = null;
    const flush = () => {
      if (!run || run.sign === 0) return;
      el("polygon", {points: [[0, 0], ...run.pts].map(p => P.P(p).join(",")).join(" "), class: `zone ${maTone(run.sign)}`}, g);
    };
    for (let k = 0; k + 1 < angles.length; k++) {
      const [u, v] = [angles[k], angles[k + 1]];
      if (v - u < 1e-12) continue;
      const sign = signAt((u + v) / 2);
      if (!run || run.sign !== sign) { flush(); run = {sign, pts: [maQEdge(u)]}; }
      run.pts.push(maQEdge(v));
    }
    flush();
  }
  sketch(svg, g, `M${P.bx},${P.by} H${P.bx + P.bw} V${P.by + P.bh} H${P.bx} Z`, {key: "ma-q-frame", width: 1, tone: "ink-3", dash: [5, 5], roughness: 0.4});
  const grid = surfSample(maQf, [-1, 1], [-1, 1], 80);
  fvMapLevels(svg, g, P, grid, maQLevels(info.zmax).map(lv => ({c: lv.c, color: `var(--${lv.cls}-stroke)`, width: 1.3})), `ma-q-lv-${maQ.a},${maQ.b},${maQ.c}`);
  plotAxes(svg, el("g", {class: "halo"}, g), P, {key: "ma-q-axes", xTicks: [-0.5, 0.5], yTicks: [-0.5, 0.5], xLabel: "dx", yLabel: "dy"});
  for (const t of info.lines) {
    const [ex, ey] = maQEdge(t), a = P.P([-ex, -ey]), b = P.P([ex, ey]);
    sketch(svg, el("g", {class: "accent"}, g), `M${a[0]},${a[1]} L${b[0]},${b[1]}`, {key: `ma-q-zero-${t.toFixed(3)}`, width: 3, tone: "accent", roughness: 0.3});
  }
  sketchDot(svg, g, P.P([0, 0]), {key: "ma-q-o", cls: "dot ink", size: 8});

  // Legend under the map.
  const ly = P.by + P.bh + 44, legend = el("g", {}, g);
  const swatch = (x, cls, tex) => {
    el("rect", {x, y: ly - 12, width: 22, height: 14, class: `zone ${cls}`}, legend);
    el("rect", {x, y: ly - 12, width: 22, height: 14, fill: "none", class: `ma-swatch ${cls}`, style: "fill: none"}, legend);
    mathLabel(el("g", {class: "ink"}, legend), x + 28, ly, tex, tex, "start", 15);
  };
  swatch(P.bx, "s3", "Q > 0");
  swatch(P.bx + 86, "s2", "Q < 0");
  el("line", {x1: P.bx + 172, y1: ly - 5, x2: P.bx + 194, y2: ly - 5, class: "ma-zero-line"}, legend);
  mathLabel(el("g", {class: "ink"}, legend), P.bx + 200, ly, "Q = 0", "Q = 0", "start", 15);
  if (!info.zero) text(legend, P.bx, ly + 28, "тонкие линии — уровни", {class: "tick"});
  if (!info.zero) mathLabel(el("g", {class: "ink-2"}, legend), P.bx + 4, ly + 54, `Q = \\pm ${maTexNum(info.zmax / 4)},\\ \\pm ${maTexNum(info.zmax / 2)},\\ \\pm ${maTexNum(3 * info.zmax / 4)}`, "Q = ±…", "start", 15);
  text(legend, P.bx, ly + 80, "наведите курсор, чтобы увидеть Q в точке", {class: "tick"});
}

// The form written out with the current numbers: Q = a dx² + 2b dx dy + c dy², zero terms left out.
function maQFormTex() {
  const terms = [[maQ.a, "dx^2"], [2 * maQ.b, "dx\\,dy"], [maQ.c, "dy^2"]].filter(([k]) => Math.abs(k) > 1e-9);
  if (!terms.length) return "0";
  return terms.map(([k, v], i) => {
    const abs = Math.abs(k), coef = Math.abs(abs - 1) < 1e-9 ? "" : `${maTexNum(abs)}\\,`;
    return `${k < 0 ? (i ? " - " : "-") : i ? " + " : ""}${coef}${v}`;
  }).join("");
}

// Under the figure: the form, its matrix, both minors and the verdict.
function maDrawQuadformPanel() {
  const {info} = maQL, g = fvClear(maQL.layers.panel), {a, b, c} = maQ, x0 = 16;
  const row = (y, cls, parts) => richNote(el("g", {class: cls}, g), x0, y, parts);
  row(510, "ink", [{tex: `Q = ${maQFormTex()},`, plain: "Q"}, "матрица формы", {
    tex: `\\begin{pmatrix} a & b \\\\ b & c \\end{pmatrix} = \\begin{pmatrix} ${maTexNum(a)} & ${maTexNum(b)} \\\\ ${maTexNum(b)} & ${maTexNum(c)} \\end{pmatrix}`, plain: "(a b; b c)"}]);
  row(552, "ink", [{tex: `\\Delta_1 = a = ${maTexNum(info.d1)}, \\qquad \\Delta_2 = ac - b^2 = ${maTexPar(a)} \\cdot ${maTexPar(c)} - ${maTexPar(b)}^2 = ${maTexNum(info.d2)}`, plain: "Δ1, Δ2"}]);
  const verdict = {
    min: [`\\Delta_1 > 0,\\ \\Delta_2 > 0`, ["форма положительно определена"], "минимум"],
    max: [`\\Delta_1 < 0,\\ \\Delta_2 > 0`, ["форма отрицательно определена"], "максимум"],
    saddle: [`\\Delta_2 < 0`, ["форма неопределена"], "седло, экстремума нет"],
    degenerate: [`\\Delta_2 = 0`, ["форма вырождена"], "признак молчит"],
    zero: [`\\Delta_2 = 0`, ["форма вырождена,", {tex: "Q \\equiv 0", plain: "Q ≡ 0"}], "признак молчит"],
  }[info.kind];
  row(588, "ink", [{tex: `${verdict[0]}{:}`, plain: verdict[0]}, ...verdict[1], {tex: "\\Rightarrow", plain: "⇒"}, verdict[2]]);
}

// ======== f = x y e^(−x² − y²) near a stationary point and its quadratic approximation ========

const MA_H_R = Math.SQRT1_2, MA_H_K = 2 / Math.E;
const maHf = (x, y) => x * y * Math.exp(-x * x - y * y);
// Each point keeps its Hessian exactly, as in the note, and the TeX of what the panel shows.
const MA_H_POINTS = [
  {at: [0, 0], name: "(0, 0)", kind: "saddle", H: [[0, 1], [1, 0]], z: [-0.3, 0.3], zTicks: [-0.2, 0, 0.2], height: 1.5,
    Mtex: "(0,\\ 0)", ftex: "0", d2tex: "2\\,dx\\,dy", Htex: "\\begin{pmatrix} 0 & 1 \\\\ 1 & 0 \\end{pmatrix}", d1tex: "0", dd2tex: "-1"},
  {at: [MA_H_R, MA_H_R], name: "(1/√2, 1/√2)", kind: "max"},
  {at: [-MA_H_R, -MA_H_R], name: "(−1/√2, −1/√2)", kind: "max"},
  {at: [MA_H_R, -MA_H_R], name: "(1/√2, −1/√2)", kind: "min"},
  {at: [-MA_H_R, MA_H_R], name: "(−1/√2, 1/√2)", kind: "min"},
];
for (const p of MA_H_POINTS) {
  if (p.kind === "saddle") continue;
  // At a maximum d²f < 0 and f(M) = 1/(2e) > 0; at a minimum both signs flip.
  const s = p.kind === "max" ? -1 : 1, m = s < 0 ? "-" : "", fm = s < 0 ? "" : "-";
  const half = v => v > 0 ? "\\tfrac{1}{\\sqrt{2}}" : "-\\tfrac{1}{\\sqrt{2}}";
  Object.assign(p, {H: [[s * MA_H_K, 0], [0, s * MA_H_K]], z: s < 0 ? [-0.04, 0.22] : [-0.22, 0.04], height: 1.2, zTicks: s < 0 ? [0, 0.1, 0.2] : [-0.2, -0.1, 0],
    Mtex: `\\left(${half(p.at[0])},\\ ${half(p.at[1])}\\right)`, ftex: `${fm}\\tfrac{1}{2e} \\approx ${fm}0{,}18`,
    d2tex: `${m}\\tfrac{2}{e}\\left(dx^2 + dy^2\\right)`, Htex: `\\tfrac{2}{e} \\begin{pmatrix} ${m}1 & 0 \\\\ 0 & ${m}1 \\end{pmatrix}`,
    d1tex: `${m}\\tfrac{2}{e} \\approx ${m}0{,}74`, dd2tex: "\\tfrac{4}{e^2} \\approx 0{,}54"});
}
// Lines of the grid of the approximation per side of the square.
const MA_H_MESH = 4;
const maH = {pt: 0, phi: Math.PI / 4, view: {az: -30, el: 26}};
let maHL = null;

// d²f(M) on the vector (h, k) and the quadratic approximation f(M) + ½ d²f(M) at the point (x, y).
const maHd2 = (p, h, k) => p.H[0][0] * h * h + 2 * p.H[0][1] * h * k + p.H[1][1] * k * k;
const maHq = p => (x, y) => maHf(...p.at) + 0.5 * maHd2(p, x - p.at[0], y - p.at[1]);
const maHticks = ([lo, hi]) => [-1, -0.5, 0, 0.5, 1].filter(v => v > lo + 0.05 && v < hi - 0.05);

function maSetupHessian() {
  const svg = document.getElementById("ma-hessian");
  const layers = fvLayers(svg, MA_W, 600, ["three", "labels", "graph", "panel"]);
  const drag = el("rect", {x: 0, y: 70, width: 450, height: 400, class: "surf-drag"}, svg);
  const Q = plotPlane({x: [0, Math.PI], y: [-1.2, 1.2], box: [500, 92, 228, 220]});
  const hit = el("rect", {x: Q.bx - 6, y: Q.by, width: Q.bw + 12, height: Q.bh, class: "hit-area"}, svg);
  const scenes = MA_H_POINTS.map(p => {
    const x = [p.at[0] - 0.5, p.at[0] + 0.5], y = [p.at[1] - 0.5, p.at[1] + 0.5];
    return surfScene({svg, f: maHf, box: [0, 76, 450, 390], scale: 128, x, y, z: p.z, height: p.height, n: 30, every: 3, view: maH.view,
      xTicks: maHticks(x), yTicks: maHticks(y), zTicks: p.zTicks, zTick: v => Math.abs(v) < 1e-9 ? "0" : fmt(v, 1),
      marks: [{at: [...p.at, maHf(...p.at)], cls: "ink"}], extras: (cam, light) => maHessianPieces(cam, light)});
  });
  maHL = {svg, layers, scenes, Q};
  const relight = maButtons("ma-h-points", MA_H_POINTS, k => { maH.pt = k; relight(); maDrawHessian(); }, k => k === maH.pt);
  document.getElementById("ma-h-reset").addEventListener("click", () => { surfHome(scenes[0]); maDrawHessian3D(false); });
  surfRotate(maH.view, drag, light => maDrawHessian3D(light));
  // Pointing at the graph picks the direction: light frames while the pointer moves, the full render once it rests.
  let frame = 0, rest = 0;
  hit.addEventListener("pointermove", ev => {
    const [phi] = Q.inv([svgPoint(svg, ev).x, 0]);
    // Whole degrees, so the zeros of the saddle at 0° and 90° can be hit exactly.
    maH.phi = Math.round(Math.min(180, Math.max(0, phi / SURF_DEG))) * SURF_DEG;
    maDrawHessianGraph();
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; maDrawHessian3D(true); });
    clearTimeout(rest);
    rest = setTimeout(() => { cancelAnimationFrame(frame); frame = 0; maDrawHessian3D(false); }, 180);
  });
}

// For screenshots and the console: turn the view, pick a point or a direction (in degrees).
function maHessianView(az, el) { Object.assign(maH.view, {az, el}); maDrawHessian3D(false); }
function maHessianSet(pt, deg) {
  if (pt != null) document.querySelectorAll("#ma-h-points button")[pt].click();
  if (deg != null) { maH.phi = deg * SURF_DEG; maDrawHessian(); }
}

function maDrawHessian() {
  if (!maHL) return;
  maDrawHessian3D(false);
  maDrawHessianLabels();
  maDrawHessianGraph();
  maDrawHessianPanel();
}

// The line through M in the chosen direction, clipped to the square: M + t (cos φ, sin φ), |t| ≤ tmax.
function maHLine() {
  const p = MA_H_POINTS[maH.pt], c = Math.cos(maH.phi), s = Math.sin(maH.phi);
  return {p, c, s, tmax: 0.5 / Math.max(Math.abs(c), Math.abs(s)), at: t => [p.at[0] + t * c, p.at[1] + t * s]};
}

// Pieces sorted among the cells: the grid of the quadratic approximation and the section of the surface along the
// chosen direction, both in short segments. A small bias keeps them in front where they lie on the surface near M.
function maHessianPieces(cam, light) {
  const P = cam.project, items = [], p = MA_H_POINTS[maH.pt], q = maHq(p), [x0, x1] = [p.at[0] - 0.5, p.at[0] + 0.5], [y0, y1] = [p.at[1] - 0.5, p.at[1] + 0.5];
  const seg = (A, B, cls, bias) => {
    const a = P(A), b = P(B);
    items.push({depth: (a[2] + b[2]) / 2 + bias, draw: g => el("line", {x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: cls}, g)});
  };
  const lines = MA_H_MESH, segs = light ? 6 : 20;
  for (let k = 0; k <= lines; k++) for (let s = 0; s < segs; s++) {
    const u = x0 + (x1 - x0) * k / lines, v = y0 + (y1 - y0) * k / lines, t0 = s / segs, t1 = (s + 1) / segs;
    const ya = y0 + (y1 - y0) * t0, yb = y0 + (y1 - y0) * t1, xa = x0 + (x1 - x0) * t0, xb = x0 + (x1 - x0) * t1;
    seg([u, ya, q(u, ya)], [u, yb, q(u, yb)], "ma-qmesh", 0.02);
    seg([xa, v, q(xa, v)], [xb, v, q(xb, v)], "ma-qmesh", 0.02);
  }
  const {tmax, at} = maHLine(), tone = maTone(maSign(maHd2(p, Math.cos(maH.phi), Math.sin(maH.phi)))), n = light ? 12 : 40;
  for (let s = 0; s < n; s++) {
    const a = at(-tmax + 2 * tmax * s / n), b = at(-tmax + 2 * tmax * (s + 1) / n);
    seg([...a, maHf(...a)], [...b, maHf(...b)], `ma-cut ${tone}`, 0.03);
  }
  return items;
}

function maDrawHessian3D(light) {
  const p = MA_H_POINTS[maH.pt], scene = maHL.scenes[maH.pt], g = fvClear(maHL.layers.three), svg = maHL.svg;
  const cam = surfDraw(scene, g, {light}), P = cam.project, q = maHq(p);
  // Hidden parts stay visible as thin dashes: the grid of the approximation and the section are traced again on top.
  const ghost = el("g", {}, g), [x0, y0] = [p.at[0] - 0.5, p.at[1] - 0.5];
  for (let k = 0; k <= MA_H_MESH; k++) {
    const u = x0 + k / MA_H_MESH, v = y0 + k / MA_H_MESH, ts = Array.from({length: 21}, (_, i) => i / 20);
    el("polyline", {points: surfPts(ts.map(t => P([u, y0 + t, q(u, y0 + t)]))), class: "ma-qghost"}, ghost);
    el("polyline", {points: surfPts(ts.map(t => P([x0 + t, v, q(x0 + t, v)]))), class: "ma-qghost"}, ghost);
  }
  const {c, s, tmax, at} = maHLine(), sign = maSign(maHd2(p, c, s)), tone = maTone(sign);
  const cut = Array.from({length: 61}, (_, i) => at(-tmax + 2 * tmax * i / 60)).map(xy => P([...xy, maHf(...xy)]));
  el("polyline", {points: surfPts(cut), class: `ma-cut-ghost ${tone}`}, ghost);
  // The direction: an arrow from M in the horizontal tangent plane z = f(M).
  const f0 = maHf(...p.at), M = P([...p.at, f0]), E = P([p.at[0] + 0.42 * c, p.at[1] + 0.42 * s, f0]);
  fvArrow(svg, el("g", {}, g), M, E, {key: "ma-h-dir", tone, width: 2.6, head: 11});
  el("circle", {cx: M[0], cy: M[1], r: 5.5, class: "fv-ghost-dot"}, ghost);
  if (light) return;
  // M goes in the widest gap between the arrow and both halves of the section on screen.
  const dirs = [E, cut[0], cut[cut.length - 1], cut[20], cut[40]].map(pt => Math.atan2(pt[1] - M[1], pt[0] - M[0]));
  const gap = t => Math.min(...dirs.map(u => Math.abs(Math.atan2(Math.sin(t - u), Math.cos(t - u)))));
  const best = Array.from({length: 24}, (_, i) => i * Math.PI / 12).reduce((a, b) => gap(b) > gap(a) ? b : a);
  fvPlaceBox(surfMath(el("g", {class: "ink halo"}, g), 0, 0, "M", "M", "start", 17), [(w, h) => {
    const d = 11 + Math.abs(Math.cos(best)) * w / 2 + Math.abs(Math.sin(best)) * h / 2;
    return [M[0] + d * Math.cos(best), M[1] + d * Math.sin(best)];
  }], []);
}

// Title, legend and hint of the 3D panel; they do not move with the view.
function maDrawHessianLabels() {
  const g = fvClear(maHL.layers.labels);
  richNote(el("g", {class: "ink"}, g), 16, 20, ["поверхность", {tex: "z = x y\\, e^{-x^2 - y^2}", plain: "z = xy·exp(−x²−y²)"}, "около", {tex: "M", plain: "M"}]);
  el("line", {x1: 16, y1: 42, x2: 46, y2: 42, class: "ma-qmesh"}, g);
  el("line", {x1: 31, y1: 34, x2: 31, y2: 50, class: "ma-qmesh"}, g);
  richNote(el("g", {class: "ink"}, g), 54, 47, ["сетка", {tex: "z = f(M) + \\tfrac{1}{2}\\, d^2 f(M)", plain: "z = f(M) + ½ d²f(M)"}], {cls: "tick"});
  text(g, 16, 70, "перетащите мышью, чтобы повернуть; пунктир — скрытые части", {class: "tick"});
}

// d²f(M) on the unit vector (cos φ, sin φ) for φ from 0 to π: green where it is positive, orange where negative.
function maDrawHessianGraph() {
  const {svg, Q} = maHL, g = fvClear(maHL.layers.graph), p = MA_H_POINTS[maH.pt];
  const d2 = t => maHd2(p, Math.cos(t), Math.sin(t));
  richNote(el("g", {class: "ink"}, g), 472, 20, [{tex: "d^2 f(M)", plain: "d²f(M)"}, "на векторе", {tex: "(\\cos\\varphi,\\ \\sin\\varphi)", plain: "(cos φ, sin φ)"}]);
  sketch(svg, g, `M${Q.bx},${Q.by} H${Q.bx + Q.bw} V${Q.by + Q.bh} H${Q.bx} Z`, {key: "ma-h-frame", width: 1, tone: "ink-3", dash: [5, 5], roughness: 0.4});
  // Runs of one sign, each filled down to the axis and stroked in its color.
  const n = 360, ts = Array.from({length: n + 1}, (_, i) => Math.PI * i / n), runs = [];
  for (const t of ts) {
    const v = d2(t), sign = maSign(v), last = runs[runs.length - 1];
    if (!last || (last.sign !== sign && sign !== 0)) {
      // A new run starts at the crossing of zero, shared with the run before.
      const start = last && last.pts.length ? [[last.pts[last.pts.length - 1][0], 0]] : [];
      if (last) last.pts.push(...start);
      runs.push({sign: sign || (last ? last.sign : 0), pts: [...start, [t, v]]});
    } else last.pts.push([t, v]);
  }
  for (const [k, r] of runs.entries()) {
    if (r.sign === 0) continue;
    const poly = [[r.pts[0][0], 0], ...r.pts, [r.pts[r.pts.length - 1][0], 0]].map(Q.P);
    el("polygon", {points: poly.map(q => q.join(",")).join(" "), class: `zone ${maTone(r.sign)}`}, g);
    sketchLine(svg, g, r.pts.map(Q.P), {key: `ma-h-curve-${maH.pt}-${k}`, cls: maTone(r.sign), width: 2.6});
  }
  const axes = el("g", {class: "halo"}, g);
  plotAxes(svg, axes, Q, {key: "ma-h-axes", xTicks: [], yTicks: [-1, -0.5, 0.5, 1], xLabel: "\\varphi", yLabel: "d^2 f"});
  // Ticks of φ in fractions of π, written under the axis.
  ["\\pi/4", "\\pi/2", "3\\pi/4", "\\pi"].forEach((tex, k) => {
    const x = Q.X((k + 1) * Math.PI / 4);
    el("line", {x1: x, x2: x, y1: Q.Y(0) - 4, y2: Q.Y(0) + 4, class: "axisline"}, axes);
    mathLabel(el("g", {class: "ink-2"}, axes), x, Q.Y(0) + 22, tex, tex, "middle", 14);
  });
  // Where the saddle form is largest and smallest: along the diagonals.
  const notes = el("g", {class: "halo"}, g);
  if (p.kind === "saddle") {
    // Beside each extreme, on the outer side of the curve.
    mathLabel(el("g", {class: "s3"}, notes), Q.X(Math.PI / 4 + 0.5), Q.Y(1.02) + 5, "y = x", "y = x", "middle", 15);
    mathLabel(el("g", {class: "s2"}, notes), Q.X(3 * Math.PI / 4 - 0.5), Q.Y(-1.02) + 5, "y = -x", "y = −x", "middle", 15);
  } else {
    const v = d2(0);
    mathLabel(el("g", {class: maTone(maSign(v))}, notes), Q.X(3 * Math.PI / 4), Q.Y(v) + (v > 0 ? -16 : 32), `${v > 0 ? "" : "-"}\\tfrac{2}{e} \\approx ${v > 0 ? "" : "-"}0{,}74`, "±2/e", "middle", 15);
  }
  // The chosen direction.
  const v = d2(maH.phi), tone = maTone(maSign(v));
  el("line", {x1: Q.X(maH.phi), x2: Q.X(maH.phi), y1: Q.Y(0), y2: Q.Y(v), class: "guide"}, g);
  plotPoint(svg, g, Q, [maH.phi, v], {cls: tone, key: "ma-h-run", size: 11});
  const deg = Math.round(maH.phi / SURF_DEG);
  richNote(el("g", {class: tone}, g), Q.bx, Q.by + Q.bh + 52, [{tex: `\\varphi = ${deg}^\\circ, \\quad d^2 f = ${fvTex(v)}`, plain: "φ"}]);
  text(g, Q.bx, Q.by + Q.bh + 78, "наведите курсор на график —", {class: "tick"});
  text(g, Q.bx, Q.by + Q.bh + 96, "слева появится это направление", {class: "tick"});
}

// Under the figure: the point, f(M), d²f, the Hessian, its minors and the verdict.
function maDrawHessianPanel() {
  const g = fvClear(maHL.layers.panel), p = MA_H_POINTS[maH.pt], x0 = 16;
  const row = (y, cls, parts) => richNote(el("g", {class: cls}, g), x0, y, parts);
  row(510, "ink", [{tex: `M = ${p.Mtex}, \\qquad f(M) = ${p.ftex}, \\qquad d^2 f(M) = ${p.d2tex}`, plain: "M"}]);
  row(552, "ink", [{tex: `H = ${p.Htex}, \\qquad \\Delta_1 = ${p.d1tex}, \\qquad \\Delta_2 = ${p.dd2tex}`, plain: "H"}]);
  const verdict = {
    saddle: [`\\Delta_2 < 0`, "форма неопределена", "седло, экстремума нет"],
    max: [`\\Delta_1 < 0,\\ \\Delta_2 > 0`, "форма отрицательно определена", "максимум"],
    min: [`\\Delta_1 > 0,\\ \\Delta_2 > 0`, "форма положительно определена", "минимум"],
  }[p.kind];
  row(590, "ink", [{tex: `${verdict[0]}{:}`, plain: verdict[0]}, verdict[1], {tex: "\\Rightarrow", plain: "⇒"}, verdict[2]]);
}
