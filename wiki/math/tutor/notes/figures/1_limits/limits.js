// Figures of the limits note. Relies on figures.js and plot.js; every name here starts with lim/LIM_.

// ---- Shared helpers ----
const limById = id => document.getElementById(id);
const limTex = (v, digits) => fmt(v, digits).replace(",", "{,}").replace("−", "-");
// Small numbers as a · 10^k, so a difference of 0.00001 does not read as zero.
function limTexSmall(v, digits = 5) {
  if (v === 0 || Math.abs(v) >= 10 ** -(digits - 2)) return limTex(v, digits);
  const k = Math.floor(Math.log10(Math.abs(v))), m = v / 10 ** k;
  return `${limTex(m, 2)} \\cdot 10^{${k}}`;
}
const limPlainSmall = (v, digits = 5) => v === 0 || Math.abs(v) >= 10 ** -(digits - 2)
  ? fmt(v, digits) : `${fmt(v / 10 ** Math.floor(Math.log10(Math.abs(v))), 2)}·10<sup>${Math.floor(Math.log10(Math.abs(v)))}</sup>`;

// figures.css paints every TeX label and text note in ink; inside a colored group they should take its color.
function limTint(g) {
  g.querySelectorAll(".math").forEach(n => { n.style.color = "inherit"; });
  g.querySelectorAll("text").forEach(n => { n.style.fill = "currentColor"; });
  return g;
}
// A row of text and TeX in the color of a series (cls), or in ink when cls is empty.
function limRow(parent, x, y, parts, cls = "", opts = {}) {
  const g = el("g", cls ? {class: cls} : {}, parent);
  richNote(g, x, y, parts, opts);
  return cls ? limTint(g) : g;
}

// A curved arrow like figures.js arrow(), but in the color of a tone.
function limArrow(svg, g, [sx, sy], [cx, cy], [ex, ey], key, tone = "ink") {
  sketch(svg, g, `M${sx},${sy} Q${cx},${cy} ${ex},${ey}`, {key, width: 1.4, tone});
  const angle = Math.atan2(ey - cy, ex - cx), len = 8;
  const wing = turn => [ex - len * Math.cos(angle + turn), ey - len * Math.sin(angle + turn)];
  const [l, r] = [wing(0.5), wing(-0.5)];
  sketch(svg, g, `M${l[0]},${l[1]} L${ex},${ey} L${r[0]},${r[1]}`, {key: `${key}-head`, width: 1.4, tone, roughness: 0.3});
}

// A length between two pixel points. A long one gets a dimension arrow; a short one gets two arrows that come from
// outside and point at its ends, so a narrow gap never collapses into a stray tick.
function limDim(svg, g, a, b, key) {
  const [ax, ay] = a, [bx, by] = b, len = Math.hypot(bx - ax, by - ay);
  if (len >= 26) { plotDim(svg, g, a, b, {key}); return "inside"; }
  const ux = (bx - ax) / (len || 1), uy = (by - ay) / (len || 1), tail = 18;
  const straight = (s, e, k) => limArrow(svg, g, s, [(s[0] + e[0]) / 2, (s[1] + e[1]) / 2], e, k);
  straight([ax - ux * tail, ay - uy * tail], [ax, ay], `${key}-a`);
  straight([bx + ux * tail, by + uy * tail], [bx, by], `${key}-b`);
  return "outside";
}

// An axis break: a short gap in the axis crossed by two parallel slashes.
function limBreak(svg, g, [x, y], vertical, key) {
  const bg = "fill: var(--surface-1)";
  if (vertical) {
    el("rect", {x: x - 9, y: y - 4, width: 18, height: 8, style: bg}, g);
    for (const d of [-4, 4]) sketch(svg, g, `M${x - 9},${y + d + 3} L${x + 9},${y + d - 3}`, {key: `${key}${d}`, width: 1.4, tone: "ink-2", roughness: 0.3});
  } else {
    el("rect", {x: x - 4, y: y - 9, width: 8, height: 18, style: bg}, g);
    for (const d of [-4, 4]) sketch(svg, g, `M${x + d - 3},${y + 9} L${x + d + 3},${y - 9}`, {key: `${key}${d}`, width: 1.4, tone: "ink-2", roughness: 0.3});
  }
}

