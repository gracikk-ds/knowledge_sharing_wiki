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

// ---- Shared helpers of the figures below ----
const derById = id => document.getElementById(id);
const derDeg = rad => rad * 180 / Math.PI;

// A row of text and TeX pieces in the color of a series (tone), or in ink when tone is empty.
function derRow(parent, x, y, parts, tone = "", opts = {}) {
  return richNote(el("g", tone ? {class: tone} : {}, parent), x, y, parts, {cls: tone ? `note ${tone}-text` : "note", ...opts});
}

// A patch of background under a label, so a line passing behind it does not cut through the glyphs.
// A group gets the patch as its first child; a TeX label (a nested svg) gets it right before itself.
function derHalo(node, pad = 3) {
  const nested = node.tagName === "svg";
  const b = nested ? ["x", "y", "width", "height"].reduce((o, k) => ({...o, [k]: Number(node.getAttribute(k))}), {}) : node.getBBox();
  const rect = el("rect", {x: b.x - pad, y: b.y - pad, width: b.width + 2 * pad, height: b.height + 2 * pad, rx: 4,
    style: "fill: var(--surface-1)"});
  if (nested) node.parentNode.insertBefore(rect, node); else node.insertBefore(rect, node.firstChild);
  return node;
}

// A short sample of a line before a legend entry.
function derLegend(svg, g, x, y, tone, parts, {dash, key}) {
  sketchLine(svg, g, [[x, y - 5], [x + 30, y - 5]], {key, cls: tone, width: 2.2, dash});
  derRow(g, x + 40, y, parts, tone);
}

// A range input whose value v never gets closer to zero than gap: reaching the gap from one side stops at ±gap,
// and one more step in the same direction jumps to the other side. map turns the raw value into the state value.
function derGapSlider(id, state, key, gap, show, onChange, map = v => v) {
  const input = derById(id), out = derById(`${id}-value`), eps = 1e-9;
  let prev = Number(input.value);
  const sync = () => {
    let v = Number(input.value);
    if (Math.abs(v) < gap - eps) {
      if (prev > 0) v = prev <= gap + eps && v < prev ? -gap : gap;
      else v = prev >= -gap - eps && v > prev ? gap : -gap;
      input.value = v;
      v = Number(input.value);
    }
    prev = v;
    state[key] = map(v);
    if (out) out.textContent = show(state[key]);
  };
  input.addEventListener("input", () => { sync(); onChange(); });
  sync();
  return input;
}

// An angle at the pixel point c from the screen direction a0 to a1 (radians, counterclockwise as on the plane):
// an arc and its TeX label. A wide angle gets the label outside the arc on its bisector; a narrow one gets it
// just right of the arc, still inside the wedge. When another line from c (at angle avoid) cuts the wedge, the
// label takes the middle of the wider of the two parts instead of the bisector; at fixes the label's direction
// outright. Angles under 3° get no arc.
function derAngle(svg, g, [cx, cy], r, a0, a1, tex, plain, {key, tone, size = 17, avoid, at}) {
  const span = a1 - a0;
  if (Math.abs(span) < 3 / 180 * Math.PI) return;
  const steps = Math.max(3, Math.ceil(Math.abs(derDeg(span)) / 5));
  const pts = Array.from({length: steps + 1}, (_, i) => a0 + span * i / steps).map(t => `${cx + r * Math.cos(t)},${cy - r * Math.sin(t)}`);
  const box = el("g", {class: tone}, g);
  sketch(svg, box, `M${pts.join(" L")}`, {key, width: 1.6, tone, roughness: 0.3});
  let mid = a0 + span / 2;
  if (avoid != null && (avoid - a0) * (a1 - avoid) > 0) mid = Math.abs(avoid - a0) > Math.abs(a1 - avoid) ? (a0 + avoid) / 2 : (avoid + a1) / 2;
  if (at != null) mid = at;
  const deg = Math.abs(derDeg(span));
  if (deg >= 30) {
    const lr = r + 12;
    return mathLabel(box, cx + lr * Math.cos(mid), cy - lr * Math.sin(mid) + 6, tex, plain, "middle", size);
  }
  if (deg >= 10) return mathLabel(box, cx + r * Math.cos(mid) + 5, cy - r * Math.sin(mid) + 6, tex, plain, "start", size);
  // Too narrow for a label inside: it goes just below the ray (or below the arc when the angle is negative).
  return mathLabel(box, cx + r - 4, cy + Math.max(0, r * Math.sin(-a1)) + 22, tex, plain, "start", size);
}

