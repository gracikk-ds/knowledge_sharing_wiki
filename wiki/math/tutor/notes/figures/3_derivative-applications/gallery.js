// Gallery of the note on applications of the derivative: five functions with something special at x = 0.
// Relies on figures.js and plot.js; names start with gal/GAL_.

const GAL_W = 720, GAL_H = 450;
const galState = {tab: "sq", x: 1};
const galCbrt2 = x => Math.cbrt(x) ** 2;

// Each tab: the slider position it opens with (chosen so the tangent clears the labels), the function, its derivatives (null where undefined), the y window and the sign rows under the plot.
// A row cell is [sign, mark]; cut is what the derivative equals at 0 ("0" or "нет" when it does not exist).
const GAL_TABS = {
  sq: {
    name: "y = x^2", start: 1, f: x => x * x, d1: x => 2 * x, y: [-1.3, 4.4],
    rows: [{tex: "y'", cells: [["−", "↘"], ["+", "↗"]], cut: "0", verdict: ["минимум", "s3"]}],
  },
  cube: {
    name: "y = x^3", start: 1, f: x => x ** 3, d1: x => 3 * x * x, y: [-8.6, 8.6],
    rows: [{tex: "y'", cells: [["+", "↗"], ["+", "↗"]], cut: "0", verdict: ["экстремума нет", "ink"]}],
  },
  abs: {
    name: "y = |x|", start: 1, f: Math.abs, d1: x => x === 0 ? null : Math.sign(x), noSlope: "единой касательной нет", y: [-1.45, 2.4],
    rows: [{tex: "y'", cells: [["−", "↘"], ["+", "↗"]], cut: "нет", verdict: ["минимум", "s3"]}],
  },
  cusp: {
    name: "y = x^{2/3}", start: 1, f: galCbrt2, d1: x => x === 0 ? null : 2 / (3 * Math.cbrt(x)), noSlope: "касательная вертикальна", y: [-0.6, 1.9],
    rows: [{tex: "y'", cells: [["−", "↘"], ["+", "↗"]], cut: "нет", verdict: ["минимум", "s3"]}],
  },
  quart: {
    name: "y = x^4", start: 0.6, f: x => x ** 4, d1: x => 4 * x ** 3, d2: x => 12 * x * x, y: [-0.9, 5],
    rows: [
      {tex: "y'", cells: [["−", "↘"], ["+", "↗"]], cut: "0", verdict: ["минимум", "s3"]},
      {tex: "y''", cells: [["+", "∪"], ["+", "∪"]], cut: "0", verdict: ["перегиба нет", "ink"]},
    ],
  },
};

const galClean = v => Math.abs(v) < 0.005 ? 0 : v;
const galNum = v => fmt(galClean(v), Math.abs(v) >= 100 ? 0 : 2);
const galTex = v => galNum(v).replace(",", "{,}").replace("−", "-");

// A line y = k x + b cut exactly at the frame, so a steep tangent ends on the edge instead of past it.
function galClippedLine(svg, g, P, k, b, opts) {
  let from = P.x0, to = P.x1;
  if (k !== 0) {
    const a = (P.y0 - b) / k, c = (P.y1 - b) / k;
    from = Math.max(from, Math.min(a, c)); to = Math.min(to, Math.max(a, c));
  }
  if (to > from) plotLine(svg, g, P, k, b, {...opts, from, to});
}

// A note in a color group; cls is a series or tone class, parts as in richNote.
function galNote(g, x, y, parts, cls = "ink", opts = {}) {
  return richNote(el("g", {class: cls}, g), x, y, parts, {cls: `note ${cls}-text`, ...opts});
}

function galDraw() {
  const svg = document.getElementById("gal-plot");
  const g = plotReset(svg, GAL_W, GAL_H);
  const tab = GAL_TABS[galState.tab];
  const P = plotPlane({x: [-2, 2], y: tab.y, box: [56, 16, 424, 280]});
  const yTicks = {sq: [1, 2, 3, 4], cube: [-8, 8], abs: [-1, 1, 2], cusp: [1], quart: [2, 4]}[galState.tab];
  plotAxes(svg, g, P, {key: "gal-axes", xTicks: [-2, -1, 1, 2], yTicks});
  plotCurve(svg, g, P, tab.f, {cls: "s1", key: `gal-f-${galState.tab}`, width: 2.6});
  GAL_MARKS[galState.tab](svg, g, P);
  galTangent(svg, g, P, tab);
  plotPoint(svg, g, P, [0, 0], {cls: "accent", key: "gal-zero", size: 11});
  galMovingPoint(svg, g, P, tab);
  galRows(svg, g, P, tab);
  galPanel(g, P, tab);
}