// A range input that skips one value (where the function is not defined): reaching it jumps to the other side.
function limGapSlider(id, state, key, gap, show, onChange) {
  const input = limById(id), out = limById(`${id}-value`);
  const step = Number(input.step) || 0.01;
  let prev = Number(input.value);
  const sync = () => {
    let v = Number(input.value);
    if (Math.abs(v - gap) < step / 2) {
      v = prev < gap ? gap + step : gap - step;
      input.value = v;
      v = Number(input.value);
    }
    prev = v;
    state[key] = v;
    if (out) out.textContent = show(v);
  };
  input.addEventListener("input", () => { sync(); onChange(); });
  sync();
  return input;
}

const limHLine = (svg, g, P, y, key, {tone = "ink-2", dash = [7, 6], width = 1.4} = {}) =>
  sketch(svg, g, `M${P.bx},${P.Y(y)} H${P.bx + P.bw}`, {key, tone, dash, width, roughness: 0.4});

// ---- Sequence limit: x_n = (n² − 2n + 1)/(3n² − 2) → 1/3 and the ε-corridor around it ----
const LIM_SEQ_A = 1 / 3, LIM_SEQ_LAST = 100;
const limSeq = {s: 0};
const limSeqX = n => (n * n - 2 * n + 1) / (3 * n * n - 2);
// The slider runs on a log scale from 0.005 to 0.15; ε is rounded to the three digits the readout shows.
const limSeqEps = s => Math.round(5 * 30 ** s) / 1000;
// a − x_n = (6n − 5)/(3(3n² − 2)) is positive and decreasing, so once a term is inside the corridor all later ones are.
function limSeqN(eps) {
  let n = 1;
  while (LIM_SEQ_A - limSeqX(n) >= eps) n++;
  return n;
}

