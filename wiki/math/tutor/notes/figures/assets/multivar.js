// Figures of the multivariable functions note. Relies on figures.js, plot.js and surface.js; every name here
// starts with fv/FV.

const FV_W = 760;
// A number for TeX with a decimal comma; values that round to zero are shown as a plain 0, never as −0,00.
const fvTex = (v, d = 2) => `{${fmt(Math.abs(v) < 0.5 * 10 ** -d ? 0 : v, d).replace(",", "{,}").replace("−", "-")}}`;
const fvNum = (v, d = 2) => fmt(Math.abs(v) < 0.5 * 10 ** -d ? 0 : v, d);
// A step of the sequential scale from s1 (low levels) to s2 (high levels).
const fvRamp = t => `color-mix(in srgb, var(--s2-stroke) ${Math.round(100 * t)}%, var(--s1-stroke))`;

// The svg keeps fixed layers: redrawing one layer leaves the others, and the drag areas on top, in place.
function fvLayers(svg, w, h, names) {
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  return Object.fromEntries(names.map(name => [name, el("g", {}, svg)]));
}
const fvClear = g => { g.replaceChildren(); return g; };

// Level lines of a sampled grid on a plane, each level in its own color; returns the polylines by level.
function fvMapLevels(svg, g, P, grid, levels, key) {
  for (const lv of levels) {
    const lg = el("g", {style: `color: ${lv.color}`}, g);
    surfContour(grid, lv.c).forEach((line, k) => {
      if (line.length > 1) sketchLine(svg, lg, line.map(P.P), {key: `${key}-${lv.c}-${k}`, cls: "", width: lv.width || 1.6});
    });
  }
}

// A straight arrow with one head, in the color of tone.
function fvArrow(svg, g, [ax, ay], [bx, by], {key, tone = "ink", width = 2, head = 10}) {
  const len = Math.hypot(bx - ax, by - ay);
  if (len < 2) return;
  const ux = (bx - ax) / len, uy = (by - ay) / len, h = Math.min(head, len * 0.6);
  sketch(svg, g, `M${ax},${ay} L${bx},${by}`, {key, tone, width, roughness: 0.4});
  const wing = s => [bx - h * ux + s * 0.55 * h * uy, by - h * uy - s * 0.55 * h * ux];
  const [l, r] = [wing(1), wing(-1)];
  sketch(svg, g, `M${l[0]},${l[1]} L${bx},${by} L${r[0]},${r[1]}`, {key: `${key}-h`, tone, width, roughness: 0.3});
}