// Marks at x = 0, one set per tab; static, they do not follow the slider.
const GAL_MARKS = {
  sq(svg, g, P) {
    galZeroTangent(svg, g, P);
    galNote(g, P.X(0) - 14, P.Y(0) + 46, [{tex: "y'(0) = 0", plain: "y′(0) = 0"}, ", минимум"], "ink", {anchor: "end", gap: 1});
  },
  cube(svg, g, P) {
    galZeroTangent(svg, g, P);
    galNote(g, P.X(-0.12), P.Y(3.4), [{tex: "y'(0) = 0", plain: "y′(0) = 0"}, ", экстремума нет"], "ink", {anchor: "end", gap: 1});
    galNote(g, P.X(-0.12), P.Y(3.4) + 22, ["касательная пересекает график"], "s2", {anchor: "end"}).classList.add("gal-small");
  },
  abs(svg, g, P) {
    // The two one-sided tangents are the arms themselves; their dashed continuations past 0 show that they differ.
    const t = el("g", {class: "s2"}, g);
    sketchLine(svg, t, [P.P([-1.25, 1.25]), P.P([1.25, -1.25])], {key: "gal-abs-l", cls: "s2", width: 2, dash: [6, 5]});
    sketchLine(svg, t, [P.P([-1.25, -1.25]), P.P([1.25, 1.25])], {key: "gal-abs-r", cls: "s2", width: 2, dash: [6, 5]});
    galNote(g, P.X(0.78), P.Y(-0.62), ["наклон", {tex: "-1", plain: "−1"}], "s2");
    galNote(g, P.X(-0.78), P.Y(-0.62), ["наклон", {tex: "+1", plain: "+1"}], "s2", {anchor: "end"});
    galNote(g, P.X(0) + 14, P.Y(2.08), [{tex: "y'(0)", plain: "y′(0)"}, "не существует,"]);
    galNote(g, P.X(0) + 14, P.Y(2.08) + 24, ["минимум"]);
  },
  cusp(svg, g, P) {
    const t = el("g", {class: "s2"}, g);
    sketch(svg, t, `M${P.X(0)},${P.Y(-0.5)} V${P.Y(1.8)}`, {key: "gal-cusp-v", width: 2.2, tone: "s2", dash: [6, 5], roughness: 0.3});
    galNote(g, P.X(0) + 12, P.Y(1.74), [{tex: "y' \\to \\mp\\infty", plain: "y′ → ∓∞"}, ", минимум"], "ink", {gap: 1});
    galNote(g, P.X(0) - 12, P.Y(1.74), ["вертикальная касательная"], "s2", {anchor: "end"});
  },
  quart(svg, g, P) {
    // Three short lines fit between the y axis and the right arm of the narrow bowl.
    const lx = P.X(0) + 12, ly = P.Y(4.55), note = el("g", {class: "ink"}, g);
    mathLabel(note, lx, ly, "y''(0) = 0,", "y″(0) = 0,", "start", 15);
    text(note, lx, ly + 24, "перегиба нет:", {class: "note"});
    mathLabel(note, lx, ly + 50, "y'' = 12x^2 \\geq 0", "y″ = 12x² ≥ 0", "start", 15);
    galNote(g, P.X(-1.3), P.Y(2.2), ["выпуклая вниз"], "s1", {anchor: "end"});
    galNote(g, P.X(1.3), P.Y(2.2), ["выпуклая вниз"], "s1");
  },
};

// The horizontal tangent at 0 lies on the x axis, so it is drawn as a thick dashed orange piece over the axis.
function galZeroTangent(svg, g, P) {
  sketch(svg, el("g", {class: "s2"}, g), `M${P.X(-0.9)},${P.Y(0)} H${P.X(0.9)}`, {key: "gal-zero-tan", width: 2.6, tone: "s2", dash: [6, 5], roughness: 0.3});
}

// The tangent at the slider point; where the derivative does not exist there is no tangent to draw.
function galTangent(svg, g, P, tab) {
  const x = galState.x, k = tab.d1(x);
  if (k === null) return;
  galClippedLine(svg, el("g", {class: "s2"}, g), P, k, tab.f(x) - k * x, {cls: "s2", key: "gal-tan", width: 2});
}

