// Figures for wiki/distillation/dmd.md. Relies on the shared toolkit in figures.js (sketch, mathLabel, tabs, ...).
// Everything lives in one closure so that names never clash with the globals of figures.js.
(() => {
  // ---- Toy model: 1D data, flow-matching noise x_t = (1 − σ) x + σ ε, everything analytic ----
  // Two narrow data modes with unequal weights: the far, light mode is what a generator can miss.
  const DATA = {mu: [-1.6, 1.5], sd: [0.2, 0.25], w: [0.7, 0.3]};
  const X_SPAN = [-3, 3];

  // Gauss–Hermite nodes for E over ε ~ N(0, 1): a deterministic expectation, so the figure never flickers.
  const GH = {
    x: [-4.144547186125894, -2.802485861287542, -1.636519042435108, -0.539079811351375,
      0.539079811351375, 1.636519042435108, 2.802485861287542, 4.144547186125894],
    w: [0.00011261453837536, 0.00963522012078826, 0.117239907661759, 0.373012257679077,
      0.373012257679077, 0.117239907661759, 0.00963522012078826, 0.00011261453837536],
  };

  // A cheaper 6-node rule for the training toy, which evaluates thousands of expectations per step.
  const GH6 = {
    x: [-3.324257433552119, -1.889175877753711, -0.616706590192594, 0.616706590192594, 1.889175877753711, 3.324257433552119],
    w: [0.00255578440205624, 0.0886157460419145, 0.408828469556029, 0.408828469556029, 0.0886157460419145, 0.00255578440205624],
  };

  // A 1D Gaussian mixture: density, score and the responsibility of each component, all exact.
  function mixture(x, means, vars, weights) {
    const logs = means.map((m, k) => -0.5 * (x - m) ** 2 / vars[k] - 0.5 * Math.log(2 * Math.PI * vars[k]) + Math.log(weights[k]));
    const top = Math.max(...logs);
    const r = logs.map(l => Math.exp(l - top)), total = r.reduce((a, b) => a + b, 0);
    const resp = r.map(v => v / total);
    const score = resp.reduce((acc, p, k) => acc - p * (x - means[k]) / vars[k], 0);
    return {density: Math.exp(top) * total, score, resp};
  }
  const alphaOf = sigma => 1 - sigma;
  function realAt(xt, sigma) {
    const a = alphaOf(sigma);
    return mixture(xt, DATA.mu.map(m => a * m), DATA.sd.map(s => a * a * s * s + sigma * sigma), DATA.w);
  }
  // Generator outputs as point masses: the diffused cloud is a mixture of N(α x_i, σ²). This is the ideal fake model.
  function cloudAt(xt, sigma, xs) {
    const a = alphaOf(sigma);
    return mixture(xt, xs.map(x => a * x), xs.map(() => sigma * sigma), xs.map(() => 1 / xs.length));
  }
  // Tweedie: the denoiser (posterior mean of the clean x) from the score.
  const denoised = (xt, sigma, score) => (xt + sigma * sigma * score) / alphaOf(sigma);

  const PHI = x => 0.5 * (1 + erf(x / Math.SQRT2));
  function erf(x) {
    const t = 1 / (1 + 0.3275911 * Math.abs(x));
    const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return x >= 0 ? y : -y;
  }
  function bisect(f, target, lo, hi) {
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (f(mid) < target) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }
  const dataCdf = x => DATA.mu.reduce((c, m, k) => c + DATA.w[k] * PHI((x - m) / DATA.sd[k]), 0);
  // In 1D the probability-flow ODE is order-preserving, so the teacher's noise → sample map is the quantile map.
  const teacherMap = z => bisect(dataCdf, PHI(z), -8, 8);

  // ---- Shared drawing helpers ----
  const COLORS = {real: "s1", fake: "s2", diff: "s3"};
  function area(parent, points, baseline, cls) {
    const d = `M${points[0][0]},${baseline} ` + points.map(p => `L${p[0]},${p[1]}`).join(" ") + ` L${points[points.length - 1][0]},${baseline} Z`;
    return el("path", {d, class: `dmd-area ${cls}`}, parent);
  }
  // A straight arrow in a series colour; figures.js draws its arrows in ink only.
  function toneArrow(svg, parent, [sx, sy], [ex, ey], key, tone) {
    sketch(svg, parent, `M${sx},${sy} L${ex},${ey}`, {key, width: 2, tone, roughness: 0.5});
    const angle = Math.atan2(ey - sy, ex - sx), len = 7;
    const wing = turn => [ex - len * Math.cos(angle + turn), ey - len * Math.sin(angle + turn)];
    const [l, r] = [wing(0.5), wing(-0.5)];
    sketch(svg, parent, `M${l[0]},${l[1]} L${ex},${ey} L${r[0]},${r[1]}`, {key: `${key}-head`, width: 2, tone, roughness: 0.5});
  }
  function xAxis(g, px, y, span, label) {
    el("line", {x1: px(span[0]), x2: px(span[1]), y1: y, y2: y, class: "axisline"}, g);
    for (let v = span[0]; v <= span[1] + 1e-9; v += 1) {
      el("line", {x1: px(v), x2: px(v), y1: y, y2: y + 4, class: "axisline"}, g);
      text(g, px(v), y + 17, tickLabel(v).replace("-", "−"), {class: "tick", "text-anchor": "middle"});
    }
    // A label is plain text or richNote parts, so that symbols like x_t render as TeX.
    if (typeof label === "string") text(g, px(span[1]), y + 34, label, {class: "tick", "text-anchor": "end"});
    else if (label) richNote(g, px(span[1]), y + 34, label, {anchor: "end", cls: "tick"});
  }
  const grid = (lo, hi, n) => Array.from({length: n + 1}, (_, i) => lo + (hi - lo) * i / n);

  // ---- Figure 1: the two scores at one noise level ----
  // A fixed generator: a narrow blob between the modes, like DMD's start from the teacher's one-step guess.
  const GEN = {mean: -0.4, sd: 0.2};
  const GEN_PROBES = [-1.5, -0.75, 0, 0.75, 1.5].map(k => GEN.mean + k * GEN.sd);
  const SIGMA_PRESETS = {"0.02": "0,02", "0.25": "0,25", "0.5": "0,5", "0.9": "0,9"};
  const scoresState = {sigma: 0.02};

  function fakeGaussAt(xt, sigma) {
    const a = alphaOf(sigma);
    return mixture(xt, [a * GEN.mean], [a * a * GEN.sd * GEN.sd + sigma * sigma], [1]);
  }
  // Expected DMD update of one generator output x, with DMD's normalisation (eq. 8): α E[μ_real − μ_fake] / mean|μ_real − x|.
  function dmdUpdate(x, sigma, norm) {
    const a = alphaOf(sigma);
    let u = 0;
    GH.x.forEach((e, q) => {
      const xt = a * x + sigma * e;
      const r = realAt(xt, sigma), f = fakeGaussAt(xt, sigma);
      u += GH.w[q] * a * (denoised(xt, sigma, r.score) - denoised(xt, sigma, f.score));
    });
    return u / norm;
  }
  function dmdNorm(sigma) {
    const a = alphaOf(sigma);
    let total = 0;
    for (const x of GEN_PROBES) GH.x.forEach((e, q) => {
      const xt = a * x + sigma * e;
      total += GH.w[q] * Math.abs(denoised(xt, sigma, realAt(xt, sigma).score) - x);
    });
    return total / GEN_PROBES.length;
  }
  function overlap(sigma) {
    const xs = grid(-4, 4, 800), dx = 8 / 800;
    return xs.reduce((acc, x) => acc + Math.min(realAt(x, sigma).density, fakeGaussAt(x, sigma).density) * dx, 0);
  }

  // Direct labels at the right end of the curves, pushed apart so they never overlap.
  function spread(ys, gap) {
    const order = ys.map((y, i) => [y, i]).sort((p, q) => p[0] - q[0]), out = [];
    let last = -Infinity;
    for (const [y, i] of order) { last = Math.max(y, last + gap); out[i] = last; }
    return out;
  }

  function drawDensities(svg, g, sigma, px, box) {
    const {y0, h} = box, xs = grid(X_SPAN[0], X_SPAN[1], 240);
    const real = xs.map(x => realAt(x, sigma).density), fake = xs.map(x => fakeGaussAt(x, sigma).density);
    const top = Math.max(...real, ...fake) * 1.1, py = v => y0 + h - v / top * h;
    area(g, xs.map((x, i) => [px(x), py(real[i])]), y0 + h, COLORS.real);
    area(g, xs.map((x, i) => [px(x), py(fake[i])]), y0 + h, `${COLORS.fake} dmd-hatch`);
    sketchLine(svg, g, xs.map((x, i) => [px(x), py(real[i])]), {key: `dens-real-${sigma}`, cls: COLORS.real, width: 2});
    sketchLine(svg, g, xs.map((x, i) => [px(x), py(fake[i])]), {key: `dens-fake-${sigma}`, cls: COLORS.fake, width: 2});
    xAxis(g, px, y0 + h, X_SPAN);
    richNote(g, px(X_SPAN[0]), y0 - 12, ["плотности после зашумления, ось", {tex: "x_t", plain: "x_t"}]);
    // Data label to the left of its peak, generator label to the right: at large σ the two peaks coincide.
    const peak = (arr, label, cls, side) => {
      const i = arr.indexOf(Math.max(...arr));
      const lg = el("g", {class: cls}, g);
      richNote(lg, px(xs[i]) + side * 12, Math.max(y0 + 14, py(arr[i]) + 4), label, {anchor: side < 0 ? "end" : "start"});
    };
    peak(real, ["данные", {tex: "p_{\\text{real},\\sigma}", plain: "p_real"}], COLORS.real, -1);
    peak(fake, [{tex: "p_{\\text{fake},\\sigma}", plain: "p_fake"}, "генератор"], COLORS.fake, 1);
  }

  function drawProbes(svg, g, sigma, px, y0) {
    const norm = dmdNorm(sigma), rowH = 15, scale = 70;
    text(g, px(X_SPAN[0]), y0 - 6, "выходы генератора x и шаг DMD для каждого (стрелка)", {class: "note"});
    GEN_PROBES.forEach((x, i) => {
      const y = y0 + 12 + i * rowH, u = dmdUpdate(x, sigma, norm);
      const len = Math.max(-150, Math.min(150, u * scale));
      sketchDot(svg, g, [px(x), y], {key: `probe-${i}`, cls: `dot ${COLORS.fake}`, size: 8});
      if (Math.abs(len) > 3) toneArrow(svg, g, [px(x) + Math.sign(len) * 5, y], [px(x) + len, y], `probe-arrow-${i}-${sigma}`, COLORS.diff);
      const hit = el("rect", {x: px(X_SPAN[0]), y: y - rowH / 2, width: px(X_SPAN[1]) - px(X_SPAN[0]), height: rowH, class: "hit"}, g);
      hit.addEventListener("mousemove", ev => showTip(ev, `выход генератора x = ${fmt(x)}<br>шаг DMD (с нормировкой DMD): ${fmt(u)}`));
      hit.addEventListener("mouseleave", hideTip);
    });
    return y0 + 12 + GEN_PROBES.length * rowH;
  }

  function drawScoreCurves(svg, g, sigma, px, box) {
    const {y0, h} = box, lim = 3.2, py = v => y0 + h / 2 - Math.max(-lim, Math.min(lim, v)) / lim * h / 2;
    for (const v of [-3, -2, -1, 0, 1, 2, 3]) {
      el("line", {x1: px(X_SPAN[0]), x2: px(X_SPAN[1]), y1: py(v), y2: py(v), class: v === 0 ? "axisline" : "gridline"}, g);
      text(g, px(X_SPAN[0]) - 8, py(v) + 4, tickLabel(v).replace("-", "−"), {class: "tick", "text-anchor": "end"});
    }
    xAxis(g, px, y0 + h, X_SPAN, ["зашумлённая точка", {tex: "x_t", plain: "x_t"}]);
    richNote(g, px(X_SPAN[0]), y0 - 12, [{tex: "\\sigma^2 s(x_t)", plain: "σ²·s"}, "— куда score сдвигает точку, в единицах x"]);
    const xs = grid(X_SPAN[0], X_SPAN[1], 240), s2 = sigma * sigma;
    const series = [
      {key: "real", cls: COLORS.real, f: x => s2 * realAt(x, sigma).score, width: 2, label: {tex: "\\sigma^2 s_{\\text{real}}", plain: "σ² s_real"}},
      {key: "fake", cls: COLORS.fake, f: x => s2 * fakeGaussAt(x, sigma).score, width: 2, dash: [7, 5], label: {tex: "\\sigma^2 s_{\\text{fake}}", plain: "σ² s_fake"}},
      {key: "diff", cls: COLORS.diff, f: x => s2 * (realAt(x, sigma).score - fakeGaussAt(x, sigma).score), width: 3, label: {tex: "\\sigma^2 (s_{\\text{real}} - s_{\\text{fake}})", plain: "разность"}},
    ];
    const ends = [];
    for (const s of series) {
      sketchLine(svg, g, xs.map(x => [px(x), py(s.f(x))]), {key: `curve-${s.key}-${sigma}`, cls: s.cls, width: s.width, dash: s.dash});
      ends.push(py(s.f(X_SPAN[1])));
    }
    spread(ends, 24).forEach((y, i) => {
      const lg = el("g", {class: series[i].cls}, g);
      richNote(lg, px(X_SPAN[1]) + 10, y + 5, [series[i].label]);
    });
    const guide = el("line", {x1: -99, x2: -99, y1: y0, y2: y0 + h, class: "guide"}, g);
    const hit = el("rect", {x: px(X_SPAN[0]), y: y0, width: px(X_SPAN[1]) - px(X_SPAN[0]), height: h, class: "hit"}, g);
    hit.addEventListener("mousemove", ev => {
      const sx = svgPoint(svg, ev).x, x = X_SPAN[0] + (sx - px(X_SPAN[0])) / (px(X_SPAN[1]) - px(X_SPAN[0])) * (X_SPAN[1] - X_SPAN[0]);
      guide.setAttribute("x1", sx); guide.setAttribute("x2", sx);
      const r = realAt(x, sigma), f = fakeGaussAt(x, sigma);
      showTip(ev, `x<sub>t</sub> = ${fmt(x)}<br>s<sub>real</sub> = ${fmt(r.score, 1)}, s<sub>fake</sub> = ${fmt(f.score, 1)}<br>σ²·(s<sub>real</sub> − s<sub>fake</sub>) = ${fmt(s2 * (r.score - f.score))}`);
    });
    hit.addEventListener("mouseleave", () => { guide.setAttribute("x1", -99); guide.setAttribute("x2", -99); hideTip(); });
  }

  function drawScoreReadout(g, sigma, x0, y0) {
    const xt = alphaOf(sigma) * GEN.mean, farMode = realAt(xt, sigma).resp[1];
    const lines = [
      [{tex: `\\sigma = ${fmt(sigma).replace(",", "{,}")}`, plain: `σ = ${fmt(sigma)}`}],
      ["перекрытие плотностей:", {tex: `${Math.round(overlap(sigma) * 100)}\\,\\%`, plain: `${Math.round(overlap(sigma) * 100)} %`}],
      ["правая мода в", {tex: "s_{\\text{real}}", plain: "s_real"}],
      ["у генератора:", {tex: farMode < 0.001 ? "< 0{,}1\\,\\%" : `${fmt(farMode * 100, 1).replace(",", "{,}")}\\,\\%`, plain: `${fmt(farMode * 100, 1)} %`}],
    ];
    lines.forEach((parts, i) => richNote(g, x0, y0 + i * 26, parts));
    const note = sigma < 0.15
      ? ["малый шум: плотности почти не", "пересекаются, каждую точку тянет", "мода, которая сильнее рядом,", "и поле рвётся между модами"]
      : sigma > 0.6
        ? ["большой шум: видны только грубые", "статистики, разность сдвигает", "весь генератор к среднему данных"]
        : ["средний шум: поле гладкое,", "дальняя мода уже вносит вклад,", "генератор растягивается к данным"];
    note.forEach((line, i) => text(g, x0, y0 + 4 * 26 + 10 + i * 19, line, {class: "tick"}));
  }

  function drawScores() {
    const svg = document.getElementById("dmd-scores");
    svg.innerHTML = "";
    svg.setAttribute("viewBox", "0 0 1040 650");
    const g = el("g", {}, svg), sigma = scoresState.sigma;
    const x0 = 60, x1 = 720, px = x => x0 + (x - X_SPAN[0]) / (X_SPAN[1] - X_SPAN[0]) * (x1 - x0);
    drawDensities(svg, g, sigma, px, {y0: 34, h: 150});
    const probesEnd = drawProbes(svg, g, sigma, px, 236);
    drawScoreCurves(svg, g, sigma, px, {y0: probesEnd + 44, h: 230});
    // The readout ends about 240 px right of x0: it must stay inside the 1040-wide viewBox, which the embed clips.
    drawScoreReadout(g, sigma, 785, 60);
    document.getElementById("dmd-sigma-value").textContent = fmt(sigma);
  }

  function setupScores() {
    const slider = document.getElementById("dmd-sigma"), box = document.getElementById("dmd-sigma-presets");
    const mark = () => box.querySelectorAll("button").forEach(b => b.classList.toggle("on", Number(b.dataset.value) === scoresState.sigma));
    tabs("dmd-sigma-presets", SIGMA_PRESETS, {sigma: "0.02"}, "sigma", () => {
      scoresState.sigma = Number(box.querySelector("button.on").dataset.value);
      slider.value = scoresState.sigma;
      drawScores();
    });
    slider.addEventListener("input", () => { scoresState.sigma = Number(slider.value); mark(); drawScores(); });
  }

  // ---- Figure 2: a toy DMD run ----
  // The generator is a piecewise-linear map of z with KNOTS knots; its outputs on fixed normal quantiles are the samples.
  const SIM = {n: 40, knots: 11, zMax: 2.5, steps: 300, lr: 0.01, reg: 0.5, sigmas: grid(0.02, 0.98, 7)};
  const SIM_MODES = {real: "только real score", dm: "real − fake score", reg: "real − fake score + регрессия"};
  const Z = Array.from({length: SIM.n}, (_, i) => bisect(PHI, (i + 0.5) / SIM.n, -6, 6));
  const KNOT_Z = grid(-SIM.zMax, SIM.zMax, SIM.knots - 1);
  const TEACHER_Y = Z.map(teacherMap);
  // Each sample depends on two neighbouring knots: this pair of weights is the generator's Jacobian dG/dθ.
  const BASIS = Z.map(z => {
    const u = (Math.min(SIM.zMax, Math.max(-SIM.zMax, z)) + SIM.zMax) / (2 * SIM.zMax) * (SIM.knots - 1);
    const j = Math.min(SIM.knots - 2, Math.floor(u));
    return [j, u - j];
  });
  const generate = theta => BASIS.map(([j, f]) => theta[j] * (1 - f) + theta[j + 1] * f);
  // DMD starts the generator from the teacher's one-step guess at the largest noise: G(z) = μ_real(z, σ_max).
  const initTheta = () => KNOT_Z.map(z => denoised(z, 0.98, realAt(z, 0.98).score));

  // The same score as cloudAt(...).score without allocations: it runs thousands of times per training step.
  function cloudScore(xt, sigma, centers) {
    const inv = 1 / (2 * sigma * sigma);
    let top = -Infinity;
    for (const c of centers) top = Math.max(top, -(xt - c) * (xt - c) * inv);
    let total = 0, mean = 0;
    for (const c of centers) {
      const r = Math.exp(-(xt - c) * (xt - c) * inv - top);
      total += r;
      mean += r * c;
    }
    return -(xt - mean / total) / (sigma * sigma);
  }

  // Per-sample DMD direction, normalised per noise level as in DMD eq. 8; withFake = false keeps only the teacher term.
  function sampleGradients(xs, withFake) {
    const total = new Array(xs.length).fill(0);
    for (const sigma of SIM.sigmas) {
      const a = alphaOf(sigma), step = new Array(xs.length).fill(0);
      const centers = xs.map(x => a * x);
      let norm = 0;
      xs.forEach((x, i) => GH6.x.forEach((e, q) => {
        const xt = a * x + sigma * e, real = realAt(xt, sigma).score;
        const fake = withFake ? cloudScore(xt, sigma, centers) : 0;
        step[i] += GH6.w[q] * sigma * sigma * (real - fake);
        norm += GH6.w[q] * Math.abs(denoised(xt, sigma, real) - x) / xs.length;
      }));
      step.forEach((v, i) => { total[i] += v / norm / SIM.sigmas.length; });
    }
    return total;
  }
  function simStep(theta, mode) {
    const xs = generate(theta), gx = sampleGradients(xs, mode !== "real");
    if (mode === "reg") xs.forEach((x, i) => { gx[i] += SIM.reg * (TEACHER_Y[i] - x); });
    const grad = new Array(SIM.knots).fill(0);
    BASIS.forEach(([j, f], i) => { grad[j] += gx[i] * (1 - f); grad[j + 1] += gx[i] * f; });
    return theta.map((t, j) => t + SIM.lr * grad[j]);
  }

  const simState = {mode: "dm", step: 0, history: {}, timer: null};
  const historyOf = mode => (simState.history[mode] ??= [initTheta()]);
  function ensureSteps(mode, upTo) {
    const h = historyOf(mode);
    while (h.length <= upTo) h.push(simStep(h[h.length - 1], mode));
    return h;
  }

  function kde(xs, at, bw) {
    let s = 0;
    for (const x of xs) s += Math.exp(-0.5 * ((at - x) / bw) ** 2);
    return s / (xs.length * bw * Math.sqrt(2 * Math.PI));
  }

  function drawSamplesPanel(svg, g, xs, box) {
    const {x0, x1, y0, h} = box, px = x => x0 + (x - X_SPAN[0]) / (X_SPAN[1] - X_SPAN[0]) * (x1 - x0);
    const grid1 = grid(X_SPAN[0], X_SPAN[1], 300);
    const data = grid1.map(x => realAt(x, 0).density), gen = grid1.map(x => kde(xs, x, 0.08));
    const top = Math.max(...data, ...gen) * 1.1, py = v => y0 + h - v / top * h;
    area(g, grid1.map((x, i) => [px(x), py(data[i])]), y0 + h, COLORS.real);
    sketchLine(svg, g, grid1.map((x, i) => [px(x), py(data[i])]), {key: "sim-data", cls: COLORS.real, width: 2});
    area(g, grid1.map((x, i) => [px(x), py(gen[i])]), y0 + h, `${COLORS.fake} dmd-hatch`);
    sketchLine(svg, g, grid1.map((x, i) => [px(x), py(gen[i])]), {key: `sim-gen-${simState.mode}-${simState.step}`, cls: COLORS.fake, width: 2});
    xAxis(g, px, y0 + h, X_SPAN, "выход генератора x");
    xs.forEach((x, i) => el("line", {x1: px(x), x2: px(x), y1: y0 + h + 40, y2: y0 + h + 52, class: "dmd-rug"}, g));
    text(g, px(X_SPAN[0]), y0 + h + 66, `${SIM.n} выходов генератора на фиксированных z`, {class: "tick"});

    const lg = el("g", {class: COLORS.real}, g);
    richNote(lg, px(DATA.mu[0]) - 70, y0 + 16, ["данные: мода", {tex: "70\\,\\%", plain: "70 %"}]);
    richNote(lg, px(DATA.mu[1]) - 10, y0 + 16, ["мода", {tex: "30\\,\\%", plain: "30 %"}]);
    const right = xs.filter(x => x > 0).length;
    text(g, px(X_SPAN[1]), y0 - 14, `у правой моды ${plural(right, "выход", "выхода", "выходов")} из ${SIM.n}`, {class: "note", "text-anchor": "end"});
    return {px, py};
  }

  function drawMapPanel(svg, g, theta, box) {
    const {x0, x1, y0, h} = box, zSpan = [-SIM.zMax, SIM.zMax];
    const pz = z => x0 + (z - zSpan[0]) / (zSpan[1] - zSpan[0]) * (x1 - x0), py = y => y0 + h / 2 - y / 3 * h / 2;
    for (const v of [-3, -2, -1, 0, 1, 2, 3]) {
      el("line", {x1: x0, x2: x1, y1: py(v), y2: py(v), class: v === 0 ? "axisline" : "gridline"}, g);
      text(g, x0 - 6, py(v) + 4, tickLabel(v).replace("-", "−"), {class: "tick", "text-anchor": "end"});
    }
    for (const z of [-2, -1, 0, 1, 2]) text(g, pz(z), y0 + h + 17, tickLabel(z).replace("-", "−"), {class: "tick", "text-anchor": "middle"});
    text(g, x1, y0 + h + 34, "шум z", {class: "tick", "text-anchor": "end"});
    richNote(g, x0, y0 - 14, ["генератор", {tex: "G_\\theta(z)", plain: "G(z)"}]);
    const zs = grid(zSpan[0], zSpan[1], 120);
    sketchLine(svg, g, zs.map(z => [pz(z), py(teacherMap(z))]), {key: "teacher-map", cls: COLORS.real, width: 1.6, dash: [6, 5]});
    sketchLine(svg, g, KNOT_Z.map((z, j) => [pz(z), py(theta[j])]), {key: `map-${simState.mode}-${simState.step}`, cls: COLORS.fake, width: 2.4});
    const tg = el("g", {class: COLORS.real}, g);
    text(tg, pz(-2.3), py(-2.6), "ODE учителя", {class: "tick"});
  }

  function drawSimNote(svg, g, xs, px, py) {
    if (simState.step < SIM.steps) return;
    const right = xs.filter(x => x > 0).length;
    if (simState.mode === "real") {
      const peak = Math.max(...xs.map(x => kde(xs, x, 0.08)));
      sketchEllipse(svg, g, [px(DATA.mu[0]), py(peak) + 30, 80, 70], {key: "note-collapse", tone: COLORS.fake});
      text(g, px(DATA.mu[0]) + 50, py(peak) + 20, "выходы стянулись к пику моды:", {class: "note"});
      text(g, px(DATA.mu[0]) + 50, py(peak) + 40, "разброс в разы меньше, чем у данных", {class: "note"});
    } else if (right === 0) {
      sketchEllipse(svg, g, [px(DATA.mu[1]), py(0.24), 110, 64], {key: "note-missed", tone: COLORS.real});
      text(g, px(DATA.mu[1]), py(0.48) - 34, "эту моду генератор не нашёл", {class: "note", "text-anchor": "middle"});
    }
  }

  function drawSim() {
    const svg = document.getElementById("dmd-training");
    svg.innerHTML = "";
    svg.setAttribute("viewBox", "0 0 1040 400");
    const g = el("g", {}, svg), theta = ensureSteps(simState.mode, simState.step)[simState.step], xs = generate(theta);
    const {px, py} = drawSamplesPanel(svg, g, xs, {x0: 50, x1: 660, y0: 40, h: 240});
    drawMapPanel(svg, g, theta, {x0: 760, x1: 1010, y0: 40, h: 240});
    drawSimNote(svg, g, xs, px, py);
    document.getElementById("dmd-step").value = simState.step;
    document.getElementById("dmd-step-value").textContent = plural(simState.step, "шаг", "шага", "шагов");
  }

  function setupSim() {
    const slider = document.getElementById("dmd-step"), button = document.getElementById("dmd-play");
    slider.max = SIM.steps;
    const stop = () => { cancelAnimationFrame(simState.timer); simState.timer = null; button.textContent = "▶ обучать"; };
    // Computing a step costs a few milliseconds, so playback computes as it goes and caches every step for the slider.
    const tick = () => {
      const start = performance.now();
      do {
        simState.step += 1;
        ensureSteps(simState.mode, simState.step);
      } while (simState.step < SIM.steps && performance.now() - start < 30);
      drawSim();
      simState.timer = simState.step < SIM.steps ? requestAnimationFrame(tick) : (stop(), null);
    };
    button.addEventListener("click", () => {
      if (simState.timer) return stop();
      if (simState.step >= SIM.steps) simState.step = 0;
      button.textContent = "❚❚ пауза";
      simState.timer = requestAnimationFrame(tick);
    });
    slider.addEventListener("input", () => { stop(); simState.step = Number(slider.value); drawSim(); });
    tabs("dmd-modes", SIM_MODES, simState, "mode", () => { stop(); simState.step = 0; drawSim(); });
  }

  // ---- Figure 3: where a multi-step generator gets its training input (DMD2) ----
  const BACKSIM_STEPS = [999, 749, 499, 249];
  const BACKSIM_MODES = {forward: "forward diffusion: вход из данных", backward: "backward simulation: вход из своего прогона"};
  const backState = {mode: "backward", step: 2};
  const sigmaOfStep = t => t / 1000;

  // Steps from..upTo−1 of the 4-step chain; source marks the trained step: null at inference, "data" or "self" in training.
  function drawChain(svg, g, {y, from = 0, upTo, source, key}) {
    const colW = 230, x0 = 70, latent = [26, 70];
    for (let i = from; i < upTo; i++) {
      const cx = x0 + i * colW, sigma = sigmaOfStep(BACKSIM_STEPS[i]);
      const isTarget = i === upTo - 1 && source;
      const tone = i === 0 ? "s4" : isTarget && source === "data" ? COLORS.real : COLORS.fake;
      drawLatent(svg, g, [cx, y, latent[0], latent[1]], {sigma, tone, key: `${key}-in-${i}`});
      mathLabel(g, cx + 13, y + latent[1] + 22, `t = ${BACKSIM_STEPS[i]}`, `t = ${BACKSIM_STEPS[i]}`, "middle", 14);
      const gx = cx + 60;
      sketchRect(svg, g, [gx, y + 20, 44, 30], {key: `${key}-g-${i}`, cls: `shape ${isTarget || !source ? "dmd-accent" : "s4"}`, extra: {fillStyle: "solid"}});
      text(g, gx + 22, y + 40, "G", {class: "note", "text-anchor": "middle"});
      toneArrow(svg, g, [cx + 32, y + 35], [gx - 4, y + 35], `${key}-a1-${i}`, "ink-2");
      drawLatent(svg, g, [gx + 64, y, latent[0], latent[1]], {sigma: 0, tone: COLORS.fake, key: `${key}-out-${i}`});
      mathLabel(g, gx + 77, y + latent[1] + 22, "\\hat{x}", "x̂", "middle", 15);
      toneArrow(svg, g, [gx + 48, y + 35], [gx + 60, y + 35], `${key}-a2-${i}`, "ink-2");
      if (i < upTo - 1) renoiseArc(svg, g, gx + 94, cx + colW - 4, y, `${key}-renoise-${i}`);
    }
  }
  function renoiseArc(svg, g, fromX, toX, y, key) {
    sketch(svg, g, `M${fromX},${y + 35} Q${(fromX + toX) / 2},${y - 6} ${toX},${y + 30}`, {key, width: 1.3, tone: "ink-2", dash: [4, 4]});
    text(g, (fromX + toX) / 2, y - 6, "+ шум", {class: "tick", "text-anchor": "middle"});
  }
  // Notes sit right of the trained step, or end at its right edge when the step is near the figure's right side.
  function stepNote(g, colX, y, lines) {
    const [x, anchor] = colX > 400 ? [colX + 140, "end"] : [colX + 50, "start"];
    lines.forEach((line, k) => typeof line === "string"
      ? text(g, x, y + k * 20, line, {class: "note", "text-anchor": anchor})
      : richNote(g, x, y + k * 20, line, {anchor}));
  }

  function drawBacksim() {
    const svg = document.getElementById("dmd-backsim");
    svg.innerHTML = "";
    svg.setAttribute("viewBox", "0 0 1040 430");
    const g = el("g", {}, svg), i = backState.step;
    text(g, 20, 30, "Вывод: 4 шага, каждый следующий вход — свой выход плюс шум", {class: "row-title"});
    drawChain(svg, g, {y: 50, upTo: 4, source: null, key: "infer"});

    const forward = backState.mode === "forward";
    const title = i === 0 ? "Обучение шага 1: вход — чистый шум, как и на инференсе"
      : forward ? `Обучение шага ${i + 1}: вход — данные, зашумлённые до t = ${BACKSIM_STEPS[i]}`
        : `Обучение шага ${i + 1}: вход — свой прогон шагов 1–${i} без градиента`;
    text(g, 20, 222, title, {class: "row-title"});
    const y = 244, colX = 70 + i * 230;
    if (i === 0) {
      drawChain(svg, g, {y, upTo: 1, source: "self", key: "first"});
      stepNote(g, colX + 200, y + 40, ["на первом шаге обе схемы совпадают"]);
      return;
    }
    if (forward) {
      const dataX = colX - 106;
      drawLatent(svg, g, [dataX, y, 26, 70], {sigma: 0, tone: COLORS.real, key: `fw-data-${i}`});
      text(g, dataX + 13, y + 92, "данные x", {class: "tick", "text-anchor": "middle"});
      renoiseArc(svg, g, dataX + 30, colX - 4, y, `fw-noise-${i}`);
      drawChain(svg, g, {y, from: i, upTo: i + 1, source: "data", key: `fw-${i}`});
      // Tight around the latent only: the row title sits just above it and the t label just below.
      sketchEllipse(svg, g, [colX + 13, y + 35, 58, 90], {key: `fw-mark-${i}`, tone: COLORS.fake});
      stepNote(g, colX, y + 140, ["такого входа на инференсе не бывает:", "там шум кладётся поверх своего x̂"]);
      return;
    }
    drawChain(svg, g, {y, upTo: i + 1, source: "self", key: `bw-${i}`});
    text(g, 70, y + 114, i === 1 ? "шаг 1 без градиента, как на инференсе" : `шаги 1–${i} без градиента, как на инференсе`, {class: "tick"});
    stepNote(g, colX, y + 140, ["градиент только здесь:", ["лосс DMD и GAN на", {tex: "\\hat{x}", plain: "x̂"}, "— цель из GT не нужна"]]);
  }

  function setupBacksim() {
    tabs("dmd-backsim-modes", BACKSIM_MODES, backState, "mode", drawBacksim);
    tabs("dmd-backsim-steps", {0: "шаг 1", 1: "шаг 2", 2: "шаг 3", 3: "шаг 4"}, backState, "step", () => {
      backState.step = Number(backState.step);
      drawBacksim();
    });
  }

  window.dmdFigures = {
    setupScores, drawScores, setupSim, drawSim, setupBacksim, drawBacksim,
    // Exposed for checking the toy numerically outside the browser.
    core: {DATA, realAt, cloudAt, denoised, teacherMap, generate, initTheta, simStep, ensureSteps, SIM, dmdUpdate, dmdNorm, overlap, GEN, GEN_PROBES},
  };
})();