function limDrawSequence() {
  const svg = limById("lim-sequence");
  const g = plotReset(svg, 720, 440);
  const P = plotPlane({x: [0, 106], y: [-0.04, 0.52], box: [60, 20, 580, 330]});
  const a = LIM_SEQ_A, eps = limSeqEps(limSeq.s), N = limSeqN(eps);
  const top = P.Y(a + eps), bot = P.Y(a - eps), right = P.bx + P.bw;

  el("rect", {x: P.bx, y: top, width: P.bw, height: bot - top, class: "zone s1"}, g);
  for (const y of [top, bot]) el("line", {x1: P.bx, x2: right, y1: y, y2: y, style: "stroke: var(--s1-stroke); stroke-width: 1; opacity: .7"}, g);
  plotAxes(svg, g, P, {xTicks: plotRange(10, 100, 10), yTicks: plotRange(0.1, 0.5, 0.1), xLabel: "n", yLabel: "x_n", key: "lim-seq-axes"});
  limHLine(svg, g, P, a, "lim-seq-a");

  // Corridor labels on the right: the limit itself always, its edges while there is room between them.
  mathLabel(g, right + 10, P.Y(a) + 6, "a = \\tfrac{1}{3}", "a = 1/3", "start", 15);
  if (P.Y(a) - top >= 26) {
    limRow(g, right + 10, top + 5, [{tex: "a + \\varepsilon", plain: "a + ε"}], "s1");
    limRow(g, right + 10, bot + 5, [{tex: "a - \\varepsilon", plain: "a − ε"}], "s1");
  }
  // The half-width ε sits in the upper half of the corridor, which the terms (all below a) never reach.
  const dimX = P.X(103.2), dim = el("g", {class: "ink"}, g);
  const mode = limDim(svg, dim, [dimX, P.Y(a) - 1], [dimX, top + 1], "lim-seq-eps");
  mathLabel(dim, dimX - 8, mode === "inside" ? (P.Y(a) + top) / 2 + 6 : top - 9, "\\varepsilon", "ε", "end", 17);

  // The terms: gray before N (outside the corridor), blue from N on (inside for good).
  for (let n = 1; n <= LIM_SEQ_LAST; n++) {
    sketchDot(svg, g, [P.X(n), P.Y(limSeqX(n))], {key: `lim-seq-${n}`, cls: `dot ${n >= N ? "s1" : "s4"}`, size: 5.5});
  }

  if (N <= LIM_SEQ_LAST) {
    sketch(svg, g, `M${P.X(N)},${P.by + 2} V${P.Y(0)}`, {key: "lim-seq-N", tone: "ink", dash: [6, 5], width: 1.4, roughness: 0.4});
    const far = N > 78;
    mathLabel(g, P.X(N) + (far ? -7 : 7), P.by + 16, `N = ${N}`, `N = ${N}`, far ? "end" : "start", 16);
  } else {
    const off = el("g", {class: "ink"}, g);
    limRow(off, right - 34, P.by + 16, [{tex: `N = ${N}`, plain: `N = ${N}`}, "— правее края графика"], "", {anchor: "end"});
    limArrow(svg, off, [right - 28, P.by + 11], [right - 16, P.by + 11], [right - 4, P.by + 11], "lim-seq-off");
  }

  // Readout and legend under the plot.
  const y1 = 388, y2 = 420;
  limRow(g, 60, y1, [{tex: `\\varepsilon = ${limTex(eps, 3)}`, plain: `ε = ${fmt(eps, 3)}`}]);
  const legend = (x, cls, label) => {
    sketchDot(svg, g, [x, y1 - 5], {key: `lim-seq-leg-${cls}`, cls: `dot ${cls}`, size: 7});
    limRow(g, x + 10, y1, label, cls);
  };
  legend(250, "s4", [{tex: "n < N", plain: "n < N"}, "— вне коридора"]);
  legend(470, "s1", [{tex: "n \\geq N", plain: "n ≥ N"}, "— внутри навсегда"]);
  // When N is past the last plotted term, the number is still exact: it is computed, not read off the plot.
  const tail = N > LIM_SEQ_LAST ? ["— номер", {tex: "N", plain: "N"}, "за правым краем графика"]
    : [{tex: "(a - \\varepsilon,\\ a + \\varepsilon)", plain: "(a − ε, a + ε)"}];
  limRow(g, 60, y2, ["все", {tex: "x_n", plain: "xₙ"}, "при", {tex: `n \\geq N = ${N}`, plain: `n ≥ N = ${N}`},
    "лежат в коридоре", ...tail]);

  plotHover(svg, g, P, x => {
    const n = Math.min(LIM_SEQ_LAST, Math.max(1, Math.round(x))), v = limSeqX(n);
    return `n = ${n}<br>x<sub>n</sub> = ${fmt(v, 4)}<br>${n >= N ? "в коридоре" : "вне коридора"}`;
  });
}

function limSetupSequence() {
  limById("lim-eps").value = Math.log(10) / Math.log(30);  // ε = 0.05
  plotSlider("lim-eps", limSeq, "s", s => fmt(limSeqEps(s), 3), limDrawSequence);
}

// ---- The number e: (1 + 1/n)^n grows towards e ----
const limE = {s: 1};
const limEVal = n => Math.exp(n * Math.log1p(1 / n));
const limEN = s => Math.round(10 ** s);

