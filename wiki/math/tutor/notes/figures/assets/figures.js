if (window.self !== window.top) {
  document.documentElement.classList.add("embedded-figure");
}

// ---- Toolkit ----
const NS = "http://www.w3.org/2000/svg";
const ROUGH = {roughness: 1, bowing: 1};

function el(tag, attrs, parent) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (parent) parent.appendChild(node);
  return node;
}
function text(parent, x, y, str, attrs = {}) {
  const node = el("text", {x, y, ...attrs}, parent);
  node.textContent = str;
  return node;
}

// A fixed seed per mark keeps a sketched stroke from re-wobbling on every redraw.
function seedOf(key) {
  let h = 2166136261;
  for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) % 2147483646 + 1;
}
function roughOptions(key, extra) {
  return {...ROUGH, seed: seedOf(key), stroke: "currentColor", ...extra};
}
function attach(parent, node, cls) {
  node.setAttribute("class", cls);
  parent.appendChild(node);
  return node;
}
const pointList = points => points.map(p => p.join(",")).join(" ");
const dashed = dash => dash ? {strokeLineDash: dash, disableMultiStroke: true} : {};

// Annotation strokes: brackets, guides, arrows, frames.
function sketch(svg, parent, d, {key, width = 1.4, dash, tone = "ink", roughness = ROUGH.roughness}) {
  const node = window.rough
    ? rough.svg(svg).path(d, roughOptions(key, {strokeWidth: width, roughness, ...dashed(dash)}))
    : el("path", {d, fill: "none", stroke: "currentColor", "stroke-width": width, ...(dash && {"stroke-dasharray": dash.join(" ")})});
  return attach(parent, node, tone);
}

// Excalidraw halves the roughness of small shapes (a third below 10 px) so they do not dissolve into noise.
const smallShapeRoughness = (w, h) => Math.max(w, h) < 10 ? 1 / 3 : 0.5;

// A filled box; cls carries the series, e.g. "shape s1".
function sketchRect(svg, parent, [x, y, w, h], {key, cls, extra = {}}) {
  const node = window.rough
    ? rough.svg(svg).rectangle(x, y, w, h, roughOptions(key, {roughness: smallShapeRoughness(w, h), fill: "currentColor", fillStyle: "solid", strokeWidth: 1, ...extra}))
    : el("rect", {x, y, width: w, height: h});
  return attach(parent, node, cls);
}

// A data line: its vertices stay exact, only the stroke between them is hand-drawn.
function sketchLine(svg, parent, points, {key, cls, width = 2, dash}) {
  const node = window.rough
    ? rough.svg(svg).linearPath(points, roughOptions(key, {strokeWidth: width, roughness: 0.6, preserveVertices: true, ...dashed(dash)}))
    : el("polyline", {points: pointList(points), fill: "none", stroke: "currentColor", "stroke-width": width, ...(dash && {"stroke-dasharray": dash.join(" ")})});
  return attach(parent, node, cls);
}

function sketchDot(svg, parent, [cx, cy], {key, cls, size = 11}) {
  const node = window.rough
    ? rough.svg(svg).circle(cx, cy, size, roughOptions(key, {fill: "currentColor", fillStyle: "solid", strokeWidth: 1.5, roughness: 0.6}))
    : el("circle", {cx, cy, r: size / 2, stroke: "currentColor"});
  return attach(parent, node, cls);
}

// Circle a region by hand to point the reader at it.
function sketchEllipse(svg, parent, [cx, cy, w, h], {key, tone = "ink", width = 1.6}) {
  const node = window.rough
    ? rough.svg(svg).ellipse(cx, cy, w, h, roughOptions(key, {strokeWidth: width, roughness: 1.4}))
    : el("ellipse", {cx, cy, rx: w / 2, ry: h / 2, fill: "none", stroke: "currentColor", "stroke-width": width});
  return attach(parent, node, tone);
}

// A curved arrow from a note to the place it talks about.
function arrow(svg, parent, [sx, sy], [cx, cy], [ex, ey], key) {
  sketch(svg, parent, `M${sx},${sy} Q${cx},${cy} ${ex},${ey}`, {key, width: 1.4});
  const angle = Math.atan2(ey - cy, ex - cx), len = 8;
  const wing = turn => [ex - len * Math.cos(angle + turn), ey - len * Math.sin(angle + turn)];
  const [l, r] = [wing(0.5), wing(-0.5)];
  sketch(svg, parent, `M${l[0]},${l[1]} L${ex},${ey} L${r[0]},${r[1]}`, {key: `${key}-head`, width: 1.4});
}

// A bracket under (or over) a span, with its label.
function bracket(svg, parent, x1, x2, y, label, {below = true, key, anchor = "middle"} = {}) {
  const d = below ? -6 : 6;
  sketch(svg, parent, `M${x1},${y + d} V${y} H${x2} V${y + d}`, {key: key || `bracket-${label}`, width: 1.3});
  const lx = {start: x1, middle: (x1 + x2) / 2, end: x2}[anchor];
  text(parent, lx, below ? y + 17 : y - 7, label, {"text-anchor": anchor, class: "note"});
}

