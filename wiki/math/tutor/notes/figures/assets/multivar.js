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