function limDrawE() {
  const svg = limById("lim-e");
  const g = plotReset(svg, 720, 420);
  const P = plotPlane({x: [0, 56], y: [1.9, 2.85], box: [60, 20, 560, 360]});
  const n = limEN(limE.s), v = limEVal(n), slot = 54, at = n <= 50 ? n : slot;

  plotAxes(svg, g, P, {xTicks: plotRange(10, 50, 10), yTicks: plotRange(2, 2.8, 0.2), xLabel: "n", yLabel: "y", key: "lim-e-axes"});
  limBreak(svg, g, [P.X(0), P.Y(1.95)], true, "lim-e-ybreak");
  limHLine(svg, g, P, Math.E, "lim-e-asym");
  mathLabel(g, P.X(2.2), P.Y(Math.E) - 10, "e = 2{,}718\\ldots", "e = 2,718…", "start", 16);

  for (let k = 1; k <= 50; k++) sketchDot(svg, g, [P.X(k), P.Y(limEVal(k))], {key: `lim-e-${k}`, cls: "dot s1", size: 7});

  // Beyond 50 the chosen term moves to its own slot past a break in the n axis, labeled with its number.
  if (n > 50) {
    limBreak(svg, g, [P.X(52), P.Y(1.9)], false, "lim-e-xbreak");
    el("line", {x1: P.X(slot), x2: P.X(slot), y1: P.Y(1.9) - 4, y2: P.Y(1.9) + 4, class: "axisline"}, g);
    text(g, P.X(slot), P.Y(1.9) + 19, String(n), {"text-anchor": "middle", class: "tick"});
  }
  const gap = P.Y(v) - P.Y(Math.E);
  if (gap > 3) sketch(svg, el("g", {}, g), `M${P.X(at)},${P.Y(v)} V${P.Y(Math.E)}`, {key: "lim-e-gap", width: 3.5, tone: "s3", roughness: 0.2});
  el("line", {x1: P.X(at), x2: P.X(at), y1: P.Y(v) + 7, y2: P.Y(1.9), class: "guide"}, g);
  sketchDot(svg, g, [P.X(at), P.Y(v)], {key: "lim-e-sel", cls: "dot s2", size: 12});

  // The terms past n = 20 are all above 2.65, so the lower right of the plot is free for the readout.
  const px = P.X(21), py = P.Y(2.42), pow = "\\left(1 + \\frac{1}{n}\\right)^{n}";
  limRow(g, px, py, [{tex: `n = ${n}`, plain: `n = ${n}`}]);
  limRow(g, px, py + 46, [{tex: `${pow} = ${limTex(v, 6)}`, plain: `(1 + 1/n)ⁿ = ${fmt(v, 6)}`}], "s2");
  limRow(g, px, py + 96, [{tex: `e - ${pow} = ${limTex(Math.E - v, 6)}`, plain: `e − (1 + 1/n)ⁿ = ${fmt(Math.E - v, 6)}`}], "s3");

  plotHover(svg, g, P, x => {
    const k = n > 50 && x > 52 ? n : Math.min(50, Math.max(1, Math.round(x)));
    return `n = ${k}<br>(1 + 1/n)<sup>n</sup> = ${fmt(limEVal(k), 6)}`;
  });
}

function limSetupE() {
  plotSlider("lim-n", limE, "s", s => String(limEN(s)), limDrawE);
}

// ---- Limits of functions: 1/x near zero and at infinity; a jump of a piecewise function ----
const limFn = {tab: "inv", x1: 0.5, x2: 0.6};
const limJump = x => x < 1 ? x : x * x - 1;

function limDrawFunction() {
  const svg = limById("lim-function");
  const g = plotReset(svg, 720, 430);
  // .controls label sets display, which overrides the hidden attribute, so the inactive slider is hidden by style.
  limById("lim-x1-box").style.display = limFn.tab === "inv" ? "" : "none";
  limById("lim-x2-box").style.display = limFn.tab === "jump" ? "" : "none";
  if (limFn.tab === "inv") limDrawInverse(svg, g); else limDrawJump(svg, g);
}

// The moving point: on the plot when it fits, otherwise an arrow at the edge shows where it went.
function limMovingPoint(svg, g, P, x, y, key) {
  const pt = el("g", {class: "accent"}, g);
  if (y >= P.y0 && y <= P.y1) {
    plotDrop(g, P, [x, y]);
    sketchDot(svg, pt, P.P([x, y]), {key, cls: "dot accent", size: 12});
    return;
  }
  const up = y > P.y1, edge = up ? P.by : P.by + P.bh, dir = up ? -1 : 1;
  el("line", {x1: P.X(x), x2: P.X(x), y1: P.Y(0), y2: edge - dir * 30, class: "guide"}, g);
  limArrow(svg, pt, [P.X(x), edge - dir * 30], [P.X(x), edge - dir * 15], [P.X(x), edge], `${key}-out`, "accent");
  return up ? "above" : "below";
}