// A TeX label centred on the first candidate place where it fits inside the plot box of P and clears the boxes
// in taken ([x0, y0, x1, y1], the placed label is added). A candidate is a function of the label's width and height
// that returns its centre.
function fvPlaceLabel(g, P, tex, plain, cls, size, candidates, taken = []) {
  const node = mathLabel(el("g", {class: `${cls} halo`}, g), 0, 0, tex, plain, "start", size);
  const isText = node.tagName === "text";
  const w = isText ? node.getComputedTextLength() : Number(node.getAttribute("width")), h = isText ? size : Number(node.getAttribute("height"));
  const centres = candidates.map(c => c(w, h));
  const box = ([cx, cy]) => [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
  const clear = b => taken.every(t => b[2] < t[0] || b[0] > t[2] || b[3] < t[1] || b[1] > t[3]);
  const inside = ([x0, y0, x1, y1]) => x0 >= P.bx + 3 && x1 <= P.bx + P.bw - 3 && y0 >= P.by + 3 && y1 <= P.by + P.bh - 3;
  const [cx, cy] = centres.find(c => inside(box(c)) && clear(box(c))) || centres.find(c => inside(box(c))) || centres[0];
  taken.push(box([cx, cy]));
  node.setAttribute("x", cx - w / 2);
  node.setAttribute("y", isText ? cy + h / 3 : cy - h / 2);
  return node;
}

// ======== Surface and level lines: the bowl x² + 2y² and the saddle x² − 2y² ========

const FV_SURF = {
  bowl: {
    f: (x, y) => x * x + 2 * y * y, z: [0, 27], zTicks: [9, 18, 27], C: [0, 18, 6],
    levels: [1, 3, 6, 10, 15],
    // Labels sit where each ellipse crosses the ray at 60° of its parameter, clear of the axes.
    labelAt: c => [Math.sqrt(c) * 0.5, Math.sqrt(c / 2) * 0.866],
  },
  saddle: {
    f: (x, y) => x * x - 2 * y * y, z: [-18, 9], zTicks: [-9, 0, 9], C: [-16, 8, 2],
    levels: [-12, -6, -2, 0, 2, 6],
    labelAt: c => c > 0 ? [Math.sqrt(c + 2 * 0.64), -0.8] : [-1.15, Math.sqrt((1.3225 - c) / 2)],
  },
};
const fvS = {tab: "bowl", C: 6, Cof: {bowl: 6, saddle: 2}, view: {az: -32, el: 36}};
let fvSL = null;  // layers and scenes, made once in fvSetupSurfaces

function fvSetupSurfaces() {
  const svg = document.getElementById("fv-surfaces");
  const layers = fvLayers(svg, FV_W, 440, ["three", "labels", "map"]);
  const drag = el("rect", {x: 0, y: 30, width: 455, height: 410, class: "surf-drag"}, svg);
  const scenes = {}, grids = {};
  for (const [name, cfg] of Object.entries(FV_SURF)) {
    const levels = cfg.levels.map((c, k) => ({c, color: c === 0 && name === "saddle" ? "var(--ink)" : fvRamp(k / (cfg.levels.length - 1))}));
    scenes[name] = surfScene({svg, f: cfg.f, box: [0, 36, 455, 384], scale: 116, lift: 0, x: [-3, 3], y: [-3, 3], z: cfg.z, height: 1.05,
      n: 36, every: 3, view: fvS.view, levels, xTicks: [-2, 0, 2], yTicks: [-2, 0, 2], zTicks: cfg.zTicks});
    grids[name] = surfSample(cfg.f, [-3, 3], [-3, 3], 150);
  }
  fvSL = {svg, layers, scenes, grids};
  const slider = document.getElementById("fv-s-c");
  plotSlider("fv-s-c", fvS, "C", v => fmt(v, 1), () => { fvS.Cof[fvS.tab] = fvS.C; fvDrawSurfaces(); });
  const retune = () => {
    const [lo, hi] = FV_SURF[fvS.tab].C;
    Object.assign(slider, {min: lo, max: hi});
    slider.value = fvS.Cof[fvS.tab];
    slider.dispatchEvent(new Event("input"));
  };
  tabs("fv-s-tabs", {bowl: "чаша  x² + 2y²", saddle: "седло  x² − 2y²"}, fvS, "tab", retune);
  retune();
  document.getElementById("fv-s-reset").addEventListener("click", () => { surfHome(scenes.bowl); fvDraw3D(false); });
  surfRotate(fvS.view, drag, light => fvDraw3D(light));
}

// For screenshots and the console: turn the view to the given azimuth and elevation in degrees.
function fvSurfacesView(az, el) { Object.assign(fvS.view, {az, el}); fvDraw3D(false); }

function fvDrawSurfaces() {
  if (!fvSL) return;
  fvDraw3D(false);
  fvDraw3DLabels();
  fvDrawLevelMap();
}

function fvDraw3D(light) {
  const g = fvClear(fvSL.layers.three), scene = fvSL.scenes[fvS.tab];
  scene.section = fvS.C;
  // At C = 0 the section of the bowl shrinks to its bottom point.
  scene.marks = fvS.tab === "bowl" && fvS.C < 0.05 ? [{at: [0, 0, 0], cls: "accent"}] : [];
  surfDraw(scene, g, {light});
}

// Title, legend and hint of the 3D panel; they do not move with the view, so a drag does not redraw them.
function fvDraw3DLabels() {
  const g = fvClear(fvSL.layers.labels);
  richNote(el("g", {class: "ink"}, g), 16, 20, ["поверхность", {tex: "z = f(x, y)", plain: "z = f(x, y)"}]);
  // Legend of the plane: a translucent swatch crossed by the bold section line.
  el("rect", {x: 226, y: 8, width: 30, height: 16, class: "surf-plane"}, g);
  el("line", {x1: 226, y1: 16, x2: 256, y2: 16, class: "surf-section"}, g);
  richNote(el("g", {class: "ink"}, g), 264, 21, ["плоскость", {tex: "z = C", plain: "z = C"}, "и сечение"], {cls: "tick"});
  text(g, 16, 42, "перетащите мышью, чтобы повернуть", {class: "tick"});
}

function fvDrawLevelMap() {
  const {layers, grids, svg} = fvSL, g = fvClear(layers.map), cfg = FV_SURF[fvS.tab], scene = fvSL.scenes[fvS.tab];
  const P = plotPlane({x: [-3, 3], y: [-3, 3], box: [482, 54, 252, 252]});
  richNote(el("g", {class: "ink"}, g), 482, 20, ["линии уровня", {tex: "f(x, y) = C", plain: "f(x, y) = C"}]);
  sketch(svg, g, `M${P.bx},${P.by} H${P.bx + P.bw} V${P.by + P.bh} H${P.bx} Z`, {key: "fv-map-frame", width: 1, tone: "ink-3", dash: [5, 5], roughness: 0.4});
  plotAxes(svg, g, P, {key: "fv-map-axes", xTicks: [-2, -1, 1, 2], yTicks: [-2, -1, 1, 2]});
  fvMapLevels(svg, g, P, grids[fvS.tab], scene.levels.map(lv => ({...lv, width: lv.c === 0 ? 2.4 : 1.6})), `fv-map-${fvS.tab}`);

  // The chosen level C, bold; for the bowl at C = 0 it shrinks to the bottom point.
  const sel = el("g", {class: "accent"}, g);
  const lines = surfContour(grids[fvS.tab], fvS.C);
  lines.forEach((line, k) => line.length > 1 && sketchLine(svg, sel, line.map(P.P), {key: `fv-map-sel-${k}`, cls: "", width: 3.6}));
  if (fvS.tab === "bowl" && fvS.C < 0.05) sketchDot(svg, sel, P.P([0, 0]), {key: "fv-map-sel-dot", cls: "dot accent", size: 10});

  const labels = el("g", {class: "halo"}, g);
  for (const lv of scene.levels) {
    if (lv.c === 0) continue;
    const [x, y] = cfg.labelAt(lv.c);
    text(labels, P.X(x), P.Y(y) + 4, plotTick(lv.c), {"text-anchor": "middle", class: "note", style: `fill: ${lv.color}; font-size: 14px`});
  }
  if (fvS.tab === "saddle") {
    const zero = el("g", {class: "ink halo"}, g);
    // Along the line y = x/√2, in the gap between the levels −2 and 2.
    const angle = -Math.atan(P.bh / P.bw / Math.SQRT2) / SURF_DEG, at = [P.X(1.62), P.Y(1.62 / Math.SQRT2)];
    mathLabel(el("g", {transform: `rotate(${angle} ${at[0]} ${at[1]})`}, zero), at[0], at[1] - 7, "C = 0{:}\\ y = \\pm x/\\sqrt{2}", "C = 0: y = ±x/√2", "middle", 14);
  }
  text(g, P.bx + P.bw / 2, P.by + P.bh + 42, "цифры на линиях — значения C", {"text-anchor": "middle", class: "tick"});
}

// ======== Gradient and the derivative along a direction on the level map of x² + 2y² ========

const FV_G = {f: (x, y) => x * x + 2 * y * y, grad: (x, y) => [2 * x, 4 * y], k: 0.2, levels: [0.5, 1.5, 3, 5, 7.5, 10.5, 14]};
const fvG = {x: 1, y: 1, phi: 35};
let fvGL = null;

function fvSetupGradient() {
  const svg = document.getElementById("fv-gradient");
  const layers = fvLayers(svg, FV_W, 436, ["map", "panel"]);
  const P = plotPlane({x: [-3, 3], y: [-3, 3], box: [30, 18, 400, 400]});
  // Handles stay in place between redraws, so a drag keeps its pointer.
  const handle = cls => el("circle", {r: 15, class: `fv-handle ${cls}`}, svg);
  fvGL = {svg, layers, P, grid: surfSample(FV_G.f, [-3, 3], [-3, 3], 120), hM: handle("fv-handle-m"), hN: handle("fv-handle-n")};
  const sliders = {x: plotSlider("fv-g-x", fvG, "x", v => fmt(v, 1), fvDrawGradient),
    y: plotSlider("fv-g-y", fvG, "y", v => fmt(v, 1), fvDrawGradient),
    phi: plotSlider("fv-g-phi", fvG, "phi", v => `${Math.round(v)}°`.replace("-", "−"), fvDrawGradient)};
  const set = (id, v) => { sliders[id].value = v; sliders[id].dispatchEvent(new Event("input")); };
  const drag = (node, move) => {
    node.addEventListener("pointerdown", ev => { node.setPointerCapture(ev.pointerId); ev.preventDefault(); });
    node.addEventListener("pointermove", ev => {
      if (!node.hasPointerCapture(ev.pointerId)) return;
      const p = svgPoint(svg, ev);
      move(P.inv([p.x, p.y]));
    });
  };
  drag(fvGL.hM, ([x, y]) => {
    const snap = v => Math.round(Math.min(1.5, Math.max(-1.5, v)) * 10) / 10;
    set("x", snap(x)); set("y", snap(y));
  });
  drag(fvGL.hN, ([x, y]) => {
    const [gx, gy] = FV_G.grad(fvG.x, fvG.y), base = Math.hypot(gx, gy) > 1e-9 ? Math.atan2(gy, gx) : 0;
    let phi = (Math.atan2(y - fvG.y, x - fvG.x) - base) / SURF_DEG;
    phi = ((phi + 540) % 360) - 180;
    set("phi", Math.round(phi));
  });
}

function fvDrawGradient() {
  if (!fvGL) return;
  const {svg, layers, P} = fvGL, g = fvClear(layers.map);
  const {x, y, phi} = fvG, [gx, gy] = FV_G.grad(x, y), glen = Math.hypot(gx, gy), k = FV_G.k;
  const flat = glen < 1e-9;
  const base = flat ? 0 : Math.atan2(gy, gx), dir = base + phi * SURF_DEG;
  const n = [Math.cos(dir), Math.sin(dir)], cosPhi = Math.cos(phi * SURF_DEG), dl = glen * cosPhi;
  const M = P.P([x, y]), toPx = ([u, v]) => [P.X(x + u), P.Y(y + v)];

  sketch(svg, g, `M${P.bx},${P.by} H${P.bx + P.bw} V${P.by + P.bh} H${P.bx} Z`, {key: "fv-g-frame", width: 1, tone: "ink-3", dash: [5, 5], roughness: 0.4});
  plotAxes(svg, g, P, {key: "fv-g-axes", xTicks: [-2, -1, 1, 2], yTicks: [-2, -1, 1, 2]});
  fvMapLevels(svg, g, P, fvGL.grid, FV_G.levels.map(c => ({c, color: "var(--s4-stroke)", width: 1.3})), "fv-g-lv");
  // The level line through M, a little darker, and its tangent at M.
  const fM = FV_G.f(x, y);
  if (fM > 1e-6) fvMapLevels(svg, g, P, fvGL.grid, [{c: fM, color: "var(--ink-2)", width: 2}], "fv-g-lvm");
  const taken = [];
  if (!flat) {
    // The tangent, with its name written along it on the side away from the gradient, upright.
    const t = [-gy / glen, gx / glen], a = toPx([-1.25 * t[0], -1.25 * t[1]]), b = toPx([1.25 * t[0], 1.25 * t[1]]);
    sketch(svg, g, `M${a[0]},${a[1]} L${b[0]},${b[1]}`, {key: "fv-g-tan", width: 1.6, tone: "ink-2", dash: [6, 5], roughness: 0.3});
    const Npx = toPx(n), far = Math.hypot(a[0] - Npx[0], a[1] - Npx[1]) > Math.hypot(b[0] - Npx[0], b[1] - Npx[1]) ? a : b;
    const c = [M[0] + 0.62 * (far[0] - M[0]) - 10 * gx / glen, M[1] + 0.62 * (far[1] - M[1]) + 10 * gy / glen];
    let angle = Math.atan2(far[1] - M[1], far[0] - M[0]) / SURF_DEG;
    if (angle > 90) angle -= 180; else if (angle < -90) angle += 180;
    text(el("g", {class: "halo", transform: `rotate(${angle} ${c[0]} ${c[1]})`}, g), c[0], c[1] + 4, "касательная", {"text-anchor": "middle", class: "tick"});
    const ca = Math.abs(Math.cos(angle * SURF_DEG)), sa = Math.abs(Math.sin(angle * SURF_DEG)), hw = (72 * ca + 12 * sa) / 2, hh = (72 * sa + 12 * ca) / 2;
    taken.push([c[0] - hw, c[1] - hh, c[0] + hw, c[1] + hh]);
  }

  // Projection of the gradient on n: a green band along the line of n from M to the foot, with a dashed drop.
  const G = toPx([k * gx, k * gy]), foot = toPx([k * dl * n[0], k * dl * n[1]]), N = toPx(n);
  const bandPx = flat ? 0 : Math.abs(k * dl) * P.bw / 6;
  if (!flat) {
    el("line", {x1: G[0], y1: G[1], x2: foot[0], y2: foot[1], class: "guide"}, g);
    if (bandPx > 3) el("line", {x1: M[0], y1: M[1], x2: foot[0], y2: foot[1], class: "fv-proj"}, g);
  }
  // Angle φ from the gradient to n.
  if (!flat && Math.abs(phi) >= 1) {
    const r = 30, steps = Math.max(2, Math.ceil(Math.abs(phi) / 6));
    const arc = Array.from({length: steps + 1}, (_, i) => base + phi * SURF_DEG * i / steps).map(t => `${M[0] + r * Math.cos(t)},${M[1] - r * Math.sin(t)}`);
    sketch(svg, g, `M${arc.join(" L")}`, {key: "fv-g-arc", width: 1.4, tone: "ink", roughness: 0.3});
    if (Math.abs(phi) >= 14) {
      const mid = base + phi * SURF_DEG / 2;
      mathLabel(el("g", {class: "ink halo"}, g), M[0] + (r + 13) * Math.cos(mid), M[1] - (r + 13) * Math.sin(mid) + 5, "\\varphi", "φ", "middle", 16);
    }
  }
  // n goes first, so a short gradient stays visible on top of it when the two nearly coincide.
  fvArrow(svg, el("g", {}, g), M, N, {key: "fv-g-n", tone: "s2", width: 2.2});
  if (!flat) fvArrow(svg, el("g", {}, g), M, G, {key: "fv-g-grad", tone: "s1", width: 2.6});
  el("circle", {cx: N[0], cy: N[1], r: 6, class: "hollow s2"}, g);
  sketchDot(svg, g, M, {key: "fv-g-m", cls: "dot ink", size: 10});

  // Labels go to the first of their candidate places that stays inside the map: past the tip of an arrow, else
  // beside it.
  const near = (p, [ux, uy], d) => (w, h) => [p[0] + ux * (d + Math.abs(ux) * w / 2 + Math.abs(uy) * h / 2), p[1] + uy * (d + Math.abs(ux) * w / 2 + Math.abs(uy) * h / 2)];
  const around = (p, u, d) => [near(p, u, d), near(p, [-u[1], u[0]], d), near(p, [u[1], -u[0]], d)];
  const screen = ([u, v]) => { const l = Math.hypot(u, v) || 1; return [u / l, -v / l]; };
  // When the arrows nearly coincide, each label goes to its own side instead of past the tip.
  const close = Math.abs(phi) < 25, ccw = phi >= 0 ? 1 : -1, gs = screen([gx, gy]), ns = screen(n);
  const side = (u, sgn) => [sgn * u[1], -sgn * u[0]];  // screen perpendicular: +1 turns counterclockwise in math
  const gradAt = close ? [near(G, side(gs, -ccw), 8), ...around(G, gs, 8)] : around(G, gs, 8);
  const nAt = close ? [near(N, side(ns, ccw), 9), ...around(N, ns, 9)] : around(N, ns, 9);
  if (!flat) fvPlaceLabel(g, P, "\\operatorname{grad} f", "grad f", "s1", 17, gradAt, taken);
  fvPlaceLabel(g, P, "\\mathbf{n}", "n", "s2", 17, nAt, taken);
  if (bandPx > 24) {
    // Beside the middle of the band, preferably on the side away from the gradient.
    const mid = [(M[0] + foot[0]) / 2, (M[1] + foot[1]) / 2], s = Math.sin(phi * SURF_DEG) >= 0 ? 1 : -1, u = screen(n);
    fvPlaceLabel(g, P, "\\tfrac{\\partial f}{\\partial \\mathbf{l}}", "∂f/∂l", "s3", 17, [near(mid, [u[1] * s, -u[0] * s], 8), near(mid, [-u[1] * s, u[0] * s], 8)], taken);
  }
  // M is named on the side farthest from the arrows, the angle arc and the tangent.
  const busy = [dir, ...(flat ? [] : [base, base + Math.PI / 2, base - Math.PI / 2, ...[0.25, 0.5, 0.75].map(q => base + q * phi * SURF_DEG)])];
  const gap = t => Math.min(...busy.map(u => Math.abs(Math.atan2(Math.sin(t - u), Math.cos(t - u)))));
  const order = Array.from({length: 16}, (_, i) => i * Math.PI / 8).sort((a, b) => gap(b) - gap(a));
  fvPlaceLabel(g, P, "M", "M", "ink", 16, order.map(t => near(M, [Math.cos(t), -Math.sin(t)], 9)), taken);

  fvGL.hM.setAttribute("cx", M[0]); fvGL.hM.setAttribute("cy", M[1]);
  fvGL.hN.setAttribute("cx", N[0]); fvGL.hN.setAttribute("cy", N[1]);
  fvDrawGradientPanel(flat, glen, cosPhi, dl);
}

function fvDrawGradientPanel(flat, glen, cosPhi, dl) {
  const {svg} = fvGL, g = fvClear(fvGL.layers.panel), {x, y, phi} = fvG, [gx, gy] = FV_G.grad(x, y), px = 470;
  const line = (cls, yy, tex, plain) => richNote(el("g", {class: cls}, g), px, yy, [{tex, plain}]);
  line("s1", 34, `\\operatorname{grad} f = (2x;\\ 4y) = (${fvTex(gx, 1)};\\ ${fvTex(gy, 1)})`, "grad f");
  line("s1", 72, `|\\operatorname{grad} f| = ${fvTex(glen)}`, "|grad f|");
  if (flat) richNote(el("g", {class: "ink"}, g), px, 110, [{tex: "\\varphi", plain: "φ"}, "не определён:", {tex: "\\operatorname{grad} f = 0", plain: "grad f = 0"}]);
  else line("ink", 110, `\\varphi = ${Math.round(phi)}^\\circ, \\quad \\cos \\varphi = ${fvTex(cosPhi)}`, "φ");
  line("s3", 160, `\\frac{\\partial f}{\\partial \\mathbf{l}} = |\\operatorname{grad} f| \\cos \\varphi = ${fvTex(flat ? 0 : dl)}`, "∂f/∂l");

  // ∂f/∂l against the angle: a cosine of amplitude |grad f| with the current angle on it.
  const Q = plotPlane({x: [-180, 180], y: [-7.5, 7.5], box: [490, 226, 236, 170]});
  plotCurve(svg, g, Q, v => (flat ? 0 : glen) * Math.cos(v * SURF_DEG), {cls: "s3", key: "fv-g-cos", width: 2.2});
  plotAxes(svg, el("g", {class: "halo"}, g), Q, {key: "fv-g-mini", xTicks: [-180, -90, 90, 180], yTicks: [], xLabel: "\\varphi", yLabel: "\\tfrac{\\partial f}{\\partial \\mathbf{l}}", tickText: v => `${v}°`.replace("-", "−")});
  if (!flat) {
    el("line", {x1: Q.X(-180), x2: Q.X(180), y1: Q.Y(glen), y2: Q.Y(glen), class: "guide"}, g);
    text(el("g", {class: "halo"}, g), Q.X(-176), Q.Y(glen) - 6, "|grad f|", {class: "tick"});
  }
  text(g, px, 430, "стрелка grad f на карте укорочена в 5 раз", {class: "tick"});
  const pv = flat ? 0 : dl;
  el("line", {x1: Q.X(phi), x2: Q.X(phi), y1: Q.Y(0), y2: Q.Y(pv), class: "guide"}, g);
  plotPoint(svg, g, Q, [phi, pv], {cls: "s3", key: "fv-g-run"});
}

// ======== Stationary points of x y e^(−x² − y²): two maxima, two minima and a saddle ========

const FV_E = {
  f: (x, y) => x * y * Math.exp(-x * x - y * y),
  fx: (x, y) => (1 - 2 * x * x) * y * Math.exp(-x * x - y * y),
  fy: (x, y) => (1 - 2 * y * y) * x * Math.exp(-x * x - y * y),
  levels: [0.03, 0.08, 0.13, 0.17],
};
const FV_E_R = Math.SQRT1_2, FV_E_TOP = 1 / (2 * Math.E);
const FV_E_POINTS = [
  {at: [FV_E_R, FV_E_R], cls: "s3", kind: "max"}, {at: [-FV_E_R, -FV_E_R], cls: "s3", kind: "max"},
  {at: [FV_E_R, -FV_E_R], cls: "s2", kind: "min"}, {at: [-FV_E_R, FV_E_R], cls: "s2", kind: "min"},
  {at: [0, 0], cls: "s4", kind: "saddle"},
];
const fvE = {view: {az: -38, el: 54}};
let fvEL = null;

function fvSetupExtrema() {
  const svg = document.getElementById("fv-extrema");
  const layers = fvLayers(svg, FV_W, 440, ["three", "labels", "map", "hover"]);
  const drag = el("rect", {x: 0, y: 30, width: 455, height: 410, class: "surf-drag"}, svg);
  const P = plotPlane({x: [-2, 2], y: [-2, 2], box: [482, 54, 252, 252]});
  const hit = el("rect", {x: P.bx, y: P.by, width: P.bw, height: P.bh, class: "hit-area"}, svg);
  const levels = [...FV_E.levels.map(c => ({c, cls: "s3"})), ...FV_E.levels.map(c => ({c: -c, cls: "s2"}))];
  const scene = surfScene({svg, f: FV_E.f, box: [0, 36, 455, 384], scale: 116, x: [-2, 2], y: [-2, 2], z: [-0.2, 0.2], height: 1.15,
    n: 40, every: 4, view: fvE.view, levels, xTicks: [-1, 0, 1], yTicks: [-1, 0, 1], zTicks: [-0.1, 0, 0.1, 0.2], zTick: v => fmt(v, 1),
    gridClass: (axis, value) => Math.abs(value) < 1e-9 ? "surf-zero" : null,
    marks: FV_E_POINTS.map(p => ({at: [...p.at, FV_E.f(...p.at)], cls: p.cls}))});
  fvEL = {svg, layers, P, scene, levels, grid: surfSample(FV_E.f, [-2, 2], [-2, 2], 160)};
  document.getElementById("fv-e-reset").addEventListener("click", () => { surfHome(scene); fvDrawExtrema3D(false); });
  surfRotate(fvE.view, drag, light => fvDrawExtrema3D(light));
  hit.addEventListener("mousemove", ev => { const p = svgPoint(svg, ev); fvExtremaHover(...P.inv([p.x, p.y]), ev); });
  hit.addEventListener("mouseleave", () => { fvClear(layers.hover); hideTip(); });
}

// For screenshots and the console: turn the view to the given azimuth and elevation in degrees.
function fvExtremaView(az, el) { Object.assign(fvE.view, {az, el}); fvDrawExtrema3D(false); }

function fvDrawExtrema() {
  if (!fvEL) return;
  fvDrawExtrema3D(false);
  fvDrawExtremaLabels();
  fvDrawExtremaMap();
}

function fvDrawExtrema3D(light) {
  const g = fvClear(fvEL.layers.three), cam = surfDraw(fvEL.scene, g, {light});
  // Names of the stationary points, on top of the surface. Extrema are named outwards from the saddle on screen,
  // the saddle in the widest gap between those four directions.
  const names = el("g", {class: "halo"}, g), O = cam.project([0, 0, 0]);
  const spots = FV_E_POINTS.map(p => ({p, s: cam.project([...p.at, FV_E.f(...p.at)])}));
  const dirs = spots.filter(q => q.p.kind !== "saddle").map(q => Math.atan2(q.s[1] - O[1], q.s[0] - O[0]));
  const gap = t => Math.min(...dirs.map(u => Math.abs(Math.atan2(Math.sin(t - u), Math.cos(t - u)))));
  const free = Array.from({length: 24}, (_, i) => i * Math.PI / 12).reduce((a, t) => gap(t) > gap(a) ? t : a);
  // Each label takes the free direction closest to its preferred one; the dots and earlier labels are kept clear.
  const boxes = spots.map(({s: [x, y]}) => [x - 7, y - 7, x + 7, y + 7]);
  const overlaps = b => boxes.some(t => !(b[2] < t[0] || b[0] > t[2] || b[3] < t[1] || b[1] > t[3]));
  for (const {p, s: [sx, sy]} of [...spots.filter(q => q.p.kind !== "saddle"), spots.find(q => q.p.kind === "saddle")]) {
    const lg = el("g", {class: p.cls === "s4" ? "ink-2" : p.cls}, names);
    const node = p.kind === "max" ? surfMath(lg, 0, 0, "\\max\\ \\tfrac{1}{2e}", "max 1/(2e)", "start", 15)
      : p.kind === "min" ? surfMath(lg, 0, 0, "\\min\\ {-\\tfrac{1}{2e}}", "min −1/(2e)", "start", 15)
      : text(lg, 0, 0, "седло", {class: "note", style: "fill: currentColor"});
    const isText = node.tagName === "text";
    const w = isText ? node.getComputedTextLength() : Number(node.getAttribute("width")), h = isText ? 14 : Number(node.getAttribute("height"));
    const want = p.kind === "saddle" ? free : Math.atan2(sy - O[1], sx - O[0]) || -Math.PI / 2;
    const turn = t => Math.abs(Math.atan2(Math.sin(t - want), Math.cos(t - want)));
    const place = t => {
      const ux = Math.cos(t), uy = Math.sin(t), d = 9 + Math.abs(ux) * w / 2 + Math.abs(uy) * h / 2;
      return [sx + ux * d, sy + uy * d];
    };
    const box = ([cx, cy]) => [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
    const angles = Array.from({length: 16}, (_, i) => want + i * Math.PI / 8).sort((a, b) => turn(a) - turn(b));
    const [cx, cy] = place(angles.find(t => !overlaps(box(place(t)))) ?? want);
    boxes.push(box([cx, cy]));
    node.setAttribute("x", cx - w / 2);
    node.setAttribute("y", isText ? cy + 5 : cy - h / 2);
  }
}

function fvDrawExtremaLabels() {
  const g = fvClear(fvEL.layers.labels);
  richNote(el("g", {class: "ink"}, g), 16, 20, ["поверхность", {tex: "z = x y\\, e^{-x^2 - y^2}", plain: "z = xy·exp(−x²−y²)"}]);
  text(g, 16, 42, "перетащите мышью, чтобы повернуть", {class: "tick"});
}

function fvDrawExtremaMap() {
  const {svg, P, levels, grid} = fvEL, g = fvClear(fvEL.layers.map);
  richNote(el("g", {class: "ink"}, g), 482, 20, ["линии уровня", {tex: "f(x, y) = C", plain: "f(x, y) = C"}]);
  sketch(svg, g, `M${P.bx},${P.by} H${P.bx + P.bw} V${P.by + P.bh} H${P.bx} Z`, {key: "fv-e-frame", width: 1, tone: "ink-3", dash: [5, 5], roughness: 0.4});
  fvMapLevels(svg, g, P, grid, levels.map(lv => ({c: lv.c, color: `var(--${lv.cls}-stroke)`, width: 1.5})), "fv-e-lv");
  // The zero level is the pair of axes; it is drawn bold over them.
  const zero = el("g", {class: "ink"}, g);
  sketch(svg, zero, `M${P.X(-2)},${P.Y(0)} H${P.X(2)}`, {key: "fv-e-zero-x", width: 2.4, tone: "ink", roughness: 0.3});
  sketch(svg, zero, `M${P.X(0)},${P.Y(-2)} V${P.Y(2)}`, {key: "fv-e-zero-y", width: 2.4, tone: "ink", roughness: 0.3});
  plotAxes(svg, el("g", {class: "halo"}, g), P, {key: "fv-e-axes", xTicks: [-1, 1], yTicks: [-1, 1]});
  text(el("g", {class: "halo"}, g), P.X(-1.95), P.Y(0) - 7, "f = 0", {class: "note"});
  for (const p of FV_E_POINTS) sketchDot(svg, g, P.P(p.at), {key: `fv-e-pt-${p.at.join()}`, cls: `dot ${p.cls}`, size: 11});

  // Legend under the map.
  const legend = el("g", {}, g), ly = P.by + P.bh + 40;
  const item = (x, cls, parts) => {
    sketchDot(svg, legend, [x, ly - 5], {key: `fv-e-leg-${cls}`, cls: `dot ${cls}`, size: 10});
    richNote(el("g", {class: "ink"}, legend), x + 10, ly, parts, {cls: "tick"});
  };
  item(P.bx + 4, "s3", ["max"]);
  item(P.bx + 62, "s2", ["min"]);
  item(P.bx + 116, "s4", ["седло"]);
  text(legend, P.bx + 4, ly + 22, "линии: зелёные f > 0, оранжевые f < 0", {class: "tick"});
  text(legend, P.bx + 4, ly + 42, "наведите курсор на карту", {class: "tick"});
}

// The readout at the point (x, y) of the map: a dot, the gradient arrow at the scale of the axes and a tip with
// the values. Near a stationary point the pointer snaps to it, so both derivatives read exactly zero there.
function fvExtremaHover(x, y, ev) {
  const {P, svg} = fvEL, g = fvClear(fvEL.layers.hover);
  const snap = FV_E_POINTS.find(p => Math.hypot(P.X(p.at[0]) - P.X(x), P.Y(p.at[1]) - P.Y(y)) < 9);
  if (snap) [x, y] = snap.at;
  const f = FV_E.f(x, y), fx = snap ? 0 : FV_E.fx(x, y), fy = snap ? 0 : FV_E.fy(x, y);
  const M = P.P([x, y]), G = P.P([x + fx, y + fy]);
  if (Math.hypot(G[0] - M[0], G[1] - M[1]) > 4) fvArrow(svg, el("g", {}, g), M, G, {key: "fv-e-hover", tone: "s1", width: 2.2, head: 8});
  el("circle", {cx: M[0], cy: M[1], r: 4.5, class: "hollow ink"}, g);
  const kind = snap ? {max: "максимум", min: "минимум", saddle: "седло — не экстремум"}[snap.kind] : "";
  const html = `x = ${fvNum(x)}, y = ${fvNum(y)}<br>f = ${fvNum(f, 3)}<br>∂f/∂x = ${fvNum(fx, 3)}<br>∂f/∂y = ${fvNum(fy, 3)}`
    + (snap ? `<br><b>стационарная точка: ${kind}</b>` : "");
  if (!ev) {
    const r = svg.getScreenCTM();
    ev = {clientX: r.a * M[0] + r.e, clientY: r.d * M[1] + r.f};
  }
  showTip(ev, html);
}

// ======== Partial derivatives: the sections of x² + 2y² by the planes y = y0 and x = x0 ========

// half — half the length of a tangent in 3D, in half sides of the domain; panel — the box of the left 2D panel and
// the shift of the right one. The 2D panels share one scale on both axes, 30 px per unit, so their angles are true.
const FV_P = {f: (x, y) => x * x + 2 * y * y, fx: x => 2 * x, fy: y => 4 * y, D: 2, z: [0, 12], half: 0.72,
  panel: [448, 84, 126, 339], shift: 162};
const fvP = {x: 1, y: 1, plane: false, view: {az: -128, el: 24}};
let fvPL = null;

// The two sections through M0: the plane y = y0 cuts the curve z = f(x, y0) along x, the plane x = x0 the curve
// z = f(x0, y) along y. axis names the fixed coordinate.
const fvPartialCuts = () => [
  {axis: "y", value: fvP.y, cls: "s1", dir: [1, 0], slope: FV_P.fx(fvP.x)},
  {axis: "x", value: fvP.x, cls: "s2", dir: [0, 1], slope: FV_P.fy(fvP.y)},
];
// A point of the plane of a cut: u runs along the cut, z is the height.
const fvCutPoint = (cut, u, z) => cut.axis === "y" ? [u, cut.value, z] : [cut.value, u, z];
const fvCutHeight = (cut, u) => FV_P.f(...fvCutPoint(cut, u, 0).slice(0, 2));

// The tangent to a cut at M0 as a function of the step s along the cut, and the step that gives it the same length
// on screen whatever its slope.
function fvPartialTangent(cut) {
  const {x, y} = fvP, f0 = FV_P.f(x, y), sc = fvPL.scene;
  const k = 2 / (sc.x[1] - sc.x[0]), kz = sc.height / (sc.z[1] - sc.z[0]);
  return {t: FV_P.half / Math.hypot(k, kz * cut.slope), at: s => [x + s * cut.dir[0], y + s * cut.dir[1], f0 + s * cut.slope]};
}

function fvSetupPartials() {
  const svg = document.getElementById("fv-partials");
  const layers = fvLayers(svg, FV_W, 516, ["three", "labels", "panels"]);
  const drag = el("rect", {x: 0, y: 50, width: 430, height: 466, class: "surf-drag"}, svg);
  const scene = surfScene({svg, f: FV_P.f, box: [0, 60, 430, 440], scale: 122, x: [-FV_P.D, FV_P.D], y: [-FV_P.D, FV_P.D], z: FV_P.z,
    height: 1.3, n: 32, every: 4, view: fvP.view, xTicks: [-1, 0, 1], yTicks: [-1, 0, 1], zTicks: [4, 8, 12],
    extras: (cam, light) => fvPartialPieces(cam, light)});
  fvPL = {svg, layers, scene};
  plotSlider("fv-p-x", fvP, "x", v => fmt(v, 1), fvDrawPartials);
  plotSlider("fv-p-y", fvP, "y", v => fmt(v, 1), fvDrawPartials);
  const box = document.getElementById("fv-p-plane");
  fvP.plane = box.checked;
  box.addEventListener("change", () => { fvP.plane = box.checked; fvDrawPartials3D(false); });
  document.getElementById("fv-p-reset").addEventListener("click", () => { surfHome(scene); fvDrawPartials3D(false); });
  surfRotate(fvP.view, drag, light => fvDrawPartials3D(light));
}

// For screenshots and the console: turn the view to the given azimuth and elevation in degrees.
function fvPartialsView(az, el) { Object.assign(fvP.view, {az, el}); fvDrawPartials3D(false); }

function fvDrawPartials() {
  if (!fvPL) return;
  fvDrawPartials3D(false);
  fvDrawPartialsLabels();
  fvDrawPartialPanels();
}

// The pieces sorted among the cells of the surface: both vertical planes cut into small patches (below the curve and
// above it apart, so no patch crosses the surface), both tangents in short segments and the tangent plane.
function fvPartialPieces(cam, light) {
  const P = cam.project, items = [], [z0, z1] = FV_P.z, D = FV_P.D, cols = light ? 12 : 32, rowH = light ? 3 : 1;
  const piece = (pts, draw, bias = 0) => {
    const q = pts.map(P);
    items.push({depth: q.reduce((s, p) => s + p[2], 0) / q.length + bias, draw: g => draw(g, q)});
  };
  const polygon = cls => (g, q) => el("polygon", {points: surfPts(q), class: cls}, g);
  const cuts = fvPartialCuts(), sc = fvPL.scene, kz = 2 * sc.height / (z1 - z0) * (sc.x[1] - sc.x[0]) / 2;
  // The tangents and the tangent plane touch the surface at M0 and lie outside the bowl elsewhere: near M0 they are
  // drawn in front of the surface when the viewer sees its outer side there, and behind it otherwise.
  const outer = [kz * cuts[0].slope, kz * cuts[1].slope, -1], bias = surfDot(outer, cam.V) > 0 ? 0.04 : -0.04;
  for (const cut of cuts) {
    const h = u => fvCutHeight(cut, u);
    for (let c = 0; c < cols; c++) {
      const ua = -D + 2 * D * c / cols, ub = -D + 2 * D * (c + 1) / cols;
      // Rows get thinner towards the curve, where the plane crosses the surface and the order of pieces matters.
      for (const [bot, top, near] of [[() => z0, h, 1], [h, () => z1, 0]]) {
        const rows = 1 + Math.max(1, Math.ceil(Math.max(top(ua) - bot(ua), top(ub) - bot(ub)) / rowH));
        const frac = r => near ? 1 - ((rows - r) / rows) ** 1.7 : (r / rows) ** 1.7;
        const z = (u, r) => bot(u) + (top(u) - bot(u)) * frac(r);
        for (let r = 0; r < rows; r++) {
          piece([fvCutPoint(cut, ua, z(ua, r)), fvCutPoint(cut, ub, z(ub, r)), fvCutPoint(cut, ub, z(ub, r + 1)), fvCutPoint(cut, ua, z(ua, r + 1))],
            polygon(`fv-vplane ${cut.cls}`));
        }
      }
    }
    const {t, at} = fvPartialTangent(cut), segs = light ? 6 : 16;
    for (let s = 0; s < segs; s++) {
      piece([at(-t + 2 * t * s / segs), at(-t + 2 * t * (s + 1) / segs)],
        (g, [a, b]) => el("line", {x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: `fv-tan ${cut.cls}`}, g), bias);
    }
  }
  if (fvP.plane) {
    const corner = fvPartialPlaneCorner(cuts), m = light ? 3 : 8;
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
      const at = (a, b) => corner(-1 + 2 * a / m, -1 + 2 * b / m);
      piece([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], polygon("fv-tplane"), bias);
    }
  }
  return items;
}

// A point of the tangent plane z = f0 + f'x (x − x0) + f'y (y − y0) on a parallelogram along both tangents, a bit
// shorter than they are: a and b run from −1 to 1 along the tangent in x and in y.
function fvPartialPlaneCorner([cx, cy]) {
  const k = 0.85, tx = {t: k * fvPartialTangent(cx).t}, ty = {t: k * fvPartialTangent(cy).t}, {x, y} = fvP, f0 = FV_P.f(x, y);
  return (a, b) => [x + a * tx.t, y + b * ty.t, f0 + a * tx.t * cx.slope + b * ty.t * cy.slope];
}

function fvDrawPartials3D(light) {
  const {scene} = fvPL, g = fvClear(fvPL.layers.three), {x, y} = fvP, f0 = FV_P.f(x, y), cuts = fvPartialCuts();
  scene.cuts = cuts.map(({axis, value, cls}) => ({axis, value, cls}));
  scene.marks = [{at: [x, y, f0], cls: "ink"}];
  const cam = surfDraw(scene, g, {light}), P = cam.project;

  // Hidden parts stay visible as thin dashes: the curves, tangents and the edge of the tangent plane are traced
  // again on top of everything.
  const ghost = el("g", {}, g);
  for (const cut of cuts) {
    const pts = Array.from({length: 81}, (_, i) => -FV_P.D + 2 * FV_P.D * i / 80).map(u => P(fvCutPoint(cut, u, fvCutHeight(cut, u))));
    el("polyline", {points: surfPts(pts), class: `fv-ghost ${cut.cls}`}, ghost);
    const {t, at} = fvPartialTangent(cut), [a, b] = [P(at(-t)), P(at(t))];
    el("line", {x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: `fv-ghost ${cut.cls}`}, ghost);
  }
  if (fvP.plane) {
    const corner = fvPartialPlaneCorner(cuts);
    el("polygon", {points: surfPts([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => P(corner(a, b)))), class: "fv-ghost accent"}, ghost);
  }
  const M = P([x, y, f0]);
  el("circle", {cx: M[0], cy: M[1], r: 5.5, class: "fv-ghost-dot"}, ghost);
  if (light) return;

  // Each plane is named over a top corner or the middle of its top edge, whichever comes first clear of the z axis,
  // of the other name and of M0; M0 itself goes in the widest gap between the four halves of the tangents.
  const names = el("g", {class: "halo"}, g), [bx, , bw] = scene.box, mid = bx + bw / 2;
  // The z axis stands on the leftmost floor corner (surfAxes); its ticks and name take a column left of it.
  const [zc] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * FV_P.D, b * FV_P.D]).sort((a, b) => P([...a, 0])[0] - P([...b, 0])[0]);
  const zBot = P([...zc, FV_P.z[0]]), zTop = P([...zc, FV_P.z[1]]);
  const taken = [[zBot[0] - 34, zTop[1] - 34, zBot[0] + 26, zBot[1]]];
  const dirs = cuts.flatMap(cut => { const {t, at} = fvPartialTangent(cut); return [P(at(-t)), P(at(t))]; })
    .map(p => Math.atan2(p[1] - M[1], p[0] - M[0]));
  const gap = a => Math.min(...dirs.map(u => Math.abs(Math.atan2(Math.sin(a - u), Math.cos(a - u)))));
  const best = Array.from({length: 24}, (_, i) => i * Math.PI / 12).reduce((a, b) => gap(b) > gap(a) ? b : a);
  fvPlaceBox(surfMath(el("g", {class: "ink"}, names), 0, 0, "M_0", "M0", "start", 17), [(w, h) => {
    const d = 10 + Math.abs(Math.cos(best)) * w / 2 + Math.abs(Math.sin(best)) * h / 2;
    return [M[0] + d * Math.cos(best), M[1] + d * Math.sin(best)];
  }], taken);
  for (const cut of cuts) {
    const tex = cut.axis === "y" ? "y = y_0" : "x = x_0", ends = [-FV_P.D, FV_P.D].map(u => P(fvCutPoint(cut, u, FV_P.z[1])));
    ends.sort((a, b) => Math.abs(b[0] - mid) - Math.abs(a[0] - mid));
    // Outwards from the corner, or above it towards the middle when the outer side is taken.
    const over = (c, out = 1) => (w, h) => [c[0] + out * (c[0] > mid ? 1 : -1) * (w / 2 + 4), c[1] - h / 2 - 6];
    const centre = [(ends[0][0] + ends[1][0]) / 2, (ends[0][1] + ends[1][1]) / 2];
    fvPlaceBox(surfMath(el("g", {class: cut.cls}, names), 0, 0, tex, tex, "start", 16),
      [over(ends[0]), over(ends[0], -1), over(ends[1]), over(ends[1], -1), (w, h) => [centre[0], centre[1] - h / 2 - 8]], taken, [bx + 2, 0, bx + bw - 2, 9999]);
  }
}

