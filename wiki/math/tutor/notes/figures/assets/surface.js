// Surfaces z = f(x, y) for the calculus figures, on top of figures.js: an orthographic camera turned by azimuth and
// elevation, a shaded mesh drawn back to front, level lines by marching squares, rotation by mouse.
// Every name here starts with surf/SURF. Styles live in surface.css.

const SURF_DEG = Math.PI / 180;
const surfDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const surfPts = pts => pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");

// ---- Sampling and level lines ----

// Values of f on the nodes of an n×n grid over [x0, x1]×[y0, y1]. A cell lists its corners round the cell as
// [x, y, f]: (i, j), (i+1, j), (i+1, j+1), (i, j+1).
function surfSample(f, [x0, x1], [y0, y1], n) {
  const xs = Array.from({length: n + 1}, (_, i) => x0 + (x1 - x0) * i / n);
  const ys = Array.from({length: n + 1}, (_, j) => y0 + (y1 - y0) * j / n);
  const v = xs.map(x => ys.map(y => f(x, y)));
  const node = (i, j) => [xs[i], ys[j], v[i][j]];
  return {n, xs, ys, v, node, cell: (i, j) => [node(i, j), node(i + 1, j), node(i + 1, j + 1), node(i, j + 1)]};
}

// The point where the level c crosses the edge between two nodes. The ends are put in a fixed order, so the two
// cells sharing an edge get bit-identical points and the pieces can be joined by their ends.
function surfCross(a, b, c) {
  if (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) [a, b] = [b, a];
  const t = (c - a[2]) / (b[2] - a[2]);
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
}

// Marching squares in one cell: the segments of the level c. When all four edges are crossed, the mean of the
// corners decides which pair of opposite corners is connected.
function surfCellLevel(q, c) {
  const up = q.map(p => p[2] >= c), cuts = [];
  for (let k = 0; k < 4; k++) if (up[k] !== up[(k + 1) % 4]) cuts.push(surfCross(q[k], q[(k + 1) % 4], c));
  if (cuts.length === 2) return [cuts];
  if (cuts.length !== 4) return [];
  const centre = (q[0][2] + q[1][2] + q[2][2] + q[3][2]) / 4 >= c;
  return centre === up[0] ? [[cuts[0], cuts[1]], [cuts[2], cuts[3]]] : [[cuts[3], cuts[0]], [cuts[1], cuts[2]]];
}

// The level f = c over a sampled grid as polylines in math coordinates.
function surfContour(grid, c) {
  const segs = [];
  for (let i = 0; i < grid.n; i++) for (let j = 0; j < grid.n; j++) segs.push(...surfCellLevel(grid.cell(i, j), c));
  return surfJoin(segs);
}

// Joins segments that share ends into polylines.
function surfJoin(segs) {
  const key = p => `${p[0].toFixed(9)},${p[1].toFixed(9)}`, at = new Map();
  segs.forEach((s, k) => s.forEach(p => { const id = key(p); at.has(id) ? at.get(id).push(k) : at.set(id, [k]); }));
  const used = new Uint8Array(segs.length), lines = [];
  const grow = line => {
    for (;;) {
      const end = key(line[line.length - 1]), next = (at.get(end) || []).find(k => !used[k]);
      if (next === undefined) return;
      used[next] = 1;
      const [a, b] = segs[next];
      line.push(key(a) === end ? b : a);
    }
  };
  segs.forEach((s, k) => {
    if (used[k]) return;
    used[k] = 1;
    const line = [s[0], s[1]];
    grow(line); line.reverse(); grow(line);
    lines.push(line);
  });
  return lines;
}

// ---- Scene and camera ----

