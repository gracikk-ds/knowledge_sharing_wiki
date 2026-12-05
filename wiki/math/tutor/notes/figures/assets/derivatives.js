// Figures of the derivatives note. Relies on figures.js and plot.js; every name here starts with der/DER_.

// ---- Secant to tangent: f(x) = x^3, the increment Δf splits into the differential df and a remainder ----
const DER_F = x => x ** 3, DER_DF = x => 3 * x * x;
const derSecant = {x0: 0.8, dx: 0.6};
const DER_W = 720, DER_H = 450;

function derDrawSecant() {
  const svg = document.getElementById("der-secant");
  const g = plotReset(svg, DER_W, DER_H);
  const P = plotPlane({x: [-0.45, 1.95], y: [-0.7, 4.3], box: [40, 22, 560, 380]});
  const {x0, dx} = derSecant, x1 = x0 + dx;
  const f0 = DER_F(x0), f1 = DER_F(x1), k = DER_DF(x0), df = k * dx;

  plotAxes(svg, g, P, {key: "der-axes"});
  el("line", {x1: P.X(x0), x2: P.X(x0), y1: P.Y(0), y2: P.Y(f0), class: "guide"}, g);
  el("line", {x1: P.X(x1), x2: P.X(x1), y1: P.Y(0), y2: P.Y(f0), class: "guide"}, g);
  mathLabel(g, P.X(x0), P.Y(0) + 22, "x_0", "x0", "middle", 15);
  mathLabel(g, P.X(x1), P.Y(0) + (P.X(x1) - P.X(x0) < 80 ? 44 : 22), "x_0 + \\Delta x", "x0+Δx", "middle", 15);

  plotCurve(svg, g, P, DER_F, {cls: "s1", key: "der-f", from: -0.45, to: 1.65});
  const tangent = el("g", {class: "s3"}, g), secant = el("g", {class: "s2"}, g);
  plotLine(svg, tangent, P, k, f0 - k * x0, {cls: "s3", key: "der-tan", width: 2});
  plotLine(svg, secant, P, (f1 - f0) / dx, f0 - (f1 - f0) / dx * x0, {cls: "s2", key: "der-sec", width: 2});

  // The step Δx is a dimension arrow under the dashed horizontal through f(x0). On the vertical at x0 + Δx the
  // increment splits into two colored pieces: df up to the tangent (green) and the remainder up to the graph (gray).
  // A black dimension arrow to the right shows the whole Δf.
  const fy0 = P.Y(f0), fyTan = P.Y(f0 + df), fy1 = P.Y(f1), ax0 = P.X(x0), bx = P.X(x1);
  el("line", {x1: ax0, x2: bx, y1: fy0, y2: fy0, class: "guide"}, g);
  const dimX = el("g", {class: "ink"}, g);
  // Near the x axis the arrow would sit on the tick labels, so it moves below them.
  const low = P.Y(0) - fy0 < 60, dimY = low ? P.Y(0) + 62 : fy0 + 14;
  if (low && bx - ax0 >= 22) for (const x of [ax0, bx]) el("line", {x1: x, x2: x, y1: P.Y(0), y2: dimY + 6, class: "guide"}, g);
  plotDim(svg, dimX, [ax0 + 2, dimY], [bx - 2, dimY], {key: "der-dim-x"});
  if (bx - ax0 > 34) mathLabel(dimX, (ax0 + bx) / 2, dimY + 20, "\\Delta x", "Δx", "middle", 16);

  const dPart = el("g", {class: "s3"}, g);
  sketch(svg, dPart, `M${bx},${fy0} V${fyTan}`, {key: "der-df", width: 4, tone: "s3", roughness: 0.2});
  if (fy0 - fyTan > 20) mathLabel(dPart, bx - 9, (fy0 + fyTan) / 2 + 5, "df", "df", "end", 16);
  const rest = el("g", {class: "ink-2"}, g);
  if (fyTan - fy1 > 2) sketch(svg, rest, `M${bx},${fyTan} V${fy1}`, {key: "der-rest", width: 4, tone: "ink-2", roughness: 0.2});
  if (fyTan - fy1 > 12) {
    // The label sits in the empty space left of the graph and points at the gray piece.
    const my = (fyTan + fy1) / 2, lx = Math.min(bx - 70, ax0 + 30);
    mathLabel(rest, lx, my - 26, "o(\\Delta x)", "o(Δx)", "end", 15);
    arrow(svg, rest, [lx + 2, my - 30], [bx - 30, my - 36], [bx - 6, my], "der-rest-arrow");
  }
  el("circle", {cx: bx, cy: fyTan, r: 4, class: "hollow s3"}, g);

  const dimF = el("g", {class: "ink"}, g);
  el("line", {x1: bx, x2: bx + 30, y1: fy1, y2: fy1, class: "guide"}, g);
  el("line", {x1: bx, x2: bx + 30, y1: fy0, y2: fy0, class: "guide"}, g);
  plotDim(svg, dimF, [bx + 24, fy0 - 2], [bx + 24, fy1 + 2], {key: "der-dim-f"});
  if (fy0 - fy1 > 22) mathLabel(dimF, bx + 32, (fy0 + fy1) / 2 + 5, "\\Delta f", "Δf", "start", 16);
  plotPoint(svg, g, P, [x0, f0], {cls: "s1", key: "der-p0"});
  plotPoint(svg, g, P, [x1, f1], {cls: "s1", key: "der-p1"});

  // Labels of the two lines and of the graph, placed where they stay clear of each other.
  const tagAt = (x, y, cls, str) => text(el("g", {class: cls}, g), x, y, str, {class: `note ${cls}-text`});
  tagAt(P.X(-0.4), P.Y(DER_F(-0.4)) - 12, "s1", "y = x³");
  tagAt(608, P.Y(4.1), "s2", "секущая");
  tagAt(608, P.Y(4.1) + 22, "s3", "касательная");

  // Slopes compared in the corner.
  const panel = el("g", {}, g), px = 610, py = P.Y(2.4);
  richNote(el("g", {class: "s2"}, panel), px, py, [{tex: "\\dfrac{\\Delta f}{\\Delta x} = " + texNum2((f1 - f0) / dx), plain: ""}]);
  richNote(el("g", {class: "s3"}, panel), px, py + 52, [{tex: "f'(x_0) = " + texNum2(k), plain: ""}]);
  richNote(el("g", {class: "ink-2"}, panel), px, py + 100, [{tex: "\\dfrac{o(\\Delta x)}{\\Delta x} = " + texNum2((f1 - f0 - df) / dx), plain: ""}]);
}
const texNum2 = v => fmt(v, 2).replace(",", "{,}").replace("−", "-");

function derSetupSecant() {
  plotSlider("der-x0", derSecant, "x0", v => fmt(v, 2), derDrawSecant);
  plotSlider("der-dx", derSecant, "dx", v => fmt(v, 2), derDrawSecant);
}