// The slider point; outside the window it becomes an arrow on the frame edge.
function galMovingPoint(svg, g, P, tab) {
  const x = galState.x, y = tab.f(x);
  if (y <= P.y1) { plotPoint(svg, g, P, [x, y], {cls: "s2", key: "gal-pt", size: 11}); return; }
  const ex = P.X(x), ey = P.by;
  const out = el("g", {class: "s2"}, g);
  sketch(svg, out, `M${ex},${ey + 34} V${ey + 4}`, {key: "gal-out", width: 2, tone: "s2", roughness: 0.3});
  sketch(svg, out, `M${ex - 6},${ey + 13} L${ex},${ey + 3} L${ex + 6},${ey + 13}`, {key: "gal-out-h", width: 2, tone: "s2", roughness: 0.2});
}

// Sign rows under the plot: the sign and the arrow or cup on each side of 0, the value at 0 on the cut,
// and the conclusion to the right.
function galRows(svg, g, P, tab) {
  const top = P.by + P.bh + 30, rowH = 46;
  tab.rows.forEach((row, r) => {
    const y = top + r * rowH, mid = y + rowH / 2;
    sketch(svg, g, `M${P.bx},${y + rowH - 6} H${P.bx + P.bw}`, {key: `gal-row-${r}`, width: 1, tone: "ink-2", roughness: 0.4});
    mathLabel(g, P.bx - 12, mid + 6, row.tex, row.tex === "y'" ? "y′" : "y″", "end", 17);
    row.cells.forEach(([sign, mark], i) => {
      const cls = sign === "+" ? "s3" : "s2", cx = P.X(i ? 1 : -1);
      const cell = el("g", {class: cls}, g);
      text(cell, cx - 8, mid + 7, sign, {class: `note ${cls}-text`, "text-anchor": "end", style: "font-size:21px"});
      text(cell, cx + 6, mid + 8, mark, {class: `note ${cls}-text`, style: "font-size:22px"});
    });
    sketch(svg, g, `M${P.X(0)},${y + 2} V${y + rowH - 6}`, {key: `gal-cut-${r}`, width: 1, tone: "ink-2", dash: [3, 4], roughness: 0.3});
    const cut = el("g", {class: "accent"}, g);
    const w = row.cut === "0" ? 22 : 46;
    el("rect", {x: P.X(0) - w / 2, y: mid - 11, width: w, height: 22, rx: 5, class: "gal-cut-box"}, cut);
    text(cut, P.X(0), mid + 5, row.cut, {class: "note accent-text", "text-anchor": "middle", style: "font-size:14px"});
    const [word, cls] = row.verdict;
    galNote(g, P.bx + P.bw + 34, mid + 6, ["→ " + word], cls);
  });
}

// Readout on the right: x, y and the slope; y'' too on the x^4 tab.
function galPanel(g, P, tab) {
  const x = galState.x, y = tab.f(x), d1 = tab.d1(x), px = 548;
  galNote(g, px, 40, [{tex: `x = ${galTex(x)}`, plain: `x = ${galNum(x)}`}]);
  galNote(g, px, 74, [{tex: `y = ${galTex(y)}`, plain: `y = ${galNum(y)}`}]);
  if (y > P.y1) galNote(g, px, 96, ["точка выше рамки"], "s2").classList.add("gal-small");
  if (d1 === null) galNote(g, px, 130, [{tex: "y'", plain: "y′"}, "не определена"], "s2");
  else galNote(g, px, 130, [{tex: `y' = ${galTex(d1)}`, plain: `y′ = ${galNum(d1)}`}], "s2");
  galNote(g, px, 150, [d1 === null ? tab.noSlope : "наклон касательной"], "s2").classList.add("gal-small");
  if (tab.d2) galNote(g, px, 186, [{tex: `y'' = ${galTex(tab.d2(x))}`, plain: `y″ = ${galNum(tab.d2(x))}`}]);
}

function galSetup() {
  const names = Object.fromEntries(Object.entries(GAL_TABS).map(([k, t]) => [k, `\\(${t.name}\\)`]));
  const slider = plotSlider("gal-x", galState, "x", v => fmt(v, 2), galDraw);
  // A new tab starts from its own point; the input event syncs the state and the readout, then redraws.
  tabs("gal-tabs", names, galState, "tab", () => {
    slider.value = GAL_TABS[galState.tab].start;
    slider.dispatchEvent(new Event("input"));
  });
}