// A length between two pixel points with a label beside it. A long one gets a dimension arrow; a short one gets two
// arrows that come from outside and point at its ends, so it never collapses into a stray tick. Under 6 px: nothing.
function derDim(svg, g, a, b, label, [lx, ly], anchor, key) {
  const [ax, ay] = a, [bx, by] = b, len = Math.hypot(bx - ax, by - ay);
  if (len < 6) return false;
  if (len >= 24) plotDim(svg, g, a, b, {key});
  else {
    const ux = (bx - ax) / len, uy = (by - ay) / len, tail = 16;
    const head = ([x, y], [dx, dy], k) => {
      const s = [x + dx * tail, y + dy * tail];
      sketch(svg, g, `M${s[0]},${s[1]} L${x},${y}`, {key: k, width: 1.4, roughness: 0.3});
      const angle = Math.atan2(-dy, -dx), wing = t => [x - 7 * Math.cos(angle + t), y - 7 * Math.sin(angle + t)];
      const [l, r] = [wing(0.5), wing(-0.5)];
      sketch(svg, g, `M${l[0]},${l[1]} L${x},${y} L${r[0]},${r[1]}`, {key: `${k}-h`, width: 1.4, roughness: 0.3});
    };
    head(a, [-ux, -uy], `${key}-a`);
    head(b, [ux, uy], `${key}-b`);
  }
  mathLabel(g, lx, ly, label, label.replace("\\Delta ", "Δ"), anchor, 16);
  return true;
}

// ---- Geometric meaning: the secant M0M turns about M0 towards the tangent ----
const DER_T_F = x => x * x / 4 + 0.5, DER_T_DF = x => x / 2;
const derTangent = {x0: 1.5, dx: 1.2};

