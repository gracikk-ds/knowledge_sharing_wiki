// Figures of the note on applications of the derivative. Relies on figures.js and plot.js; names start with st/ST_.

// ---- Full study of y = x^2 + 2/x: asymptote, root, minimum, inflection, convexity zones and a movable tangent ----
const ST_F = x => x * x + 2 / x;
const ST_D1 = x => 2 * x - 2 / (x * x);
const ST_D2 = x => 2 + 4 / x ** 3;
const ST_ROOT = -Math.cbrt(2);
const ST_W = 720, ST_H = 500;
const stState = {x: -0.8};

// Numbers in TeX with a decimal comma; values that round to zero lose their sign, so the panel never shows −0,00.
const stClean = v => Math.abs(v) < 0.005 ? 0 : v;
const stNum = v => fmt(stClean(v), Math.abs(v) >= 100 ? 0 : 2);
const stTex = v => stNum(v).replace(",", "{,}").replace("−", "-");

// A line y = k x + b cut exactly at the frame, so a steep tangent near the asymptote ends on the edge.
function stClippedLine(svg, g, P, k, b, opts) {
  let from = P.x0, to = P.x1;
  if (k !== 0) {
    const a = (P.y0 - b) / k, c = (P.y1 - b) / k;
    from = Math.max(from, Math.min(a, c)); to = Math.min(to, Math.max(a, c));
  }
  if (to > from) plotLine(svg, g, P, k, b, {...opts, from, to});
}

// The slider moves in steps of 0.01; near the inflection point it snaps to the exact −∛2, so y and y″ read 0 there.
const stPoint = () => Math.abs(stState.x - ST_ROOT) < 0.006 ? ST_ROOT : stState.x;

function stDrawStudy() {
  const svg = document.getElementById("st-study");
  const g = plotReset(svg, ST_W, ST_H);
  const P = plotPlane({x: [-3.5, 3.5], y: [-4.5, 9.5], box: [40, 14, 470, 430]});

  // Convexity zones behind everything: blue where y'' > 0 (convex down), orange where y'' < 0 (convex up).
  const zone = (a, b, cls) => el("rect", {x: P.X(a), y: P.by, width: P.X(b) - P.X(a), height: P.bh, class: `zone ${cls}`}, g);
  zone(P.x0, ST_ROOT, "s1"); zone(ST_ROOT, 0, "s2"); zone(0, P.x1, "s1");

  plotAxes(svg, g, P, {key: "st-axes", xTicks: plotRange(-3, 3, 1), yTicks: [-4, -2, 2, 4, 6, 8]});
  const asym = el("g", {class: "accent"}, g);
  plotVertical(svg, asym, P, 0, {key: "st-asym", tone: "accent", width: 2.2});
  richNote(asym, P.X(0) + 9, P.Y(-3.9), ["асимптота", {tex: "x = 0", plain: "x = 0"}], {cls: "note accent-text"});

  // The parabola y = x^2 the graph approaches far from the origin; its label sits just right of it at the top left.
  const para = el("g", {class: "s4"}, g);
  plotCurve(svg, para, P, x => x * x, {cls: "s4", key: "st-para", width: 1.4, dash: [5, 5], n: 70});
  richNote(el("g", {class: "ink-2"}, g), P.X(-2.82), P.Y(8.75), [{tex: "y \\approx x^2", plain: "y ≈ x²"}, "при больших", {tex: "|x|", plain: "|x|"}], {cls: "note ink-2-text"});

  plotCurve(svg, g, P, ST_F, {cls: "s1", key: "st-f", width: 2.6, from: P.x0, to: -0.02});
  plotCurve(svg, g, P, ST_F, {cls: "s1", key: "st-f2", width: 2.6, from: 0.02, to: P.x1});

  // Minimum: its horizontal tangent runs right past the parabola and doubles as the leader to the label.
  const mn = el("g", {class: "s3"}, g);
  sketch(svg, mn, `M${P.X(0.45)},${P.Y(3)} H${P.X(1.9)}`, {key: "st-min-tan", width: 1.6, tone: "s3", dash: [6, 5], roughness: 0.3});
  text(mn, P.X(1.97), P.Y(3) + 22, "минимум (1; 3)", {class: "note s3-text"});

  // Inflection point, which is also the root: the label goes below the axis on the left, where nothing else is drawn.
  const inf = el("g", {class: "s2"}, g);
  richNote(inf, P.X(ST_ROOT) - 8, P.Y(0) + 44, ["перегиб, корень", {tex: "-\\sqrt[3]{2}", plain: "−∛2"}], {anchor: "end", cls: "note s2-text"});

  stTangent(svg, g, P);
  plotPoint(svg, g, P, [1, 3], {cls: "s3", key: "st-min", size: 12});
  plotPoint(svg, g, P, [ST_ROOT, 0], {cls: "s2", key: "st-infl", size: 12});
  stPanel(g);
  stLegend(svg, g, P);
}