// A scene keeps the function, its box and how it is drawn. `view` ({az, el} in degrees) may be shared by scenes,
// so switching between them keeps the angle. Options:
//   box [x, y, w, h] in svg pixels, scale — pixels per half side of the domain, lift — vertical shift of the centre;
//   x, y — domain, z — vertical range (its bottom is the floor), height — that range in half sides of the domain;
//   n — cells per side, every — cells between grid lines (n must divide by it);
//   levels [{c, color}] — level lines drawn on the surface; section — level shown bold with the plane z = section;
//   marks [{at: [x, y, z], cls}] — dots hidden by the surface where it covers them; gridClass(axis, value) — a class
//   for special grid lines; xTicks, yTicks, zTicks, zTick(v) — tick values and the text of a z tick;
//   cuts [{axis: "x" | "y", value, cls}] — the curves of the surface over the lines x = value or y = value, drawn bold;
//   extras(cam, light) — more pieces sorted among the cells, [{depth, draw(g)}], e.g. planes or lines in space;
//   names {x, y, z} — TeX names written at the axis arrows.
function surfScene(o) {
  return {n: 36, every: 3, height: 1.2, scale: 120, lift: 0, levels: [], section: null, marks: [], cuts: [], extras: null, gridClass: null,
    names: {x: "x", y: "y", z: "z"},
    xTicks: [], yTicks: [], zTicks: [], zTick: plotTick, ...o, home: {...o.view}, cache: new Map()};
}

function surfGridOf(scene, n) {
  if (!scene.cache.has(n)) scene.cache.set(n, surfSample(scene.f, scene.x, scene.y, n));
  return scene.cache.get(n);
}

// Orthographic camera: x to the right and y into the screen at az = 0, z up; el = 90° looks straight down.
function surfCamera(scene) {
  const a = scene.view.az * SURF_DEG, e = scene.view.el * SURF_DEG;
  const R = [Math.cos(a), -Math.sin(a), 0];
  const U = [Math.sin(e) * Math.sin(a), Math.sin(e) * Math.cos(a), Math.cos(e)];
  const V = [-Math.cos(e) * Math.sin(a), -Math.cos(e) * Math.cos(a), Math.sin(e)];  // towards the viewer
  const {box: [bx, by, bw, bh], x: [x0, x1], y: [y0, y1], z: [z0, z1], height, scale: s, lift} = scene;
  const cx = bx + bw / 2, cy = by + bh / 2 - lift;
  const norm = ([x, y, z]) => [2 * (x - x0) / (x1 - x0) - 1, 2 * (y - y0) / (y1 - y0) - 1, height * ((z - z0) / (z1 - z0) - 0.5)];
  // A point goes to [screen x, screen y, depth]; a larger depth is nearer to the viewer.
  const project = p => { const q = norm(p); return [cx + s * surfDot(q, R), cy - s * surfDot(q, U), surfDot(q, V)]; };
  const light = [-0.45 * R[0] + 0.55 * U[0] + 0.7 * V[0], -0.45 * R[1] + 0.55 * U[1] + 0.7 * V[1], -0.45 * R[2] + 0.55 * U[2] + 0.7 * V[2]];
  const ll = Math.hypot(...light);
  return {project, norm, V, light: light.map(v => v / ll)};
}

// A stroke that is hand-drawn in the full render and plain while the view is being dragged.
function surfStroke(svg, g, d, {key, width = 1.2, tone = "ink", dash, roughness = 0.5}, light) {
  if (!light) return sketch(svg, g, d, {key, width, tone, dash, roughness});
  return el("path", {d, fill: "none", stroke: "currentColor", "stroke-width": width, class: tone, ...(dash && {"stroke-dasharray": dash.join(" ")})}, g);
}

// mathLabel with the MathJax output cached by source, so labels redrawn on every frame of a drag stay cheap.
const surfMathCache = new Map();
function surfMath(parent, x, y, tex, plain, anchor = "start", size = 16) {
  if (!window.MathJax?.tex2svg) return text(parent, x, y, plain, {"text-anchor": anchor, class: "note"});
  if (!surfMathCache.has(tex)) {
    const node = MathJax.tex2svg(tex).querySelector("svg");
    for (const attr of ["style", "role", "focusable"]) node.removeAttribute(attr);
    surfMathCache.set(tex, node);
  }
  const node = surfMathCache.get(tex).cloneNode(true);
  const [, minY, width, height] = node.getAttribute("viewBox").split(" ").map(Number);
  const em = size / 1000, shift = {start: 0, middle: width * em / 2, end: width * em}[anchor];
  for (const [k, v] of Object.entries({x: x - shift, y: y + minY * em, width: width * em, height: height * em, class: "math"})) node.setAttribute(k, v);
  parent.appendChild(node);
  return node;
}