function derDrawTangent() {
  const svg = derById("der-tangent");
  const g = plotReset(svg, 720, 430);
  // Equal scales on both axes, so the angles on screen are the true angles β and α.
  const P = plotPlane({x: [-1.4, 4.4], y: [-0.4, 4.9], box: [36, 16, 435, 397.5]});
  const {x0, dx} = derTangent, x1 = x0 + dx, f0 = DER_T_F(x0), f1 = DER_T_F(x1), dy = f1 - f0;
  const kSec = dy / dx, kTan = DER_T_DF(x0), beta = Math.atan(kSec), alpha = Math.atan(kTan);
  const [ax, ay] = P.P([x0, f0]), [bx, by] = P.P([x1, f1]);
  const sx = Math.sign(dx);

  plotAxes(svg, g, P, {key: "der-t-axes"});
  el("line", {x1: ax, x2: ax, y1: ay, y2: P.Y(0), class: "guide"}, g);
  mathLabel(g, ax, P.Y(0) + 22, "x_0", "x0", "middle", 15);

  plotCurve(svg, g, P, DER_T_F, {cls: "s1", key: "der-t-f"});
  plotLine(svg, el("g", {class: "s3"}, g), P, kTan, f0 - kTan * x0, {cls: "s3", key: "der-t-tan", width: 2});
  plotLine(svg, el("g", {class: "s2"}, g), P, kSec, f0 - kSec * x0, {cls: "s2", key: "der-t-sec", width: 2});

  // The right triangle under the secant. With x0 ≥ 1.2 the function grows on [x0 + Δx, x0], so Δy has the sign of
  // Δx: one of M0, M is the lower left point L, the other the upper right point R. The horizontal leg runs from L
  // to the right, the vertical leg rises to R. Δx is measured below the horizontal leg and Δy right of the vertical
  // one, outside the triangle, on short dashed extension lines.
  const [lx, ly] = dx > 0 ? [ax, ay] : [bx, by], [rx, ry] = dx > 0 ? [bx, by] : [ax, ay];
  const hy = ly + 15, vx = rx + 15;
  el("line", {x1: ax, x2: ax + 118, y1: ay, y2: ay, class: "guide"}, g);  // the ray the angles start from
  el("line", {x1: lx, x2: vx + 4, y1: ly, y2: ly, class: "guide"}, g);
  el("line", {x1: rx, x2: rx, y1: ry, y2: hy + 4, class: "guide"}, g);
  el("line", {x1: lx, x2: lx, y1: ly, y2: hy + 4, class: "guide"}, g);
  el("line", {x1: rx, x2: vx + 4, y1: ry, y2: ry, class: "guide"}, g);
  const dims = el("g", {class: "ink"}, g);
  derDim(svg, dims, [lx + 1, hy], [rx - 1, hy], "\\Delta x", [(lx + rx) / 2, hy + 21], "middle", "der-t-dx");
  derDim(svg, dims, [vx, ry + 1], [vx, ly - 1], "\\Delta y", [vx + 9, (ly + ry) / 2 + 6], "start", "der-t-dy");

  // Angles from the ray to the right of M0. The smaller one gets the outer arc, where its narrow wedge is wide
  // enough to hold the label; the larger one gets the inner arc and its label on the bisector.
  const [rBeta, rAlpha] = beta >= alpha ? [42, 72] : [80, 46];
  derAngle(svg, g, [ax, ay], rBeta, 0, beta, "\\beta", "β", {key: "der-t-beta", tone: "s2", avoid: alpha});
  derAngle(svg, g, [ax, ay], rAlpha, 0, alpha, "\\alpha", "α", {key: "der-t-alpha", tone: "s3", avoid: beta});

  plotPoint(svg, g, P, [x0, f0], {cls: "s1", key: "der-t-m0"});
  plotPoint(svg, g, P, [x1, f1], {cls: "s1", key: "der-t-m"});
  // Point names go above and to the left of the points: the convex side of the graph, which the triangle, the
  // arrows and the arcs leave free. Close together, they are also pushed apart along the graph.
  if (Math.hypot(bx - ax, by - ay) < 70) {
    const len = Math.hypot(1, kTan), t = [sx / len, -sx * kTan / len], n = [-kTan / len, -1 / len];
    const at = ([px, py], s) => [px + 22 * n[0] + s * 18 * t[0], py + 22 * n[1] + s * 18 * t[1] + 6];
    mathLabel(g, ...at([ax, ay], -1), "M_0", "M0", "middle", 17);
    mathLabel(g, ...at([bx, by], 1), "M", "M", "middle", 17);
  } else {
    mathLabel(g, ax - 9, ay - 9, "M_0", "M0", "end", 17);
    mathLabel(g, bx - 9, by - 9, "M", "M", "end", 17);
  }

  // Legend and readout on the right.
  const px = 510;
  derLegend(svg, g, px, 34, "s1", [{tex: "y = \\tfrac{1}{4}x^2 + \\tfrac{1}{2}", plain: "y = x²/4 + 1/2"}], {key: "der-t-leg1"});
  derLegend(svg, g, px, 68, "s2", ["секущая", {tex: "M_0 M", plain: "M0M"}], {key: "der-t-leg2"});
  derLegend(svg, g, px, 98, "s3", ["касательная в", {tex: "M_0", plain: "M0"}], {key: "der-t-leg3"});
  derRow(g, px, 150, [{tex: `\\Delta x = ${texNum2(dx)}`, plain: `Δx = ${fmt(dx, 2)}`}]);
  derRow(g, px, 184, [{tex: `\\Delta y = ${texNum2(dy)}`, plain: `Δy = ${fmt(dy, 2)}`}]);
  derRow(g, px, 242, [{tex: `\\operatorname{tg}\\beta = \\dfrac{\\Delta y}{\\Delta x} = ${texNum2(kSec)}`, plain: ""}], "s2");
  derRow(g, px, 284, [{tex: `\\beta = ${derTexDeg(beta)}`, plain: ""}], "s2");
  derRow(g, px, 336, [{tex: `\\operatorname{tg}\\alpha = f'(x_0) = ${texNum2(kTan)}`, plain: ""}], "s3");
  derRow(g, px, 372, [{tex: `\\alpha = ${derTexDeg(alpha)}`, plain: ""}], "s3");
}
const derTexDeg = rad => fmt(derDeg(rad), 1).replace(",", "{,}").replace("−", "-") + "^\\circ";