function limDrawInverse(svg, g) {
  const P = plotPlane({x: [-5.6, 5.6], y: [-5.6, 5.6], box: [40, 20, 600, 390]});
  const f = x => 1 / x, x = limFn.x1, y = f(x);
  plotAxes(svg, g, P, {xTicks: [2, 4], yTicks: [2, 4], key: "lim-inv-axes"});
  // Negative ticks are labeled on the empty side of each axis: below and to the left runs the left branch.
  for (const v of [-4, -2]) {
    el("line", {x1: P.X(v), x2: P.X(v), y1: P.Y(0) - 4, y2: P.Y(0) + 4, class: "axisline"}, g);
    text(g, P.X(v), P.Y(0) - 9, plotTick(v), {"text-anchor": "middle", class: "tick"});
    el("line", {x1: P.X(0) - 4, x2: P.X(0) + 4, y1: P.Y(v), y2: P.Y(v), class: "axisline"}, g);
    text(g, P.X(0) + 9, P.Y(v) + 4, plotTick(v), {"text-anchor": "start", class: "tick"});
  }
  plotCurve(svg, g, P, f, {cls: "s1", key: "lim-inv-r", from: 0.05, to: 5, n: 600});
  plotCurve(svg, g, P, f, {cls: "s1", key: "lim-inv-l", from: -5, to: -0.05, n: 600});

  // Where each end of the hyperbola goes, with an arrow to that end.
  const note = el("g", {class: "ink"}, g);
  mathLabel(note, P.X(0.95), P.Y(4.85), "x \\to +0{:}\\ y \\to +\\infty", "x → +0: y → +∞", "start", 16);
  limArrow(svg, note, [P.X(0.9), P.Y(4.95)], [P.X(0.5), P.Y(5.1)], [P.X(0.3), P.Y(5.3)], "lim-inv-a1");
  mathLabel(note, P.X(-0.95), P.Y(-4.85) + 10, "x \\to -0{:}\\ y \\to -\\infty", "x → −0: y → −∞", "end", 16);
  limArrow(svg, note, [P.X(-0.9), P.Y(-4.95)], [P.X(-0.5), P.Y(-5.1)], [P.X(-0.3), P.Y(-5.3)], "lim-inv-a2");
  mathLabel(note, P.X(5.3), P.Y(1.7), "x \\to +\\infty{:}\\ y \\to 0", "x → +∞: y → 0", "end", 16);
  limArrow(svg, note, [P.X(4.6), P.Y(1.4)], [P.X(4.95), P.Y(0.9)], [P.X(4.95), P.Y(0.4)], "lim-inv-a3");
  mathLabel(note, P.X(-5.3), P.Y(-1.7) + 12, "x \\to -\\infty{:}\\ y \\to 0", "x → −∞: y → 0", "start", 16);
  limArrow(svg, note, [P.X(-4.6), P.Y(-1.4)], [P.X(-4.95), P.Y(-0.9)], [P.X(-4.95), P.Y(-0.4)], "lim-inv-a4");

  const out = limMovingPoint(svg, g, P, x, y, "lim-inv-pt");
  const px = P.X(-5.3), py = P.Y(4.7);
  limRow(g, px, py, [{tex: `x = ${limTex(x, 2)}`, plain: `x = ${fmt(x, 2)}`}]);
  limRow(g, px, py + 44, [{tex: `f(x) = \\dfrac{1}{x} = ${limTex(y, 2)}`, plain: `f(x) = 1/x = ${fmt(y, 2)}`}], "accent");
  if (out) limRow(g, px, py + 80, [out === "above" ? "точка выше края графика" : "точка ниже края графика"], "accent");

  plotHover(svg, g, P, hx => Math.abs(hx) < 0.005
    ? "x = 0<br>f(0) не определено"
    : `x = ${fmt(hx, 2)}<br>f(x) = ${fmt(1 / hx, 3)}`);
}