// ---- Drawing ----

// Draws the scene into g: floor, then mesh cells, the plane z = section and the marks sorted back to front, then
// axes. light = true draws a coarser mesh with plain strokes for smooth dragging.
function surfDraw(scene, g, {light = false} = {}) {
  const svg = scene.svg, cam = surfCamera(scene), P = cam.project;
  const n = light ? 2 * scene.n / scene.every : scene.n, every = light ? 2 : scene.every;
  const grid = surfGridOf(scene, n), items = [];
  surfFloor(scene, cam, g, light);

  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const q = grid.cell(i, j), pts = q.map(P);
    items.push({depth: (pts[0][2] + pts[1][2] + pts[2][2] + pts[3][2]) / 4, i, j, q, pts});
  }
  const C = scene.section;
  if (C != null) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const pts = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => P([grid.xs[a], grid.ys[b], C]));
    items.push({depth: (pts[0][2] + pts[1][2] + pts[2][2] + pts[3][2]) / 4, plane: true, pts});
  }
  for (const m of scene.marks) {
    const p = P(m.at);
    items.push({depth: p[2] + 0.06, mark: m, p});
  }
  if (scene.extras) items.push(...scene.extras(cam, light));
  items.sort((a, b) => a.depth - b.depth);

  for (const it of items) {
    if (it.draw) { it.draw(g); continue; }
    if (it.plane) { el("polygon", {points: surfPts(it.pts), class: "surf-plane"}, g); continue; }
    if (it.mark) { sketchDot(svg, g, it.p, {key: `surf-mark-${it.mark.cls}-${it.mark.at.join()}`, cls: `dot ${it.mark.cls}`, size: 11}); continue; }
    surfCell(scene, cam, g, it, grid, every, light);
  }
  surfAxes(scene, cam, g, light);
  return cam;
}

// One mesh cell: the face shaded by its slope to the light, its grid edges and the level lines crossing it.
function surfCell(scene, cam, g, {i, j, q, pts}, grid, every, light) {
  const P = cam.project, nq = q.map(cam.norm);
  const u = [nq[2][0] - nq[0][0], nq[2][1] - nq[0][1], nq[2][2] - nq[0][2]];
  const v = [nq[3][0] - nq[1][0], nq[3][1] - nq[1][1], nq[3][2] - nq[1][2]];
  const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const len = Math.hypot(...normal) || 1, front = surfDot(normal, cam.V) >= 0;
  const lit = Math.abs(surfDot(normal, cam.light)) / len;
  el("polygon", {points: surfPts(pts), class: `surf-face ${front ? "surf-f" : "surf-b"}${Math.round(9 * lit)}`}, g);

  // Edges lying on grid lines: 0 bottom (y = y_j), 1 right (x = x_{i+1}), 2 top (y = y_{j+1}), 3 left (x = x_i).
  const sides = [[j % every === 0, "y", grid.ys[j]], [(i + 1) % every === 0, "x", grid.xs[i + 1]],
    [(j + 1) % every === 0, "y", grid.ys[j + 1]], [i % every === 0, "x", grid.xs[i]]];
  sides.forEach(([on, axis, value], k) => {
    if (!on) return;
    // Both cells sharing an edge draw it from the same end with the same seed, so the two strokes coincide.
    const [a, b] = k < 2 ? [pts[k], pts[k + 1]] : [pts[(k + 1) % 4], pts[k]], tone = scene.gridClass?.(axis, value) || "surf-grid";
    const d = `M${a[0].toFixed(1)},${a[1].toFixed(1)} L${b[0].toFixed(1)},${b[1].toFixed(1)}`;
    const id = k === 0 || k === 3 ? `${i},${j},${k}` : k === 1 ? `${i + 1},${j},3` : `${i},${j + 1},0`;
    surfStroke(scene.svg, g, d, {key: `surf-e${id}`, width: tone === "surf-grid" ? 0.8 : 2.2, tone, roughness: 0.4}, light);
  });

  const lines = (c, attrs) => {
    for (const [a, b] of surfCellLevel(q, c)) {
      const [pa, pb] = [P([a[0], a[1], c]), P([b[0], b[1], c])];
      el("line", {x1: pa[0].toFixed(1), y1: pa[1].toFixed(1), x2: pb[0].toFixed(1), y2: pb[1].toFixed(1), ...attrs}, g);
    }
  };
  for (const lv of scene.levels) lines(lv.c, {class: lv.cls ? `surf-level ${lv.cls}` : "surf-level", ...(lv.color && {style: `stroke: ${lv.color}`})});
  if (scene.section != null) lines(scene.section, {class: "surf-section"});
  // A cut on the edge between two cells is drawn by both, so the later one does not cover half of its stroke.
  for (const cut of scene.cuts) {
    const along = cut.axis === "x" ? grid.xs : grid.ys, k = cut.axis === "x" ? i : j, eps = 1e-9;
    if (cut.value < along[k] - eps || cut.value > along[k + 1] + eps) continue;
    const [a, b] = cut.axis === "x" ? [grid.ys[j], grid.ys[j + 1]] : [grid.xs[i], grid.xs[i + 1]];
    const pts = [0, 1, 2, 3].map(s => a + (b - a) * s / 3).map(t => {
      const [x, y] = cut.axis === "x" ? [cut.value, t] : [t, cut.value];
      return P([x, y, scene.f(x, y)]);
    });
    el("polyline", {points: surfPts(pts), class: `surf-cut ${cut.cls}`}, g);
  }
}