function derSetupTangent() {
  plotSlider("der-t-x0", derTangent, "x0", v => fmt(v, 2), derDrawTangent);
  derGapSlider("der-t-dx", derTangent, "dx", 0.05, v => fmt(v, 2), derDrawTangent);
}

// ---- One-sided derivatives: the smooth parabola x² against the corner of |x| at zero ----
const derAbs = {dx: 0.6};
const DER_ABS_W = 290;

// One panel: the graph near zero with the secant through O and M = (Δx, f(Δx)), the readout of its slope, and
// below it the slope Δy/Δx as a function of Δx on the same horizontal scale.
function derAbsPanel(svg, g, left, {f, key, title, slopeTex, slope, tangent, limits, mLabel, busyX = []}) {
  const dx = derAbs.dx, fx = f(dx), k = slope(dx), sx = Math.sign(dx);
  derRow(g, left, 54, title);

  // Equal scales, so the slopes ±1 of |x| really are at 45°.
  const P = plotPlane({x: [-1.25, 1.25], y: [-0.55, 1.4], box: [left, 84, DER_ABS_W, 226.2]});
  plotAxes(svg, g, P, {key: `${key}-axes`});
  plotCurve(svg, g, P, f, {cls: "s1", key: `${key}-f`, width: 4});
  plotLine(svg, el("g", {class: "s2"}, g), P, k, 0, {cls: "s2", key: `${key}-sec`, width: 2.2});
  tangent(P);

  const [mx, my] = P.P([dx, fx]), [ox, oy] = P.P([0, 0]);
  el("line", {x1: mx, x2: mx, y1: my + 6, y2: oy, class: "guide"}, g);
  // busyX is a stretch of the x axis whose underside is taken by another label.
  const busy = busyX.length && dx >= busyX[0] && dx <= busyX[1];
  if (Math.abs(mx - ox) > 34 && !busy) mathLabel(g, mx, oy + 22, "\\Delta x", "Δx", "middle", 15);
  plotPoint(svg, g, P, [0, 0], {cls: "s1", key: `${key}-o`, size: 8});
  plotPoint(svg, g, P, [dx, fx], {cls: "s1", key: `${key}-m`});
  // O goes below the axis on the side the secant leaves free, M on the side of the graph named by mLabel.
  mathLabel(g, ox - 8 * sx, oy + 20, "O", "O", sx > 0 ? "start" : "end", 16);
  mLabel(mx, my, sx, ox);
  derRow(g, left, 352, [{tex: `\\dfrac{\\Delta y}{\\Delta x} = ${slopeTex} = ${texNum2(k).replace(/\{,\}00$/, "")}`, plain: ""}], "s2");

  // Slope of the secant against Δx. Δx = 0 itself is excluded: there is no secant through a single point.
  const Q = plotPlane({x: [-1.25, 1.25], y: [-1.6, 1.9], box: [left, 404, DER_ABS_W, 150]});
  for (const v of [-1, 1]) {
    el("line", {x1: Q.bx, x2: Q.bx + Q.bw, y1: Q.Y(v), y2: Q.Y(v), class: "gridline"}, g);
    text(g, Q.bx - 4, Q.Y(v) + 4, plotTick(v), {"text-anchor": "end", class: "tick"});
  }
  // The tick −1 is dropped when the drop line of the point would cross its label.
  plotAxes(svg, g, Q, {xTicks: dx < -0.88 ? [1] : [-1, 1], key: `${key}-qaxes`, xLabel: "\\Delta x", yLabel: "\\Delta y / \\Delta x"});
  plotCurve(svg, g, Q, slope, {cls: "s2", key: `${key}-k-l`, from: -1, to: -0.001, width: 2.2});
  plotCurve(svg, g, Q, slope, {cls: "s2", key: `${key}-k-r`, from: 0.001, to: 1, width: 2.2});
  el("line", {x1: Q.X(dx), x2: Q.X(dx), y1: Q.Y(0), y2: Q.Y(k), class: "guide"}, g);
  limits(Q);
  plotPoint(svg, g, Q, [dx, k], {cls: "s2", key: `${key}-k-pt`, size: 11});
  return P;
}