function limDrawJump(svg, g) {
  const P = plotPlane({x: [-0.25, 2.3], y: [-1.3, 3.4], box: [40, 20, 600, 390]});
  const x = limFn.x2, y = limJump(x);
  plotAxes(svg, g, P, {xTicks: [0.5, 1, 1.5, 2], yTicks: [-1, 1, 2, 3], key: "lim-jump-axes"});
  plotCurve(svg, g, P, t => t, {cls: "s1", key: "lim-jump-l", from: 0, to: 1, n: 50});
  plotCurve(svg, g, P, t => t * t - 1, {cls: "s2", key: "lim-jump-r", from: 1, to: 2, n: 200});

  // The jump: a dimension arrow between the two hollow ends.
  const dim = el("g", {class: "ink"}, g), jx = P.X(1);
  plotDim(svg, dim, [jx, P.Y(0) - 9], [jx, P.Y(1) + 9], {key: "lim-jump-dim"});
  text(dim, jx - 10, (P.Y(0) + P.Y(1)) / 2 + 5, "скачок", {"text-anchor": "end", class: "note"});
  plotPoint(svg, g, P, [1, 1], {cls: "s1", hollow: true, size: 11});
  plotPoint(svg, g, P, [1, 0], {cls: "s2", hollow: true, size: 11});
  limRow(g, P.X(0.95), P.Y(1) - 22, [{tex: "\\lim_{x \\to 1-0} f = 1", plain: "lim x→1−0 f = 1"}], "s1", {anchor: "end"});
  limRow(g, P.X(1.07), P.Y(0) + 42, [{tex: "\\lim_{x \\to 1+0} f = 0", plain: "lim x→1+0 f = 0"}], "s2");

  limMovingPoint(svg, g, P, x, y, "lim-jump-pt");
  // Below the x axis on the right: the drop lines of the point never reach there (f ≥ 0 on [0; 2]).
  const px = P.X(1.7), py = P.Y(0) + 46;
  limRow(g, px, py, [{tex: `x = ${limTex(x, 2)}`, plain: `x = ${fmt(x, 2)}`}]);
  limRow(g, px, py + 36, [{tex: `f(x) = ${limTex(y, 2)}`, plain: `f(x) = ${fmt(y, 2)}`}], "accent");

  plotHover(svg, g, P, hx => {
    if (hx < 0 || hx > 2) return `x = ${fmt(hx, 2)}<br>вне отрезка [0; 2]`;
    if (Math.abs(hx - 1) < 0.004) return "x = 1<br>f(1) не определено";
    return `x = ${fmt(hx, 2)}<br>f(x) = ${fmt(limJump(hx), 3)}`;
  });
}

function limSetupFunction() {
  tabs("lim-fn-tabs", {inv: "y = 1/x", jump: "скачок"}, limFn, "tab", limDrawFunction);
  limGapSlider("lim-x1", limFn, "x1", 0, v => fmt(v, 2), limDrawFunction);
  limGapSlider("lim-x2", limFn, "x2", 1, v => fmt(v, 2), limDrawFunction);
}

// ---- First remarkable limit: sin x and x merge near zero ----
const limSin = {z: 0, t: 0.8};
const LIM_SIN_HMAX = Math.PI / 2, LIM_SIN_HMIN = 0.05;
// The zoom slider runs on a log scale from h = π/2 down to h = 0.05.
const limSinH = z => LIM_SIN_HMAX * (LIM_SIN_HMIN / LIM_SIN_HMAX) ** z;
const limSinRatio = x => x === 0 ? 1 : Math.sin(x) / x;

function limSinTicks(h) {
  // Fractions of π while the window is wide enough to hold π/4, plain numbers after that.
  if (h >= Math.PI / 4 - 1e-9) {
    const names = {"-2": "−π/2", "-1": "−π/4", "1": "π/4", "2": "π/2"};
    const values = [-2, -1, 1, 2].map(k => k * Math.PI / 4).filter(v => Math.abs(v) <= h + 1e-9);
    return {values, label: v => names[Math.round(v / (Math.PI / 4))]};
  }
  return limNumTicks(h);
}
function limNumTicks(h) {
  const step = niceStep(h, 2), digits = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  const values = [];
  for (let k = -Math.floor(h / step + 1e-9); k <= h / step + 1e-9; k++) if (k) values.push(k * step);
  return {values, label: v => fmt(v, digits)};
}

