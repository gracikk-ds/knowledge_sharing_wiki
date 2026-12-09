// Figures for the "Работы этой ветки" section of the history-in-training note.
// Relies on figures.js and history.js (histDrawCell, histNormal); every name here starts with hb/HB_.

const HB_W = 1040;
const hbArrow = (svg, g, [sx, sy], [ex, ey], key) => arrow(svg, g, [sx, sy], [(sx + ex) / 2, (sy + ey) / 2], [ex, ey], key);

function hbBox(svg, g, [x, y, w, h], label, key, cls = "note") {
  sketch(svg, g, roundedRect(x, y, w, h, 8), {key, width: 1.4});
  text(g, x + w / 2, y + h / 2 + 5, label, {"text-anchor": "middle", class: cls});
}

// A legend of plain latents: [{sigma, err, tone}, label] pairs.
function hbLegend(svg, g, items) {
  let x = 20;
  items.forEach(([cell, label], k) => {
    histDrawCell(svg, g, cell, [x, 6, 14, 18], `hb-legend-${k}`);
    const node = text(g, x + 22, 21, label, {class: "tick"});
    x += 22 + node.getComputedTextLength() + 26;
  });
}

// ---- Stream Forcing: noise levels per frame move from independent draws to the inference ladder ----
// Illustration: logit-normal levels around a mode that slides from 1/2 to the ladder, AR(1) correlation in logit space.
const HB_STREAM = {x0: 170, step: 64, cell: 56, H: 50, top: 60, rowGap: 72, frames: 12, samples: 3, infGap: 24, height: 420};
const HB_STREAM_STAGES = {
  start: {tab: "начало обучения", p: 0, note: "уровни шума у кадров независимы, как в Diffusion Forcing"},
  mid: {tab: "середина", p: 0.5, note: "мода каждого кадра сдвигается к лестнице, соседние кадры связаны сильнее"},
  end: {tab: "конец обучения", p: 1, note: "уровни почти совпадают с лестницей инференса"},
};
const hbStreamState = {stage: "start"};
const hbLogit = v => Math.log(v / (1 - v));
const hbSigmoid = v => 1 / (1 + Math.exp(-v));

// The same Gaussian draws for every stage, so switching tabs shows one sample moving towards the ladder.
const hbStreamDraws = Array.from({length: HB_STREAM.samples}, (_, s) => {
  const rand = mulberry32(41 + s);
  return Array.from({length: HB_STREAM.frames}, () => histNormal(rand));
});

const hbLadder = t => (t + 1) / (HB_STREAM.frames + 1);

function hbStreamLevels(draws, p) {
  const rho = 0.95 * p, spread = 1.1 * (1 - p) + 0.08 * p;
  let u = 0;
  return draws.map((z, t) => {
    u = t === 0 ? z : rho * u + Math.sqrt(1 - rho * rho) * z;
    const mode = (1 - p) * 0.5 + p * hbLadder(t);
    return hbSigmoid(hbLogit(mode) + spread * u);
  });
}

function hbStreamRow(svg, g, levels, y, label, key, tone = "s3") {
  const {x0, step, cell, H} = HB_STREAM;
  text(g, 20, y + H / 2 + 5, label, {class: "tick"});
  levels.forEach((sigma, t) => {
    histDrawCell(svg, g, {sigma, err: 0, tone}, [x0 + t * step, y, cell, H], `${key}-${t}`);
    const hit = el("rect", {x: x0 + t * step, y, width: cell, height: H, class: "hit"}, g);
    hit.addEventListener("mousemove", ev => showTip(ev, `кадр ${t + 1} · уровень шума ${fmt(sigma, 2)}`));
    hit.addEventListener("mouseleave", hideTip);
  });
}

function drawHbStream() {
  const svg = document.getElementById("history-stream");
  svg.innerHTML = "";
  const g = el("g", {}, svg), {x0, step, cell, H, top, rowGap, frames, samples, infGap} = HB_STREAM;
  const stage = HB_STREAM_STAGES[hbStreamState.stage];
  hbLegend(svg, g, [[{sigma: 0, err: 0, tone: "s3"}, "кадр из GT"], [{sigma: 0, err: 0, tone: "s1"}, "свой кадр"], [{sigma: 1, err: 0, tone: "s3"}, "шум"]]);
  hbStreamDraws.forEach((draws, s) => hbStreamRow(svg, g, hbStreamLevels(draws, stage.p), top + s * rowGap, `пример ${s + 1}`, `hb-stream-${hbStreamState.stage}-${s}`));
  const infY = top + samples * rowGap + infGap;
  el("line", {x1: 20, x2: x0 + frames * step, y1: infY - infGap / 2 - 4, y2: infY - infGap / 2 - 4, class: "guide"}, g);
  hbStreamRow(svg, g, Array.from({length: frames}, (_, t) => hbLadder(t)), infY, "инференс: лестница", "hb-stream-inf", "s1");
  text(g, x0, infY + H + 26, "кадры окна →", {class: "tick"});
  text(g, x0 + frames * step - 8, infY + H + 26, "история — кадры из GT с шумом, лосс — flow matching к GT", {class: "tick", "text-anchor": "end"});
  text(g, x0, infY + H + 56, stage.note, {class: "note"});
  svg.setAttribute("viewBox", `0 0 ${HB_W} ${HB_STREAM.height}`);
}