function derDrawAbs() {
  const svg = derById("der-abs");
  const g = plotReset(svg, 720, 572);
  const L = 34, R = 384;

  // Shared legend on top.
  derLegend(svg, g, L, 18, "s2", ["секущая", {tex: "OM", plain: "OM"}], {key: "der-abs-leg2"});
  derLegend(svg, g, L + 190, 18, "s3", ["касательная и полукасательные в нуле"], {key: "der-abs-leg3"});

  derAbsPanel(svg, g, L, {
    f: x => x * x, key: "der-sq", slope: x => x,
    title: ["гладкая точка:", {tex: "y = x^2", plain: "y = x²"}],
    slopeTex: "\\dfrac{\\Delta x^2}{\\Delta x} = \\Delta x",
    tangent: P => {
      sketch(svg, el("g", {class: "s3"}, g), `M${P.bx},${P.Y(0)} H${P.bx + P.bw}`, {key: "der-sq-tan", width: 2.4, tone: "s3", roughness: 0.3});
      // A secant close to the axis may cross the name, so the name gets a patch of background.
      derHalo(derRow(g, P.X(-1.2), P.Y(0) + 21, [{tex: "y = 0", plain: "y = 0"}], "s3"));
    },
    limits: Q => {
      el("circle", {cx: Q.X(0), cy: Q.Y(0), r: 5, class: "hollow s3"}, g);
      derRow(g, Q.X(0) - 10, Q.Y(0) - 12, [{tex: "f'(0) = 0", plain: "f′(0) = 0"}], "s3", {anchor: "end"});
    },
    // Above the parabola, inside its cup: the secant leaves O below and goes on past M outwards. Next to O the
    // name moves to the outer side of M, so it is not read as the name of O.
    mLabel: (mx, my, sx, ox) => Math.abs(mx - ox) < 40
      ? mathLabel(g, mx + 6 * sx, my - 11, "M", "M", sx > 0 ? "start" : "end", 17)
      : mathLabel(g, mx - 9 * sx, my - 9, "M", "M", sx > 0 ? "end" : "start", 17),
    busyX: [-1.25, -0.7],
  });

  derAbsPanel(svg, g, R, {
    f: Math.abs, key: "der-abs", slope: x => Math.sign(x),
    title: ["излом:", {tex: "y = |x|", plain: "y = |x|"}],
    slopeTex: "\\dfrac{|\\Delta x|}{\\Delta x}",
    tangent: P => {
      // The half-tangents are rays from O along the two branches; dashed, so the graph shows through.
      const rays = el("g", {class: "s3"}, g);
      sketchLine(svg, rays, [P.P([0, 0]), P.P([-1.25, 1.25])], {key: "der-abs-hl", cls: "s3", width: 2.4, dash: [8, 6]});
      sketchLine(svg, rays, [P.P([0, 0]), P.P([1.25, 1.25])], {key: "der-abs-hr", cls: "s3", width: 2.4, dash: [8, 6]});
      // Their names go inside the V near the top, each next to its own ray, away from M and its drop line.
      derRow(g, P.X(-0.1), P.Y(1.13), [{tex: "f'_-(0) = -1", plain: "f′₋(0) = −1"}], "s3", {anchor: "end"});
      derRow(g, P.X(0.1), P.Y(1.13), [{tex: "f'_+(0) = 1", plain: "f′₊(0) = 1"}], "s3");
    },
    limits: Q => {
      el("line", {x1: Q.X(0), x2: Q.X(0), y1: Q.Y(-1), y2: Q.Y(1), class: "guide"}, g);
      el("circle", {cx: Q.X(0), cy: Q.Y(-1), r: 5, class: "hollow s3"}, g);
      el("circle", {cx: Q.X(0), cy: Q.Y(1), r: 5, class: "hollow s3"}, g);
      derRow(g, Q.X(0) - 10, Q.Y(-1) + 22, [{tex: "f'_-(0) = -1", plain: "f′₋(0) = −1"}], "s3", {anchor: "end"});
      derRow(g, Q.X(0) + 10, Q.Y(1) - 10, [{tex: "f'_+(0) = 1", plain: "f′₊(0) = 1"}], "s3");
    },
    // Below the branch, outside the V: inside it are the names of the half-tangents.
    mLabel: (mx, my, sx) => mathLabel(g, mx + 9 * sx, my + 20, "M", "M", sx > 0 ? "start" : "end", 17),
  });
}