function limDrawSin() {
  const svg = limById("lim-sin");
  const g = plotReset(svg, 720, 430);
  const h = limSinH(limSin.z), x = limSin.t * h, s = Math.sin(x);
  // The plot box is the window itself, and it is square: equal scales keep y = x at 45°.
  const P = plotPlane({x: [-h, h], y: [-h, h], box: [50, 20, 380, 380]});
  limById("lim-z-value").textContent = `h = ${fmt(h, 3)}`;
  limById("lim-t-value").textContent = `x = ${fmt(x, 3)}`;

  const xt = limSinTicks(h), yt = limNumTicks(h);
  plotAxes(svg, g, P, {xTicks: xt.values, key: "lim-sin-axes", tickText: xt.label});
  for (const v of yt.values) {
    el("line", {x1: P.X(0) - 4, x2: P.X(0) + 4, y1: P.Y(v), y2: P.Y(v), class: "axisline"}, g);
    text(g, P.X(0) - 8, P.Y(v) + 4, yt.label(v), {"text-anchor": "end", class: "tick"});
  }

  // y = x goes on top: where the graphs merge, its dashes still show over the sine.
  plotCurve(svg, g, P, Math.sin, {cls: "s1", key: "lim-sin-f", width: 2.4});
  plotLine(svg, el("g", {class: "s2"}, g), P, 1, 0, {cls: "s2", key: "lim-sin-x", width: 2, dash: [9, 7]});

  // The difference x − sin x as a green piece of the vertical through x.
  el("line", {x1: P.X(x), x2: P.X(x), y1: P.Y(0), y2: P.Y(s), class: "guide"}, g);
  const diff = el("g", {class: "s3"}, g), len = Math.abs(P.Y(s) - P.Y(x));
  if (len > 1.5) sketch(svg, diff, `M${P.X(x)},${P.Y(s)} V${P.Y(x)}`, {key: "lim-sin-diff", width: 4, tone: "s3", roughness: 0.2});
  if (len > 6) {
    // The label hugs the end of the piece on y = x, on the side of the line away from the sine, which stays empty.
    const up = x > 0;
    limRow(diff, P.X(x) + (up ? -8 : 8), P.Y(x) + (up ? -10 : 24), [{tex: "x - \\sin x", plain: "x − sin x"}], "", {anchor: up ? "end" : "start"});
    limTint(diff);
  }
  sketchDot(svg, g, [P.X(x), P.Y(x)], {key: "lim-sin-px", cls: "dot s2", size: 9});
  sketchDot(svg, g, [P.X(x), P.Y(s)], {key: "lim-sin-ps", cls: "dot s1", size: 9});

  // Legend and readout on the right.
  const px = 488;
  sketchLine(svg, g, [[px, 47], [px + 34, 47]], {key: "lim-sin-leg1", cls: "s1", width: 2.4});
  limRow(g, px + 44, 52, [{tex: "y = \\sin x", plain: "y = sin x"}], "s1");
  sketchLine(svg, g, [[px, 81], [px + 34, 81]], {key: "lim-sin-leg2", cls: "s2", width: 2, dash: [9, 7]});
  limRow(g, px + 44, 86, [{tex: "y = x", plain: "y = x"}], "s2");
  limRow(g, px, 136, ["окно", {tex: `|x| \\leq h = ${limTex(h, 4)}`, plain: `|x| ≤ h = ${fmt(h, 4)}`}], "ink-2");
  limRow(g, px, 184, [{tex: `x = ${limTex(x, 5)}`, plain: `x = ${fmt(x, 5)}`}]);
  limRow(g, px, 222, [{tex: `\\sin x = ${limTex(s, 5)}`, plain: `sin x = ${fmt(s, 5)}`}], "s1");
  limRow(g, px, 272, [{tex: `\\dfrac{\\sin x}{x} = ${limTex(limSinRatio(x), 5)}`, plain: `sin x / x = ${fmt(limSinRatio(x), 5)}`}]);
  limRow(g, px, 322, [{tex: `x - \\sin x = ${limTexSmall(x - s)}`, plain: `x − sin x = ${fmt(x - s, 5)}`}], "s3");

  plotHover(svg, g, P, hx => Math.abs(hx) < 1e-12 ? "x = 0" :
    `x = ${fmt(hx, 5)}<br>sin x = ${fmt(Math.sin(hx), 5)}<br>sin x / x = ${fmt(limSinRatio(hx), 5)}<br>x − sin x = ${limPlainSmall(hx - Math.sin(hx))}`);
}

function limSetupSin() {
  plotSlider("lim-z", limSin, "z", () => "", limDrawSin);
  limGapSlider("lim-t", limSin, "t", 0, () => "", limDrawSin);
}