// The floor of the box under the surface: the domain outline at the bottom of the z range.
function surfFloor(scene, cam, g, light) {
  const {x: [x0, x1], y: [y0, y1], z: [z0]} = scene, P = cam.project;
  const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => P([x, y, z0]));
  surfStroke(scene.svg, g, `M${c.map(p => `${p[0]},${p[1]}`).join(" L")} Z`, {key: "surf-floor", width: 1, tone: "ink-3", dash: [5, 5], roughness: 0.4}, light);
}

// Ticks of x and y along the two floor edges nearest to the viewer, an arrow for the positive direction of each,
// and the z axis on the leftmost floor corner, where the surface cannot hide it.
function surfAxes(scene, cam, g, light) {
  const {x: [x0, x1], y: [y0, y1], z: [z0, z1]} = scene, P = cam.project, svg = scene.svg;
  const mid = P([(x0 + x1) / 2, (y0 + y1) / 2, z0]);
  // Of two parallel edges take the lower one on screen; when they are level, the one to the left.
  const pick = (pa, pb) => Math.abs(pa[1] - pb[1]) > 1 ? pa[1] > pb[1] : pa[0] <= pb[0];
  const yEdge = pick(P([0, y0, z0]), P([0, y1, z0])) ? y0 : y1;
  const xEdge = pick(P([x0, 0, z0]), P([x1, 0, z0])) ? x0 : x1;
  const ax = el("g", {class: "surf-axis"}, g);

  const edgeAxis = (name, ticksOf, at, end, beyond) => {
    const em = P(at((ticksOf[0] + ticksOf[ticksOf.length - 1]) / 2));
    let ox = em[0] - mid[0], oy = em[1] - mid[1];
    const ol = Math.hypot(ox, oy);
    [ox, oy] = ol > 4 ? [ox / ol, oy / ol] : [0, 1];
    for (const t of ticksOf) {
      const p = P(at(t));
      el("line", {x1: p[0], y1: p[1], x2: p[0] + 5 * ox, y2: p[1] + 5 * oy, class: "axisline"}, ax);
      text(ax, p[0] + 17 * ox, p[1] + 17 * oy + 4, plotTick(t), {"text-anchor": "middle", class: "tick"});
    }
    // The edge goes on past the domain as an arrow pointing to growing values.
    const a = P(at(end)), b = P(at(beyond));
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 8) return;
    const dx = (b[0] - a[0]) / len, dy = (b[1] - a[1]) / len;
    surfStroke(svg, ax, `M${a[0]},${a[1]} L${b[0]},${b[1]}`, {key: `surf-${name}`, width: 1.3, tone: "ink-2", roughness: 0.4}, light);
    const wing = s => [b[0] - 9 * dx + s * 5 * dy, b[1] - 9 * dy - s * 5 * dx];
    const [l, r] = [wing(1), wing(-1)];
    surfStroke(svg, ax, `M${l[0]},${l[1]} L${b[0]},${b[1]} L${r[0]},${r[1]}`, {key: `surf-${name}-h`, width: 1.3, tone: "ink-2", roughness: 0.3}, light);
    const label = scene.names[name];
    surfMath(ax, b[0] + 12 * dx + 6 * ox, b[1] + 12 * dy + 6 * oy + 5, label, label, "middle", 16);
  };
  const dx = 0.12 * (x1 - x0), dy = 0.12 * (y1 - y0);
  edgeAxis("x", scene.xTicks, t => [t, yEdge, z0], x1, x1 + dx);
  edgeAxis("y", scene.yTicks, t => [xEdge, t, z0], y1, y1 + dy);

  const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => [x, y, P([x, y, z0])]);
  const [cx, cy] = corners.reduce((a, b) => (b[2][0] < a[2][0] - 0.5 || (Math.abs(b[2][0] - a[2][0]) <= 0.5 && b[2][1] > a[2][1]) ? b : a));
  const bottom = P([cx, cy, z0]), top = P([cx, cy, z1]);
  if (bottom[1] - top[1] < 20) return;
  surfStroke(svg, ax, `M${bottom[0]},${bottom[1]} L${top[0]},${top[1] - 16}`, {key: "surf-z", width: 1.3, tone: "ink-2", roughness: 0.4}, light);
  surfStroke(svg, ax, `M${top[0] - 5},${top[1] - 7} L${top[0]},${top[1] - 16} L${top[0] + 5},${top[1] - 7}`, {key: "surf-z-h", width: 1.3, tone: "ink-2", roughness: 0.3}, light);
  surfMath(ax, top[0] + 9, top[1] - 12, scene.names.z, scene.names.z, "start", 16);
  // Seen from straight above the z axis shrinks to a point; its ticks are left out once they would crowd.
  const zStep = scene.zTicks.length > 1 ? Math.abs(P([cx, cy, scene.zTicks[1]])[1] - P([cx, cy, scene.zTicks[0]])[1]) : 99;
  if (zStep >= 14) for (const t of scene.zTicks) {
    const p = P([cx, cy, t]);
    el("line", {x1: p[0] - 5, y1: p[1], x2: p[0], y2: p[1], class: "axisline"}, ax);
    text(ax, p[0] - 8, p[1] + 4, scene.zTick(t), {"text-anchor": "end", class: "tick"});
  }
}

// ---- Interaction ----

// Dragging over target turns the view: horizontal motion changes the azimuth, vertical the elevation. Frames during
// the drag are drawn light; the full hand-drawn render comes when the button is released.
function surfRotate(view, target, redraw) {
  let drag = null, frame = 0;
  target.style.touchAction = "none";
  target.addEventListener("pointerdown", ev => {
    drag = {x: ev.clientX, y: ev.clientY, az: view.az, el: view.el};
    target.setPointerCapture(ev.pointerId);
    target.classList.add("surf-dragging");
  });
  target.addEventListener("pointermove", ev => {
    if (!drag) return;
    view.az = drag.az + (ev.clientX - drag.x) * 0.5;
    view.el = Math.min(90, Math.max(0, drag.el + (ev.clientY - drag.y) * 0.4));
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; redraw(true); });
  });
  const end = () => {
    if (!drag) return;
    drag = null;
    cancelAnimationFrame(frame); frame = 0;
    target.classList.remove("surf-dragging");
    redraw(false);
  };
  target.addEventListener("pointerup", end);
  target.addEventListener("pointercancel", end);
}

// Puts the shared view back to where the scene started.
function surfHome(scene) {
  Object.assign(scene.view, scene.home);
}
