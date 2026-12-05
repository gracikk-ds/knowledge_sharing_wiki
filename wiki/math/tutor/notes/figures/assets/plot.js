// Function plots for the calculus notes: a coordinate plane, axes, curves and marks on top of figures.js.
// Every name here starts with plot/Plot so the per-note scripts can use short names of their own.

// A plane maps math coordinates into a pixel box; y grows upwards.
function plotPlane({x: [x0, x1], y: [y0, y1], box: [bx, by, bw, bh]}) {
  const X = x => bx + (x - x0) / (x1 - x0) * bw;
  const Y = y => by + (y1 - y) / (y1 - y0) * bh;
  const inv = ([px, py]) => [x0 + (px - bx) / bw * (x1 - x0), y1 - (py - by) / bh * (y1 - y0)];
  return {x0, x1, y0, y1, bx, by, bw, bh, X, Y, P: ([x, y]) => [X(x), Y(y)], inv};
}

// Axes through the origin (or along the box edge when the origin is outside), with arrowheads and ticks.
function plotAxes(svg, g, P, {xTicks = [], yTicks = [], xLabel = "x", yLabel = "y", key = "axes", tickText = plotTick} = {}) {
  const ax = Math.min(Math.max(0, P.y0), P.y1), ay = Math.min(Math.max(0, P.x0), P.x1);
  const [left, right, top, bottom] = [P.bx - 6, P.bx + P.bw + 10, P.by - 10, P.by + P.bh + 6];
  const yAxisX = P.X(ay), xAxisY = P.Y(ax);
  sketch(svg, g, `M${left},${xAxisY} H${right}`, {key: `${key}-x`, width: 1.3, tone: "ink-2", roughness: 0.5});
  sketch(svg, g, `M${right - 9},${xAxisY - 5} L${right},${xAxisY} L${right - 9},${xAxisY + 5}`, {key: `${key}-xh`, width: 1.3, tone: "ink-2", roughness: 0.3});
  sketch(svg, g, `M${yAxisX},${bottom} V${top}`, {key: `${key}-y`, width: 1.3, tone: "ink-2", roughness: 0.5});
  sketch(svg, g, `M${yAxisX - 5},${top + 9} L${yAxisX},${top} L${yAxisX + 5},${top + 9}`, {key: `${key}-yh`, width: 1.3, tone: "ink-2", roughness: 0.3});
  mathLabel(g, right + 4, xAxisY + 5, xLabel, xLabel, "start", 16);
  mathLabel(g, yAxisX + 8, top + 4, yLabel, yLabel, "start", 16);
  for (const v of xTicks) {
    if (Math.abs(v - ay) < 1e-9) continue;
    el("line", {x1: P.X(v), x2: P.X(v), y1: xAxisY - 4, y2: xAxisY + 4, class: "axisline"}, g);
    text(g, P.X(v), xAxisY + 19, tickText(v), {"text-anchor": "middle", class: "tick"});
  }
  for (const v of yTicks) {
    if (Math.abs(v - ax) < 1e-9) continue;
    el("line", {x1: yAxisX - 4, x2: yAxisX + 4, y1: P.Y(v), y2: P.Y(v), class: "axisline"}, g);
    text(g, yAxisX - 8, P.Y(v) + 4, tickText(v), {"text-anchor": "end", class: "tick"});
  }
}
const plotTick = v => Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)).replace("-", "−") : fmt(v, 1);
const plotRange = (from, to, step) => Array.from({length: Math.round((to - from) / step) + 1}, (_, i) => from + i * step);

// Samples f on [from, to] and keeps the parts inside the box. Where the graph leaves the box, the run ends exactly
// on the edge, so a pole gets neither a vertical line through it nor a flat ledge along the border.
function plotSamples(P, f, {from = P.x0, to = P.x1, n = 400} = {}) {
  const runs = [];
  let run = [], prev = null;
  const inside = y => isFinite(y) && y >= P.y0 && y <= P.y1;
  const edgeX = ([xa, ya], [xb, yb], edge) => xa + (edge - ya) / (yb - ya) * (xb - xa);
  for (let i = 0; i <= n; i++) {
    const x = from + (to - from) * i / n, y = f(x), cur = [x, y];
    if (inside(y)) {
      if (prev && !inside(prev[1]) && isFinite(prev[1]) && Math.abs(y - prev[1]) < 4 * (P.y1 - P.y0)) {
        const edge = prev[1] > P.y1 ? P.y1 : P.y0;
        run.push([edgeX(prev, cur, edge), edge]);
      }
      run.push(cur);
    } else if (run.length) {
      if (isFinite(y) && prev && Math.abs(y - prev[1]) < 4 * (P.y1 - P.y0)) {
        const edge = y > P.y1 ? P.y1 : P.y0;
        run.push([edgeX(prev, cur, edge), edge]);
      }
      if (run.length > 1) runs.push(run);
      run = [];
    }
    prev = cur;
  }
  if (run.length > 1) runs.push(run);
  return runs.map(r => r.map(P.P));
}