// The movable point and its tangent. A point outside the window gets an arrow on the frame edge instead of a dot.
function stTangent(svg, g, P) {
  const x = stPoint();
  if (x === 0) return;
  const y = ST_F(x), k = ST_D1(x);
  const tan = el("g", {class: "s2"}, g);
  stClippedLine(svg, tan, P, k, y - k * x, {cls: "s2", key: "st-tan", width: 2});
  if (y >= P.y0 && y <= P.y1) {
    plotPoint(svg, g, P, [x, y], {cls: "s1", key: "st-pt", size: 11});
    return;
  }
  const up = y > P.y1, ex = P.X(x), ey = up ? P.by : P.by + P.bh, dir = up ? 1 : -1;
  const out = el("g", {class: "s1"}, g);
  sketch(svg, out, `M${ex},${ey + dir * 34} V${ey + dir * 4}`, {key: "st-out", width: 2, tone: "s1", roughness: 0.3});
  sketch(svg, out, `M${ex - 6},${ey + dir * 13} L${ex},${ey + dir * 3} L${ex + 6},${ey + dir * 13}`, {key: "st-out-h", width: 2, tone: "s1", roughness: 0.2});
}

// Readout on the right: coordinates, both derivatives and what their signs say.
function stPanel(g) {
  const x = stPoint(), px = 538;
  const panel = el("g", {}, g);
  const line = (y, parts, cls = "ink", extra = "") => richNote(el("g", {class: cls}, panel), px, y, parts, {cls: `note ${cls}-text ${extra}`});
  const xTex = x === ST_ROOT ? "-\\sqrt[3]{2} \\approx -1{,}26" : stTex(x);
  line(40, [{tex: `x = ${xTex}`, plain: `x = ${fmt(x, 2)}`}]);
  if (x === 0) {
    line(78, [{tex: "y", plain: "y"}, "не определена"]);
    line(134, [{tex: "y'", plain: "y′"}, "не определена"], "s2");
    line(190, [{tex: "y''", plain: "y″"}, "не определена"]);
    line(234, ["вертикальная"], "accent");
    line(256, ["асимптота"], "accent");
    return;
  }
  const y = ST_F(x), d1 = stClean(ST_D1(x)), d2 = stClean(ST_D2(x));
  line(78, [{tex: `y = ${stTex(y)}`, plain: `y = ${stNum(y)}`}]);
  if (y > 9.5 || y < -4.5) line(100, [y > 0 ? "точка выше рамки" : "точка ниже рамки"], "s1");
  line(134, [{tex: `y' = ${stTex(d1)}`, plain: `y′ = ${stNum(d1)}`}], "s2");
  line(154, ["наклон касательной"], "s2", "st-small");
  line(190, [{tex: `y'' = ${stTex(d2)}`, plain: `y″ = ${stNum(d2)}`}]);
  const growth = d1 === 0 ? "минимум" : d1 > 0 ? "растёт" : "убывает";
  const shape = d2 === 0 ? "перегиб" : d2 > 0 ? "выпуклая вниз" : "выпуклая вверх";
  line(234, [growth], d1 === 0 ? "s3" : "ink");
  line(256, [shape], d2 === 0 ? "s2" : "ink");
}

// Legend of the background zones, one row under the plot.
function stLegend(svg, g, P) {
  const y = P.by + P.bh + 40;
  const item = (x, cls, parts) => {
    el("rect", {x, y: y - 13, width: 26, height: 16, rx: 3, class: `zone ${cls} st-swatch`}, g);
    return richNote(el("g", {}, g), x + 34, y, parts);
  };
  const first = item(P.bx, "s1", ["выпуклая вниз,", {tex: "y'' > 0", plain: "y″ > 0"}]);
  item(P.bx + first.getBBox().width + 80, "s2", ["выпуклая вверх,", {tex: "y'' < 0", plain: "y″ < 0"}]);
}

function stSetupStudy() {
  plotSlider("st-x", stState, "x", v => Math.abs(v - ST_ROOT) < 0.006 ? "−∛2" : fmt(v, 2), stDrawStudy);
}