// Cards with data-sketch get a hand-drawn frame that follows their size.
function roundedRect(x, y, w, h, r) {
  return `M${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h - r} Q${x + w},${y + h} ${x + w - r},${y + h}`
    + ` H${x + r} Q${x},${y + h} ${x},${y + h - r} V${y + r} Q${x},${y} ${x + r},${y} Z`;
}
function drawFrame(box) {
  box.querySelector(":scope > .frame")?.remove();
  const w = box.offsetWidth, h = box.offsetHeight;
  if (!w || !h) return;
  const svg = el("svg", {class: "frame", viewBox: `0 0 ${w} ${h}`, "aria-hidden": "true"});
  box.prepend(svg);
  sketch(svg, svg, roundedRect(1.5, 1.5, w - 3, h - 3, Number(box.dataset.radius ?? 12)), {key: box.dataset.sketch, width: 1.3});
}
const frameObserver = new ResizeObserver(entries => entries.forEach(entry => drawFrame(entry.target)));
const observeFrames = () => document.querySelectorAll("[data-sketch]").forEach(box => frameObserver.observe(box));

// A TeX label inside a figure: MathJax draws in 1/1000 em with the baseline at 0, so it is placed from its viewBox.
const MATH_SIZE = 17;
function mathLabel(parent, x, y, source, fallback, anchor = "start", size = MATH_SIZE) {
  if (!window.MathJax?.tex2svg) return text(parent, x, y, fallback, {"text-anchor": anchor, class: "note"});
  const node = MathJax.tex2svg(source).querySelector("svg");
  const [, minY, width, height] = node.getAttribute("viewBox").split(" ").map(Number);
  const em = size / 1000, shift = {start: 0, middle: width * em / 2, end: width * em}[anchor];
  for (const attr of ["style", "role", "focusable"]) node.removeAttribute(attr);
  for (const [k, v] of Object.entries({x: x - shift, y: y + minY * em, width: width * em, height: height * em, class: "math"})) node.setAttribute(k, v);
  parent.appendChild(node);
  return node;
}

// A note made of text and TeX pieces set left to right; a piece is a string or {tex, plain}.
function richNote(parent, x, y, parts, {anchor = "start", cls = "note", gap = 5} = {}) {
  const g = el("g", {}, parent);
  let cursor = 0;
  for (const part of parts) {
    const node = typeof part === "string"
      ? text(g, cursor, 0, part, {class: cls})
      : mathLabel(g, cursor, 0, part.tex, part.plain);
    cursor += (node.tagName === "text" ? node.getComputedTextLength() : Number(node.getAttribute("width"))) + gap;
  }
  const width = cursor - gap, shift = {start: 0, middle: width / 2, end: width}[anchor];
  g.setAttribute("transform", `translate(${x - shift},${y})`);
  return g;
}

// A TeX label laid along a line drawn at angleDeg; offset moves it off the line, negative is above.
function alongLine(parent, [x, y], angleDeg, tex, plain, offset) {
  const g = el("g", {transform: `rotate(${angleDeg} ${x} ${y})`}, parent);
  mathLabel(g, x, y + offset, tex, plain, "middle");
}

function plural(n, one, few, many) {
  const tens = n % 100, units = n % 10;
  if (tens >= 11 && tens <= 14) return `${n} ${many}`;
  if (units === 1) return `${n} ${one}`;
  return units >= 2 && units <= 4 ? `${n} ${few}` : `${n} ${many}`;
}
const fmt = (v, digits = 2) => v == null || !isFinite(v) ? "—" : v.toFixed(digits).replace(".", ",").replace("-", "−");
const big = v => v >= 100 ? Math.round(v).toLocaleString("ru-RU") : fmt(v, v >= 10 ? 0 : 1);
const texNum = v => big(v).replace(",", "{,}").replace(/\s/g, "\\,");
function niceStep(span, count = 5) {
  const raw = span / count, power = 10 ** Math.floor(Math.log10(raw)), f = raw / power;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * power;
}
// Tick values counted by index, so steps like 0,2 do not drift into 0,6000000001.
function ticks(span) {
  const step = niceStep(span), values = [];
  for (let i = 0; i * step <= span + 1e-9; i++) values.push(i * step);
  return values;
}
const tickLabel = v => Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v).toLocaleString("ru-RU") : fmt(v, 1);
function svgPoint(svg, ev) {
  const point = svg.createSVGPoint();
  point.x = ev.clientX;
  point.y = ev.clientY;
  return point.matrixTransform(svg.getScreenCTM().inverse());
}

let tipHtml = "";
function showTip(ev, html) {
  const tip = document.getElementById("tip");
  if (html !== tipHtml) { tipHtml = html; tip.innerHTML = html; }
  tip.style.display = "block";
  const x = ev.clientX + 16 + tip.offsetWidth > innerWidth ? ev.clientX - tip.offsetWidth - 16 : ev.clientX + 16;
  tip.style.left = x + "px";
  tip.style.top = Math.min(ev.clientY + 14, innerHeight - tip.offsetHeight - 8) + "px";
}
function hideTip() { document.getElementById("tip").style.display = "none"; }

function tabs(id, options, state, key, onChange) {
  const box = document.getElementById(id);
  for (const [value, name] of Object.entries(options)) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.dataset.value = value;
    button.classList.toggle("on", value === String(state[key]));
    button.addEventListener("click", () => {
      state[key] = value;
      box.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === button));
      onChange();
    });
    box.appendChild(button);
  }
}