// The graph of f as one or more hand-drawn strokes clipped to the plane.
function plotCurve(svg, g, P, f, {cls = "s1", key = "curve", width = 2.4, dash, ...range} = {}) {
  plotSamples(P, f, range).forEach((pts, i) => sketchLine(svg, g, pts, {key: `${key}-${i}`, cls, width, dash}));
}

// A straight line y = k x + b across the plane.
function plotLine(svg, g, P, k, b, {cls = "s2", key = "line", width = 1.8, dash, from = P.x0, to = P.x1} = {}) {
  const pts = [];
  for (const x of [from, to]) pts.push([x, k * x + b]);
  // Clip the segment to the box vertically so steep lines do not shoot out of the figure.
  const clip = ([xa, ya], [xb, yb]) => {
    const lo = P.y0 - 0.02 * (P.y1 - P.y0), hi = P.y1 + 0.02 * (P.y1 - P.y0);
    const at = y => xa + (y - ya) / (yb - ya) * (xb - xa);
    const fix = ([x, y]) => y > hi ? [at(hi), hi] : y < lo ? [at(lo), lo] : [x, y];
    return [fix([xa, ya]), fix([xb, yb])];
  };
  sketchLine(svg, g, clip(...pts).map(P.P), {key, cls, width, dash});
}

// A vertical asymptote or guide.
function plotVertical(svg, g, P, x, {key = "vline", tone = "ink-2", dash = [7, 6], width = 1.4} = {}) {
  sketch(svg, g, `M${P.X(x)},${P.by} V${P.by + P.bh}`, {key, tone, dash, width, roughness: 0.4});
}

// A marked point: filled when it belongs to the graph, hollow when it is excluded.
function plotPoint(svg, g, P, [x, y], {cls = "s1", key = "pt", hollow = false, size = 10} = {}) {
  const [cx, cy] = P.P([x, y]);
  if (hollow) return el("circle", {cx, cy, r: size / 2, class: `hollow ${cls}`}, g);
  return sketchDot(svg, g, [cx, cy], {key, cls: `dot ${cls}`, size});
}

// A dimension arrow between two pixel points, with heads on both ends; shows a length, e.g. Δx or Δf.
function plotDim(svg, g, [ax, ay], [bx, by], {key = "dim", tone = "ink", width = 1.4} = {}) {
  if (Math.hypot(bx - ax, by - ay) < 22) return;  // too short for two heads: an arrow would read as a stray tick
  sketch(svg, g, `M${ax},${ay} L${bx},${by}`, {key, tone, width, roughness: 0.4});
  const angle = Math.atan2(by - ay, bx - ax), len = 8;
  const head = ([x, y], dir, k) => {
    const wing = turn => [x - dir * len * Math.cos(angle + turn), y - dir * len * Math.sin(angle + turn)];
    const [l, r] = [wing(0.45), wing(-0.45)];
    sketch(svg, g, `M${l[0]},${l[1]} L${x},${y} L${r[0]},${r[1]}`, {key: `${key}-${k}`, tone, width, roughness: 0.3});
  };
  head([bx, by], 1, "b"); head([ax, ay], -1, "a");
}

// Dashed projections of a point onto both axes.
function plotDrop(g, P, [x, y]) {
  const ay = Math.min(Math.max(0, P.y0), P.y1), ax = Math.min(Math.max(0, P.x0), P.x1);
  el("line", {x1: P.X(x), x2: P.X(x), y1: P.Y(y), y2: P.Y(ay), class: "guide"}, g);
  el("line", {x1: P.X(ax), x2: P.X(x), y1: P.Y(y), y2: P.Y(y), class: "guide"}, g);
}

// Hover readout over the whole plot box: a guide at the pointer and a tip built by tipOf(x).
function plotHover(svg, g, P, tipOf) {
  const guide = el("line", {class: "guide", y1: P.by, y2: P.by + P.bh, visibility: "hidden"}, g);
  const hit = el("rect", {x: P.bx, y: P.by, width: P.bw, height: P.bh, class: "hit-area"}, g);
  hit.addEventListener("mousemove", ev => {
    const [x] = P.inv([svgPoint(svg, ev).x, 0]);
    guide.setAttribute("x1", P.X(x)); guide.setAttribute("x2", P.X(x)); guide.setAttribute("visibility", "visible");
    showTip(ev, tipOf(x));
  });
  hit.addEventListener("mouseleave", () => { guide.setAttribute("visibility", "hidden"); hideTip(); });
}

// A range input bound to state[key]; returns the input so the caller can read or change it.
function plotSlider(id, state, key, show, onChange) {
  const input = document.getElementById(id), out = document.getElementById(`${id}-value`);
  const sync = () => { state[key] = Number(input.value); if (out) out.textContent = show(state[key]); };
  input.addEventListener("input", () => { sync(); onChange(); });
  sync();
  return input;
}

// Clears an svg and fixes its viewBox; returns the root group.
function plotReset(svg, w, h) {
  svg.replaceChildren();
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  return el("g", {}, svg);
}