// Moves a placed TeX or text node so that its centre is at the first candidate whose box stays inside bounds
// ([x0, y0, x1, y1]) and clears the boxes in taken and the points in avoid; the box it takes is added to taken.
// A candidate maps the node's width and height to its centre. With no clear candidate the first one is used.
function fvPlaceBox(node, candidates, taken, bounds = [-1e9, -1e9, 1e9, 1e9], avoid = []) {
  const isText = node.tagName === "text";
  const bb = isText ? node.getBBox() : null;
  const w = isText ? bb.width : Number(node.getAttribute("width")), h = isText ? bb.height : Number(node.getAttribute("height"));
  const box = ([cx, cy]) => [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
  const ok = b => b[0] >= bounds[0] && b[1] >= bounds[1] && b[2] <= bounds[2] && b[3] <= bounds[3]
    && taken.every(t => b[2] < t[0] || b[0] > t[2] || b[3] < t[1] || b[1] > t[3])
    && avoid.every(([x, y]) => x < b[0] - 2 || x > b[2] + 2 || y < b[1] - 2 || y > b[3] + 2);
  const centres = candidates.map(c => c(w, h)), at = centres.find(c => ok(box(c))) || centres[0];
  if (isText) {
    node.setAttribute("x", Number(node.getAttribute("x")) + at[0] - (bb.x + w / 2));
    node.setAttribute("y", Number(node.getAttribute("y")) + at[1] - (bb.y + h / 2));
  } else {
    node.setAttribute("x", at[0] - w / 2);
    node.setAttribute("y", at[1] - h / 2);
  }
  taken.push(box(at));
  return box(at);
}

// Title and hint of the 3D panel; they do not move with the view.
function fvDrawPartialsLabels() {
  const g = fvClear(fvPL.layers.labels);
  richNote(el("g", {class: "ink"}, g), 16, 20, ["поверхность", {tex: "z = x^2 + 2y^2", plain: "z = x² + 2y²"}]);
  text(g, 16, 42, "перетащите мышью, чтобы повернуть", {class: "tick"});
}

// Two sections side by side, both at one scale on both axes: the curve, its tangent at M0 and the angle from the
// positive direction of the axis to the tangent, with the derivative it gives.
function fvDrawPartialPanels() {
  const {svg} = fvPL, g = fvClear(fvPL.layers.panels), {x: x0, y: y0} = fvP, f0 = FV_P.f(x0, y0);
  const short = v => Math.abs(v - Math.round(v)) < 1e-9 ? fvTex(v, 0) : fvTex(v, 1);
  const panels = [
    {cls: "s1", u0: x0, slope: FV_P.fx(x0), axis: "x", angle: "\\alpha", title: `y = y_0 = ${short(y0)}`,
      tg: "\\operatorname{tg}\\alpha = \\tfrac{\\partial f}{\\partial x}(x_0, y_0)", value: `= 2x_0 = ${short(FV_P.fx(x0))}`, curve: u => u * u + 2 * y0 * y0},
    {cls: "s2", u0: y0, slope: FV_P.fy(y0), axis: "y", angle: "\\beta", title: `x = x_0 = ${short(x0)}`,
      tg: "\\operatorname{tg}\\beta = \\tfrac{\\partial f}{\\partial y}(x_0, y_0)", value: `= 4y_0 = ${short(FV_P.fy(y0))}`, curve: u => x0 * x0 + 2 * u * u},
  ];
  const [bx, by, bw, bh] = FV_P.panel;
  panels.forEach((p, k) => {
    const left = bx + k * FV_P.shift, key = `fv-p-${p.axis}`;
    const Q = plotPlane({x: [-2.1, 2.1], y: [-0.5, 10.8], box: [left, by, bw, bh]});
    text(g, left - 6, 22, "сечение", {class: "note"});
    mathLabel(el("g", {class: p.cls}, g), left - 6, 48, p.title, p.title, "start", 17);
    sketch(svg, g, `M${Q.bx},${Q.by} H${Q.bx + Q.bw} V${Q.by + Q.bh} H${Q.bx} Z`, {key: `${key}-frame`, width: 1, tone: "ink-3", dash: [5, 5], roughness: 0.4});
    const axes = el("g", {class: "halo"}, g);
    plotAxes(svg, axes, Q, {key: `${key}-axes`, xTicks: [-2, -1, 1, 2], yTicks: [2, 4, 6, 8, 10], xLabel: p.axis, yLabel: "z"});
    const M = Q.P([p.u0, f0]);
    el("line", {x1: M[0], x2: M[0], y1: M[1], y2: Q.Y(0), class: "guide"}, g);
    plotCurve(svg, g, Q, p.curve, {cls: p.cls, key: `${key}-curve`, width: 2.8, from: -FV_P.D, to: FV_P.D});
    plotLine(svg, g, Q, p.slope, f0 - p.slope * p.u0, {cls: p.cls, key: `${key}-tan`, width: 1.8});

    // Points the labels keep clear of: the curve, the tangent, both axes, the guides and the arc.
    const inBox = ([px, py]) => py >= Q.by - 4 && py <= Q.by + Q.bh + 4;
    const line = (a, b, n = 60) => Array.from({length: n + 1}, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
    const us = Array.from({length: 161}, (_, i) => -FV_P.D + 2 * FV_P.D * i / 160);
    const avoid = [...us.map(u => Q.P([u, p.curve(u)])), ...us.map(u => Q.P([u, f0 + p.slope * (u - p.u0)]))].filter(inBox);
    avoid.push(...line([Q.bx - 6, Q.Y(0)], [Q.bx + Q.bw + 10, Q.Y(0)]), ...line([Q.X(0), Q.by - 10], [Q.X(0), Q.by + Q.bh + 6]));

    // The angle from the horizontal ray to the tangent; on screen y grows downwards, so the arc turns by −θ.
    const theta = Math.atan(p.slope), r = 26, ray = Math.max(r + 6, Math.min(46, Q.bx + Q.bw - M[0]));
    el("line", {x1: M[0], x2: M[0] + ray, y1: M[1], y2: M[1], class: "guide"}, g);
    avoid.push(...line(M, [M[0] + ray, M[1]], 20), ...line(M, [M[0], Q.Y(0)], 20));
    const taken = [], bounds = [Q.bx + 2, Q.by + 2, Q.bx + Q.bw - 2, Q.by + Q.bh + 20];
    if (Math.abs(theta) > 2 * SURF_DEG) {
      const steps = Math.max(2, Math.ceil(Math.abs(theta) / (6 * SURF_DEG)));
      const arc = Array.from({length: steps + 1}, (_, i) => theta * i / steps).map(t => [M[0] + r * Math.cos(t), M[1] - r * Math.sin(t)]);
      sketch(svg, g, `M${arc.map(q => q.join(",")).join(" L")}`, {key: `${key}-arc`, width: 1.4, tone: "ink", roughness: 0.3});
      avoid.push(...arc);
      // Past the middle of the arc, farther out when the angle is too narrow for the letter.
      const at = (t, d) => (w, h) => [M[0] + (d + w / 2) * Math.cos(t), M[1] - (d + h / 2) * Math.sin(t)];
      fvPlaceBox(mathLabel(el("g", {class: "ink halo"}, g), 0, 0, p.angle, p.angle, "start", 16),
        [at(theta / 2, r + 3), at(theta / 2, r + 10), at(theta / 2, r + 20), at(theta / 2, r + 32), at(theta * 0.8, r + 6)], taken, bounds, avoid);
    }
    plotPoint(svg, g, Q, [p.u0, f0], {cls: "ink", key: `${key}-m`});
    // M0 prefers the side below the tangent away from the angle: the curve is above the tangent near M0 and the arc
    // is on the right.
    const side = theta >= 0 ? 1 : -1, want = Math.atan2(24, 16 * side);
    const turns = Array.from({length: 24}, (_, i) => want + i * Math.PI / 12).sort((u, v) => Math.abs(Math.sin((u - want) / 2)) - Math.abs(Math.sin((v - want) / 2)));
    const spots = [12, 20].flatMap(d => turns.map(t => (w, h) => [M[0] + (d + Math.abs(Math.cos(t)) * w / 2) * Math.cos(t), M[1] + (d + Math.abs(Math.sin(t)) * h / 2) * Math.sin(t)]));
    fvPlaceBox(mathLabel(el("g", {class: "ink halo"}, g), 0, 0, "M_0", "M0", "start", 16), spots, taken, bounds, avoid);
    // Tick numbers under a label or crossed by a line give way.
    for (const tick of [...axes.querySelectorAll("text.tick")]) {
      const t = tick.getBBox();
      if (taken.some(b => !(t.x + t.width < b[0] - 5 || t.x > b[2] + 5 || t.y + t.height < b[1] - 2 || t.y > b[3] + 2))
        || avoid.some(([px, py]) => px >= t.x - 1 && px <= t.x + t.width + 1 && py >= t.y - 1 && py <= t.y + t.height + 1)) tick.remove();
    }

    const ty = by + bh + 34;
    mathLabel(el("g", {class: p.cls}, g), left - 6, ty, p.tg, p.tg, "start", 15);
    mathLabel(el("g", {class: p.cls}, g), left + 30, ty + 26, p.value, p.value, "start", 15);
    const deg = Math.round(theta / SURF_DEG * 10) / 10;
    mathLabel(el("g", {class: "ink"}, g), left + 30, ty + 50, `${p.angle} \\approx ${fvTex(deg, 1)}^\\circ`, p.angle, "start", 15);
  });
}
