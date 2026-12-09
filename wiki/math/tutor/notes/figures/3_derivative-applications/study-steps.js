// Figures for the steps of the function study: asymptotes, the frame of the graph after steps 1–3 and the sign
// method for y′ and y″. Relies on figures.js, plot.js and study.js; names start with st/ST_.

// ---- Shared helpers ----

// A note in a color group; cls is a series or tone class, parts as in richNote.
function stNote(g, x, y, parts, cls = "ink", opts = {}) {
  return richNote(el("g", {class: cls}, g), x, y, parts, {cls: `note ${cls}-text`, ...opts});
}

// A patch of background under a label, so a line passing behind it does not cut through the glyphs.
function stHalo(node, pad = 3) {
  const b = node.getBBox();
  node.insertBefore(el("rect", {x: b.x - pad, y: b.y - pad, width: b.width + 2 * pad, height: b.height + 2 * pad, rx: 4,
    style: "fill: var(--surface-1)"}), node.firstChild);
  return node;
}

// A vertical length between pixel heights y1 and y2 at x. A long one gets a dimension arrow with two heads; a short
// one gets two arrows that come from outside and point at its ends, so even a vanishing gap stays visible.
function stVDim(svg, g, x, y1, y2, {key, tone}) {
  const top = Math.min(y1, y2), bottom = Math.max(y1, y2);
  if (bottom - top >= 24) return plotDim(svg, g, [x, top], [x, bottom], {key, tone});
  if (bottom - top > 1.5) sketch(svg, g, `M${x},${top} V${bottom}`, {key: `${key}-in`, tone, width: 1.4, roughness: 0.2});
  const head = (tip, dir, k) => {
    sketch(svg, g, `M${x},${tip - dir * 18} V${tip}`, {key: k, tone, width: 1.4, roughness: 0.3});
    sketch(svg, g, `M${x - 4.5},${tip - dir * 7} L${x},${tip} L${x + 4.5},${tip - dir * 7}`, {key: `${k}-h`, tone, width: 1.4, roughness: 0.2});
  };
  head(top, 1, `${key}-a`);
  head(bottom, -1, `${key}-b`);
}

// Tick values on [lo, hi] at a round step, without zero (the axes cross there).
function stTicks(lo, hi, count = 6) {
  const step = niceStep(hi - lo, count), values = [];
  for (let i = Math.ceil(lo / step); i * step <= hi + 1e-9; i++) if (i) values.push(i * step);
  return values;
}