function derSetupAbs() {
  derGapSlider("der-abs-dx", derAbs, "dx", 0.01, v => fmt(v, 2), derDrawAbs);
}

// ---- Infinite derivative: the secants of ∛x at zero stand up towards the vertical tangent x = 0 ----
const derCbrt = {dx: 0.3};
const DER_CBRT_MIN = 0.005;
// The slider runs on a log scale in |Δx|, from 0.005 at ±0.01 to 1 at ±1; 0 itself is skipped.
const derCbrtDx = s => Math.sign(s) * DER_CBRT_MIN * (1 / DER_CBRT_MIN) ** ((Math.abs(s) - 0.01) / 0.99);
const derFmtSmall = v => fmt(v, Math.abs(v) < 0.0095 ? 4 : Math.abs(v) < 0.095 ? 3 : 2);
const derTexSmall = v => derFmtSmall(v).replace(",", "{,}").replace("−", "-");

function derDrawCbrt() {
  const svg = derById("der-cbrt");
  const g = plotReset(svg, 720, 410);
  // Equal scales, so β on screen is the true angle.
  const P = plotPlane({x: [-1.5, 1.5], y: [-1.3, 1.3], box: [40, 22, 420, 364]});
  const dx = derCbrt.dx, dy = Math.cbrt(dx), k = dy / dx, beta = Math.atan(k), sx = Math.sign(dx);
  const [ox, oy] = P.P([0, 0]), [mx, my] = P.P([dx, dy]);

  // A tick whose label the drop line of M would cross is left out.
  plotAxes(svg, g, P, {xTicks: [-1, 1].filter(v => Math.abs(P.X(v) - mx) > 14), key: "der-c-axes"});

  // The limiting position of the secants: the line x = 0, drawn over the y axis.
  const tan = el("g", {class: "s3"}, g);
  sketch(svg, tan, `M${ox},${P.by} V${P.by + P.bh}`, {key: "der-c-tan", width: 2.6, tone: "s3", dash: [9, 7], roughness: 0.3});
  plotCurve(svg, g, P, Math.cbrt, {cls: "s1", key: "der-c-f", n: 800});
  plotLine(svg, el("g", {class: "s2"}, g), P, k, 0, {cls: "s2", key: "der-c-sec", width: 2.2});
  // Its name goes into the empty quarter (II or IV) on the side away from the labels of M's projections.
  const tanAt = sx > 0 ? [ox + 10, P.Y(-0.98)] : [ox - 10, P.Y(1.17)];
  derRow(g, tanAt[0], tanAt[1], ["вертикальная касательная"], "s3", {anchor: sx > 0 ? "start" : "end"});
  derRow(g, tanAt[0], tanAt[1] + 24, [{tex: "x = 0", plain: "x = 0"}], "s3", {anchor: sx > 0 ? "start" : "end"});

  // Projections of M = (Δx, ∛Δx) onto the axes, labeled while they are far enough from O.
  plotDrop(g, P, [dx, dy]);
  // For Δx < 0 the label goes above the axis, where O has its name, so it needs more room there.
  if (Math.abs(mx - ox) > (sx > 0 ? 26 : 50)) mathLabel(g, mx, sx > 0 ? oy + 22 : oy - 10, "\\Delta x", "Δx", "middle", 15);
  if (Math.abs(my - oy) > 20) mathLabel(g, sx > 0 ? ox - 10 : ox + 10, my + 5, "\\Delta y", "Δy", sx > 0 ? "end" : "start", 15);

  // β ≥ 45°, and the upper part of its wedge is taken by M and the steep curve, so the label sits low in it.
  // The drop line of M may pass behind the label, hence the patch of background.
  const betaLabel = derAngle(svg, g, [ox, oy], 44, 0, beta, "\\beta", "β", {key: "der-c-beta", tone: "s2", at: Math.PI / 7});
  if (betaLabel) derHalo(betaLabel, 1);
  plotPoint(svg, g, P, [0, 0], {cls: "s1", key: "der-c-o", size: 8});
  plotPoint(svg, g, P, [dx, dy], {cls: "s1", key: "der-c-m"});
  // O in the empty quarter away from the label Δy (IV or II). M far from O goes between the curve and the x axis on the outer side (the secant runs above
  // the curve past M); close to O, where the curve is almost vertical, it goes level with M on the outer side.
  mathLabel(g, ox + 7 * sx, sx > 0 ? oy + 19 : oy - 8, "O", "O", sx > 0 ? "start" : "end", 16);
  const close = Math.abs(mx - ox) < 40;
  mathLabel(g, mx + (close ? 11 : 9) * sx, close ? my + 6 : my + (sx > 0 ? 20 : -10), "M", "M", sx > 0 ? "start" : "end", 17);

  // Legend and readout on the right.
  const px = 500;
  derLegend(svg, g, px, 34, "s1", [{tex: "y = \\sqrt[3]{x}", plain: "y = ∛x"}], {key: "der-c-leg1"});
  derLegend(svg, g, px, 66, "s2", ["секущая", {tex: "OM", plain: "OM"}], {key: "der-c-leg2"});
  derLegend(svg, g, px, 96, "s3", ["касательная", {tex: "x = 0", plain: "x = 0"}], {key: "der-c-leg3", dash: [9, 7]});
  derRow(g, px, 150, [{tex: `\\Delta x = ${derTexSmall(dx)}`, plain: ""}]);
  derRow(g, px, 190, [{tex: `\\Delta y = \\sqrt[3]{\\Delta x} = ${derTexSmall(dy)}`, plain: ""}]);
  derRow(g, px, 250, [{tex: `\\operatorname{tg}\\beta = \\dfrac{\\Delta y}{\\Delta x} = \\Delta x^{-2/3} = ${texNum(k)}`, plain: ""}], "s2");
  derRow(g, px, 300, [{tex: `\\beta = ${derTexDeg(beta)}`, plain: ""}], "s2");
  derRow(g, px, 338, [{tex: `90^\\circ - \\beta = ${derTexDeg(Math.PI / 2 - beta)}`, plain: ""}]);
}

function derSetupCbrt() {
  derGapSlider("der-c-dx", derCbrt, "dx", 0.01, derFmtSmall, derDrawCbrt, derCbrtDx);
}