function setupHbStream() {
  const options = Object.fromEntries(Object.entries(HB_STREAM_STAGES).map(([key, stage]) => [key, stage.tab]));
  tabs("history-stream-stage", options, hbStreamState, "stage", drawHbStream);
}

// ---- Optica: Conditional Residual Prediction — one network, a history-free branch and a residual branch (Fig. 1a) ----
const HB_CRP = {rowA: 60, rowB: 210, H: 50, cell: 44, x0: 20, block0: 220, blockStep: 104, blockW: 84, blocks: 4, out: 650, height: 320};

function hbCrpRow(svg, g, y, withHistory, key) {
  const {H, cell, x0, block0, blockStep, blockW, blocks} = HB_CRP;
  [0, 1].forEach(k => {
    const x = x0 + k * (cell + 8);
    if (withHistory) histDrawCell(svg, g, {sigma: 0, err: 0, tone: "s3"}, [x, y, cell, H], `${key}-hist-${k}`);
    else sketch(svg, g, roundedRect(x, y, cell, H, 4), {key: `${key}-masked-${k}`, tone: "s4", dash: [5, 5], width: 1.1});
  });
  histDrawCell(svg, g, {sigma: 0.6, err: 0, tone: "s3"}, [x0 + 2 * (cell + 8) + 10, y, cell, H], `${key}-cur`);
  bracket(svg, g, x0, x0 + 2 * cell + 8, y + H + 10, withHistory ? "история" : "история скрыта", {key: `${key}-hist-b`});
  const inEnd = x0 + 3 * (cell + 8) + 10;
  hbArrow(svg, g, [inEnd, y + H / 2], [block0 - 6, y + H / 2], `${key}-in`);
  for (let b = 0; b < blocks; b++) {
    const x = block0 + b * blockStep;
    hbBox(svg, g, [x, y, blockW, H], `блок ${b + 1}`, `${key}-block-${b}`, "");
    if (b < blocks - 1) hbArrow(svg, g, [x + blockW + 3, y + H / 2], [x + blockStep - 3, y + H / 2], `${key}-link-${b}`);
  }
  const last = block0 + (blocks - 1) * blockStep + blockW;
  hbArrow(svg, g, [last + 4, y + H / 2], [HB_CRP.out - 8, y + H / 2], `${key}-out`);
}

function drawHbCrp() {
  const svg = document.getElementById("history-optica");
  svg.innerHTML = "";
  const g = el("g", {}, svg), {rowA, rowB, H, block0, blockStep, blockW, blocks, out} = HB_CRP;
  text(g, 20, rowA - 16, "ветвь без истории", {class: "row-title"});
  text(g, 20, rowB - 16, "ветвь с историей", {class: "row-title"});
  hbCrpRow(svg, g, rowA, false, "hb-crp-free");
  hbCrpRow(svg, g, rowB, true, "hb-crp-cond");
  for (let b = 0; b < blocks; b++) {
    const cx = block0 + b * blockStep + blockW / 2;
    hbArrow(svg, g, [cx, rowA + H + 6], [cx, rowB - 8], `hb-crp-add-${b}`);
    text(g, cx + 8, (rowA + H + rowB) / 2 + 5, "+", {class: "note"});
  }
  const midY = (rowA + H + rowB) / 2;
  text(g, out, midY - 4, "скрытые состояния добавляют", {class: "tick"});
  text(g, out, midY + 14, "после каждого блока, без градиента", {class: "tick"});
  text(g, out, rowA + 20, "предсказание без истории", {class: "note"});
  text(g, out, rowA + 40, "лосс: сразу к GT", {});
  text(g, out, rowB + 20, "остаток от истории", {class: "note"});
  text(g, out, rowB + 40, "лосс: без истории + остаток к GT", {});
  text(g, block0, rowB + H + 44, "одна сеть, общие веса", {class: "tick"});
  svg.setAttribute("viewBox", `0 0 ${HB_W} ${HB_CRP.height}`);
}