// A range input whose value never gets closer to zero than gap(): reaching the gap from one side stops at ±gap, and
// one more step in the same direction jumps to the other side.
function stGapSlider(id, state, key, gap, show, onChange) {
  const input = document.getElementById(id), out = document.getElementById(`${id}-value`), eps = 1e-9;
  let prev = Number(input.value);
  const sync = () => {
    let v = Number(input.value);
    const d = gap();
    if (Math.abs(v) < d - eps) {
      if (prev > 0) v = prev <= d + eps && v < prev ? -d : d;
      else v = prev >= -d - eps && v > prev ? d : -d;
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

// An arrow along a vertical asymptote that shows where the graph goes: up from the top edge or down to the bottom.
function stEdgeArrow(svg, g, x, yEdge, dir, key, tone) {
  sketch(svg, g, `M${x},${yEdge + dir * 38} V${yEdge + dir * 4}`, {key, width: 2, tone, roughness: 0.3});
  sketch(svg, g, `M${x - 6},${yEdge + dir * 14} L${x},${yEdge + dir * 3} L${x + 6},${yEdge + dir * 14}`, {key: `${key}-h`, width: 2, tone, roughness: 0.2});
}

// ---- Three kinds of asymptotes, with the gap between the graph and the asymptote ----
const ST_AS_W = 720, ST_AS_H = 400;
const stAs = {tab: "inv", x: 1};
const ST_HALF_PI = Math.PI / 2;

// Each tab: the function, the window, the slider range and its gap around zero, the asymptote on each side
// ({k, b} of y = k x + b, its TeX and the difference f(x) − (k x + b) in TeX), the asymptote labels (math point,
// pixel shift and anchor; the first spot that stays clear of the gap label wins) and the list of asymptotes for the panel.
const stP = tex => ({tex, plain: tex});
const ST_AS_TABS = {
  inv: {
    name: "y = \\frac{1}{x}", f: x => 1 / x, x: [-5, 5], y: [-4.4, 4.4], gap: 0.25, start: 1, vertical: true,
    yTicks: [-4, -2, 2, 4], xTicks: [-4, -2, 2, 4],
    side: () => ({k: 0, b: 0, tex: "y = 0", diff: "f(x) - 0"}),
    labels: [{tex: "y = 0", spots: [{at: [-4.85, 0], dy: -12, anchor: "start"}, {at: [4.85, 0], dy: 40, anchor: "end"}]}],
    kinds: [["вертикальная", stP("x = 0")], ["горизонтальная", stP("y = 0")]],
  },
  lin: {
    name: "y = x + \\frac{1}{x}", f: x => x + 1 / x, x: [-5, 5], y: [-6, 6], gap: 0.2, start: 1, vertical: true,
    yTicks: [-4, -2, 2, 4], xTicks: [-4, -2, 2, 4],
    side: () => ({k: 1, b: 0, tex: "y = x", diff: "f(x) - x"}),
    labels: [{tex: "y = x", spots: [{at: [-3.6, -3.6], dy: -14, anchor: "end"}, {at: [4.2, 4.2], dy: 24, anchor: "start"}]}],
    kinds: [["вертикальная", stP("x = 0")], ["наклонная", stP("y = x")]],
  },
  atan: {
    name: "y = \\operatorname{arctg} x", f: Math.atan, x: [-8, 8], y: [-2.3, 2.3], gap: 0, start: 2, vertical: false,
    yTicks: [-2, -1, 1, 2], xTicks: [-8, -6, -4, -2, 2, 4, 6, 8],
    side: x => x >= 0
      ? {k: 0, b: ST_HALF_PI, tex: "y = \\frac{\\pi}{2}", diff: "f(x) - \\frac{\\pi}{2}"}
      : {k: 0, b: -ST_HALF_PI, tex: "y = -\\frac{\\pi}{2}", diff: "f(x) + \\frac{\\pi}{2}"},
    labels: [{tex: "y = \\frac{\\pi}{2}", spots: [{at: [-7.8, ST_HALF_PI], dy: -22, anchor: "start"}]},
      {tex: "y = -\\frac{\\pi}{2}", spots: [{at: [7.8, -ST_HALF_PI], dy: 30, anchor: "end"}]}],
    kinds: [["горизонтальные:"], [stP("y = \\tfrac{\\pi}{2}"), "на", stP("+\\infty")], [stP("y = -\\tfrac{\\pi}{2}"), "на", stP("-\\infty")]],
  },
};

function stDrawAsymptotes() {
  const svg = document.getElementById("st-asymptotes");
  const g = plotReset(svg, ST_AS_W, ST_AS_H);
  const tab = ST_AS_TABS[stAs.tab], x = stAs.x;
  const P = plotPlane({x: tab.x, y: tab.y, box: [48, 18, 432, 320]});
  const side = tab.side(x), y = tab.f(x), ya = side.k * x + side.b, gap = y - ya;
  // On 1/x the gap label goes under the x axis, so the tick labels next to the gap arrow make room for it.
  const onAxis = stAs.tab === "inv";
  const xTicks = onAxis ? tab.xTicks.filter(v => Math.abs(P.X(v) - P.X(x)) > 26) : tab.xTicks;
  plotAxes(svg, g, P, {key: "st-as-axes", xTicks, yTicks: tab.yTicks});

  // Asymptotes: dashed accent lines with their equations; the vertical one is labeled at the top, left of the line,
  // where the graph does not go.
  const asym = el("g", {class: "accent"}, g);
  if (tab.vertical) {
    plotVertical(svg, asym, P, 0, {key: "st-as-v", tone: "accent", width: 2.2});
    stHalo(stNote(g, P.X(0) - 10, P.by + 14, [stP("x = 0")], "accent", {anchor: "end"}));
  }
  const lines = stAs.tab === "atan" ? [tab.side(1), tab.side(-1)] : [tab.side(1)];
  lines.forEach((l, i) => plotLine(svg, asym, P, l.k, l.b, {cls: "accent", key: `st-as-l${i}`, width: 2.2, dash: [8, 6]}));
  plotCurve(svg, g, P, tab.f, {cls: "s1", key: `st-as-f-${stAs.tab}-l`, width: 2.6, from: P.x0, to: tab.vertical ? -0.01 : P.x1});
  if (tab.vertical) plotCurve(svg, g, P, tab.f, {cls: "s1", key: `st-as-f-${stAs.tab}-r`, width: 2.6, from: 0.01, to: P.x1});

  // The gap: a vertical dimension arrow from the asymptote to the graph, drawn over the two dots and, when long
  // enough, stopping short of them. Its value goes beyond the asymptote, on the side where the graph is not, towards the near window
  // edge; at the edge it turns inwards, except on the slanted y = x, whose region below the line opens to the right.
  const px = P.X(x), py = P.Y(y), pa = P.Y(ya), dir = Math.sign(pa - py), long = Math.abs(pa - py) >= 36;
  el("circle", {cx: px, cy: pa, r: 4, class: "hollow accent"}, g);
  plotPoint(svg, g, P, [x, y], {cls: "s1", key: "st-as-pt", size: 11});
  const dim = el("g", {class: "s2"}, g);
  stVDim(svg, dim, px, long ? py + 7 * dir : py, long ? pa - 5 * dir : pa, {key: "st-as-gap", tone: "s2"});
  const room = x >= 0 ? px < P.bx + P.bw - 56 : px > P.bx + 56;
  const toRight = (x >= 0) === (room || stAs.tab === "lin");
  // A value that would sit on the x axis moves off it: above the axis, or below the tick labels.
  let ly = gap > 0 ? pa + (onAxis ? 40 : 22) : pa - 12;
  const axisY = P.Y(0);
  if (!onAxis && ly - 16 < axisY && ly + 6 > axisY) ly = gap > 0 ? axisY + 40 : axisY - 8;
  const gapBox = stHalo(stNote(dim, px + (toRight ? 9 : -9), ly, [fmt(Math.abs(gap), 2)], "s2", {anchor: toRight ? "start" : "end"}), 2).getBoundingClientRect();
  const clear = (a, b) => a.right < b.left || b.right < a.left || a.bottom < b.top || b.bottom < a.top;
  for (const l of tab.labels) {
    for (const [i, spot] of l.spots.entries()) {
      const [lx, ly] = P.P(spot.at);
      const node = stHalo(stNote(g, lx, ly + spot.dy, [stP(l.tex)], "accent", {anchor: spot.anchor}));
      if (i === l.spots.length - 1 || clear(node.getBoundingClientRect(), gapBox)) break;
      node.parentNode.remove();
    }
  }

  stAsPanel(g, tab, x, y, side, gap);
}

// The panel on the right: which asymptotes the function has, then the readout at the slider point.
function stAsPanel(g, tab, x, y, side, gap) {
  // It starts low: the corner above stays free for the gap value near the right edge of the plot.
  const px = 520;
  stNote(g, px, 118, ["асимптоты:"]);
  tab.kinds.forEach((parts, i) => stNote(g, px, 144 + i * 25, parts, "accent").classList.add("st-small"));
  const top = 232;
  stNote(g, px, top, [stP(`x = ${stTex(x)}`)]);
  stNote(g, px, top + 28, [stP(`f(x) = ${stTex(y)}`)], "s1");
  stNote(g, px, top + 60, ["асимптота", stP(side.tex)], "accent");
  stNote(g, px, top + 102, ["зазор", stP(`${side.diff} = ${stTex(gap)}`)], "s2");
  const end = tab.vertical ? "\\pm\\infty" : x >= 0 ? "+\\infty" : "-\\infty";
  stNote(g, px, top + 128, ["→ 0 при", stP(`x \\to ${end}`)], "s2").classList.add("st-small");
}

function stSetupAsymptotes() {
  const names = Object.fromEntries(Object.entries(ST_AS_TABS).map(([k, t]) => [k, `\\(${t.name}\\)`]));
  const slider = stGapSlider("st-as-x", stAs, "x", () => ST_AS_TABS[stAs.tab].gap, v => fmt(v, 2), stDrawAsymptotes);
  // A new tab sets the slider range to its window and starts from its own point.
  tabs("st-as-tabs", names, stAs, "tab", () => {
    const tab = ST_AS_TABS[stAs.tab];
    slider.min = tab.x[0]; slider.max = tab.x[1]; slider.value = tab.start;
    slider.dispatchEvent(new Event("input"));
  });
}

// ---- Frame of the graph of y = x^2 + 2/x after steps 1–3, and the graph itself on a growing window ----
const ST_FR_W = 720, ST_FR_H = 470, ST_FR_L0 = 3.5;
const stFr = {L: ST_FR_L0};

function stDrawFrame() {
  const svg = document.getElementById("st-frame");
  const g = plotReset(svg, ST_FR_W, ST_FR_H);
  const L = stFr.L, s = (L / ST_FR_L0) ** 2, wide = L > ST_FR_L0 + 1e-9;
  // y grows as L², so the parabola keeps its shape on screen and only the part 2/x shrinks.
  const P = plotPlane({x: [-L, L], y: [-6 * s, 10 * s], box: [40, 14, 470, 430]});
  // The y tick labels near the bottom would sit under the arrow of the asymptote, so the axis there stays bare.
  const yTicks = stTicks(-6 * s, 10 * s, 7).filter(v => P.Y(v) < P.by + P.bh - 54);
  plotAxes(svg, g, P, {key: "st-fr-axes", xTicks: stTicks(-L, L, 6), yTicks});

  // The parabola the graph approaches far from zero; its label sits inside the cup at the top left.
  const para = el("g", {class: "s4"}, g);
  plotCurve(svg, para, P, x => x * x, {cls: "s4", key: "st-fr-para", width: 1.6, dash: [5, 5], n: 120});
  stNote(g, P.X(-0.8 * L), P.Y(9.1 * s), [{tex: "y \\approx x^2", plain: "y ≈ x²"}, "при больших", {tex: "|x|", plain: "|x|"}], "ink-2");

  // The vertical asymptote with arrows along it: up on the right of zero, down on the left (step 3).
  const asym = el("g", {class: "accent"}, g);
  plotVertical(svg, asym, P, 0, {key: "st-fr-asym", tone: "accent", width: 2.2});
  stEdgeArrow(svg, asym, P.X(0) + 34, P.by, 1, "st-fr-up", "accent");
  stEdgeArrow(svg, asym, P.X(0) - 34, P.by + P.bh, -1, "st-fr-down", "accent");
  stHalo(stNote(g, P.X(0) + 46, P.by + 26, [stP("y \\to +\\infty")], "accent"));
  stHalo(stNote(g, P.X(0) - 46, P.by + P.bh - 16, [stP("y \\to -\\infty")], "accent", {anchor: "end"}));
  stHalo(stNote(g, P.X(0) + 10, P.by + P.bh - 16, ["асимптота", {tex: "x = 0", plain: "x = 0"}], "accent"));

  if (wide) {
    plotCurve(svg, g, P, ST_F, {cls: "s1", key: "st-fr-f1", width: 2.6, from: P.x0, to: -1e-4 * L, n: 600});
    plotCurve(svg, g, P, ST_F, {cls: "s1", key: "st-fr-f2", width: 2.6, from: 1e-4 * L, to: P.x1, n: 600});
    // The gap 2/x between the graph and the parabola at x = 0,8 L: dashed guides carry both heights to the right,
    // off the steep curve, and a dimension arrow between them; the label sits inside the cup.
    const xg = 0.8 * L, yp = P.Y(xg * xg), yf = P.Y(ST_F(xg)), gx = P.X(xg), ax = gx + 22;
    const dim = el("g", {class: "s3"}, g);
    for (const yy of [yp, yf]) el("line", {x1: gx, x2: ax + 8, y1: yy, y2: yy, class: "guide"}, dim);
    stVDim(svg, dim, ax, yf, yp, {key: "st-fr-gap", tone: "s3"});
    stNote(dim, gx - 12, (yf + yp) / 2 + 6, ["зазор", {tex: `\\frac{2}{x} = ${stTex(2 / xg)}`, plain: `2/x = ${stNum(2 / xg)}`}], "s3", {anchor: "end"});
  }

  // Root and the excluded zero on the x axis (steps 1 and 2).
  const root = el("g", {class: "s2"}, g);
  stNote(root, P.X(ST_ROOT) - 10, P.Y(0) + 44, ["корень", {tex: "-\\sqrt[3]{2}", plain: "−∛2"}], "s2", {anchor: "end"});
  plotPoint(svg, g, P, [ST_ROOT, 0], {cls: "s2", key: "st-fr-root", size: 12});
  el("circle", {cx: P.X(0), cy: P.Y(0), r: 6, class: "hollow ink"}, g);
  stFrPanel(svg, g, L, wide);
}

// The panel on the right: the window and a legend of the marks that are not labeled on the plot.
function stFrPanel(svg, g, L, wide) {
  const px = 538;
  const n = fmt(L, 1).replace(/,0$/, "").replace(",", "{,}");
  stNote(g, px, 34, ["окно", stP(`x \\in [-${n};\\ ${n}]`)]);
  const y = 84;
  el("circle", {cx: px + 6, cy: y - 5, r: 6, class: "hollow ink"}, g);
  stNote(g, px + 20, y, ["точка 0 вне"]);
  stNote(g, px + 20, y + 20, ["области определения"]);
  if (!wide) {
    stNote(g, px, y + 70, ["Увеличьте масштаб L —"], "ink-2").classList.add("st-small");
    stNote(g, px, y + 90, ["появится сам график"], "ink-2").classList.add("st-small");
    return;
  }
  const leg = el("g", {class: "s1"}, g);
  sketchLine(svg, leg, [[px, y + 45], [px + 26, y + 45]], {key: "st-fr-leg", cls: "s1", width: 2.6});
  stNote(g, px + 34, y + 50, [{tex: "y = x^2 + \\frac{2}{x}", plain: "y = x² + 2/x"}], "s1");
  stNote(g, px, y + 100, ["зазор до параболы при"], "s3").classList.add("st-small");
  stNote(g, px, y + 124, [{tex: `x = 0{,}8L = ${stTex(0.8 * L)}`, plain: `x = 0,8L`}], "s3");
}

function stSetupFrame() {
  plotSlider("st-fr-L", stFr, "L", v => fmt(v, 1), stDrawFrame);
}

// ---- The sign method for y′ and y″: two bands over one x axis ----
const ST_SG_W = 720, ST_SG_H = 560;
const stSg = {x: 0.5};
const ST_CBRT_TEX = "-\\sqrt[3]{2}";

// Each band: the derivative, its window, the points that cut the axis (hollow where y is undefined), the intervals
// with the sign, the mark of what the sign means and the interval in TeX, and the readout words for a sign.
const ST_SG_BANDS = [
  {
    f: ST_D1, tex: "y'", plain: "y′", y: [-10, 8], yTicks: [-5, 5], top: 22,
    cuts: [{x: 0, hollow: true, tex: "0"}, {x: 1, tex: "1", note: "min"}],
    cells: [
      {from: -Infinity, to: 0, sign: "−", mark: "↘", tex: "(-\\infty;\\ 0)"},
      {from: 0, to: 1, sign: "−", mark: "↘", tex: "(0;\\ 1)"},
      {from: 1, to: Infinity, sign: "+", mark: "↗", tex: "(1;\\ +\\infty)"},
    ],
    words: {"+": "растёт", "−": "убывает", 0: "минимум"},
  },
  {
    f: ST_D2, tex: "y''", plain: "y″", y: [-8, 8], yTicks: [-5, 5], top: 276,
    cuts: [{x: ST_ROOT, tex: ST_CBRT_TEX, note: "перегиб"}, {x: 0, hollow: true, tex: "0"}],
    cells: [
      {from: -Infinity, to: ST_ROOT, sign: "+", mark: "∪", tex: `(-\\infty;\\ ${ST_CBRT_TEX})`},
      {from: ST_ROOT, to: 0, sign: "−", mark: "∩", tex: `(${ST_CBRT_TEX};\\ 0)`},
      {from: 0, to: Infinity, sign: "+", mark: "∪", tex: "(0;\\ +\\infty)"},
    ],
    words: {"+": "выпуклая вниз", "−": "выпуклая вверх", 0: "перегиб"},
  },
];
const ST_SG_GRAPH_H = 128, ST_SG_LINE = 184, ST_SG_STRIP = 38;  // band graph height; number line offset from the band top
const stSgCls = sign => sign === "+" ? "s3" : "s2";

// The slider moves in steps of 0.01; near −∛2 it snaps to the exact value, so y″ reads 0 there.
const stSgPoint = () => Math.abs(stSg.x - ST_ROOT) < 0.006 ? ST_ROOT : stSg.x;

function stDrawSigns() {
  const svg = document.getElementById("st-signs");
  const g = plotReset(svg, ST_SG_W, ST_SG_H);
  const x = stSgPoint();
  // Labels and the probe dots go to a group above everything, so the vertical lines pass under them.
  const over = el("g", {}, svg);
  const X = plotPlane({x: [-3.5, 3.5], y: [0, 1], box: [70, 0, 420, 1]}).X;
  ST_SG_BANDS.forEach((band, i) => stSgBand(svg, g, over, band, i, x));

  // The asymptote x = 0 through both bands, labeled once at the top.
  const top = ST_SG_BANDS[0].top - 8, bottom = ST_SG_BANDS[1].top + ST_SG_LINE + 14;
  sketch(svg, el("g", {class: "accent"}, g), `M${X(0)},${top} V${bottom}`, {key: "st-sg-asym", tone: "accent", width: 1.8, dash: [7, 6], roughness: 0.4});
  stHalo(stNote(over, X(0) - 8, top + 8, ["асимптота", {tex: "x = 0", plain: "x = 0"}], "accent", {anchor: "end"})).classList.add("st-small");

  // The probe: a vertical line through both bands with its label under the lower number line.
  if (x !== 0) {
    sketch(svg, el("g", {class: "ink"}, g), `M${X(x)},${top} V${bottom + 54}`, {key: "st-sg-probe", tone: "ink", width: 1.4, roughness: 0.3});
    const lx = Math.min(Math.max(X(x), 150), 440);
    stHalo(stNote(over, lx, bottom + 72, ["пробная точка", {tex: `x = ${x === ST_ROOT ? ST_CBRT_TEX : stTex(x)}`, plain: `x = ${stNum(x)}`}], "ink", {anchor: "middle"}));
  }
}

// One band: a small graph of the derivative with the area to the axis tinted by sign, a number line with the cut
// points, signs and marks over the intervals, and the readout at the probe on the right.
function stSgBand(svg, g, over, band, i, x) {
  const P = plotPlane({x: [-3.5, 3.5], y: band.y, box: [70, band.top, 420, ST_SG_GRAPH_H]});
  const lineY = band.top + ST_SG_LINE;
  const active = band.cells.findIndex(c => x > c.from && x < c.to);

  // Graph: sign-colored area between the curve and the axis, then the axes and the curve.
  band.cells.forEach((c, k) => {
    const a = Math.max(c.from, P.x0) + 1e-3, b = Math.min(c.to, P.x1) - 1e-3, n = 200, pts = [];
    for (let j = 0; j <= n; j++) {
      const t = a + (b - a) * j / n;
      pts.push(P.P([t, Math.min(Math.max(band.f(t), P.y0), P.y1)]));
    }
    const d = `M${P.X(a)},${P.Y(0)} L${pts.map(p => p.join(",")).join(" L")} L${P.X(b)},${P.Y(0)} Z`;
    el("path", {d, class: `zone ${stSgCls(c.sign)}`, style: k === active ? "opacity:.7" : ""}, g);
  });
  plotAxes(svg, g, P, {key: `st-sg-axes-${i}`, xTicks: [-3, -2, -1, 1, 2, 3], yTicks: band.yTicks, yLabel: band.tex});
  plotCurve(svg, g, P, band.f, {cls: "s1", key: `st-sg-f${i}a`, width: 2.4, from: P.x0, to: -1e-3});
  plotCurve(svg, g, P, band.f, {cls: "s1", key: `st-sg-f${i}b`, width: 2.4, from: 1e-3, to: P.x1});

  // Number line: colored interval segments (the active one wider), sign and mark over each, the cut points below.
  const strip = el("g", {}, g);
  band.cells.forEach((c, k) => {
    const a = Math.max(c.from, P.x0), b = Math.min(c.to, P.x1), cls = stSgCls(c.sign);
    el("rect", {x: P.X(a), y: lineY - ST_SG_STRIP, width: P.X(b) - P.X(a), height: ST_SG_STRIP, class: `zone ${cls}`,
      style: k === active ? "opacity:.7" : "opacity:.25"}, strip);
    sketch(svg, el("g", {class: cls}, strip), `M${P.X(a) + (k ? 7 : 0)},${lineY} H${P.X(b) - (k < 2 ? 7 : 0)}`,
      {key: `st-sg-seg${i}${k}`, tone: cls, width: 4, roughness: 0.3});
    const cx = P.X((a + b) / 2), cell = el("g", {class: cls}, strip);
    text(cell, cx - 6, lineY - 11, c.sign, {class: `note ${cls}-text`, "text-anchor": "end", style: "font-size:24px"});
    text(cell, cx + 6, lineY - 10, c.mark, {class: `note ${cls}-text`, style: "font-size:22px"});
  });
  const right = P.bx + P.bw + 10;
  sketch(svg, strip, `M${right - 9},${lineY - 5} L${right},${lineY} L${right - 9},${lineY + 5}`, {key: `st-sg-lh${i}`, width: 1.3, tone: "ink-2", roughness: 0.3});
  sketch(svg, strip, `M${P.X(P.x1)},${lineY} H${right}`, {key: `st-sg-lt${i}`, width: 1.3, tone: "ink-2", roughness: 0.3});
  mathLabel(strip, right + 4, lineY + 5, "x", "x", "start", 16);
  mathLabel(strip, P.bx - 14, lineY - 14, band.tex, band.plain, "end", 20);
  for (const c of band.cuts) {
    const cx = P.X(c.x);
    if (c.hollow) el("circle", {cx, cy: lineY, r: 6, class: "hollow ink"}, strip);
    else sketchDot(svg, strip, [cx, lineY], {key: `st-sg-cut${i}${c.x}`, cls: "dot ink", size: 12});
    stHalo(richNote(over, cx, lineY + 26, [stP(c.tex)], {anchor: "middle"}), 2);
    if (c.note) stHalo(stNote(over, cx, lineY + 48, [c.note], "ink", {anchor: "middle"}), 2);
  }

  // The probe point on the curve; outside the band it becomes an arrow on the edge.
  if (x !== 0) {
    const y = band.f(x), cls = Math.abs(y) < 0.005 ? "ink" : stSgCls(y > 0 ? "+" : "−");
    if (y >= P.y0 && y <= P.y1) plotPoint(svg, over, P, [x, y], {cls, key: `st-sg-pt${i}`, size: 11});
    else {
      const ex = P.X(x), up = y > P.y1, ey = up ? P.by : P.by + P.bh;
      stEdgeArrow(svg, el("g", {class: cls}, g), ex, ey, up ? 1 : -1, `st-sg-out${i}`, cls);
    }
  }
  stSgPanel(g, band, x, active);
}

// Readout on the right of a band: the value at the probe with its sign, and the interval it belongs to.
function stSgPanel(g, band, x, active) {
  const px = 540, top = band.top + 34;
  if (x === 0) {
    stNote(g, px, top, [{tex: band.tex, plain: band.plain}, "не определена"]);
    stNote(g, px, top + 28, ["0 вне области определения"], "ink-2").classList.add("st-small");
    return;
  }
  const v = stClean(band.f(x));
  const sign = v === 0 ? 0 : v > 0 ? "+" : "−", cls = sign === 0 ? "ink" : stSgCls(sign);
  const rel = sign === 0 ? "" : sign === "+" ? " > 0" : " < 0";
  stNote(g, px, top, [{tex: `${band.tex} = ${v === 0 ? "0" : stTex(v)}${rel}`, plain: `${band.plain} = ${stNum(v)}`}], cls);
  stNote(g, px, top + 30, [band.words[sign]], cls);
  if (active >= 0 && sign !== 0) {
    const c = band.cells[active];
    stNote(g, px, top + 66, ["знак", `«${c.sign}»`, "на всём"], "ink-2").classList.add("st-small");
    stNote(g, px, top + 90, [{tex: c.tex, plain: c.tex}], "ink-2");
  }
}

function stSetupSigns() {
  plotSlider("st-sg-x", stSg, "x", v => Math.abs(v - ST_ROOT) < 0.006 ? "−∛2" : fmt(v, 2), stDrawSigns);
}
