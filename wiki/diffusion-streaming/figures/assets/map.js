// Figures of the note "Карта работ" (8_papers-map.md). Every global name carries a map/MAP_ prefix:
// the shared helpers live in figures.js, and other notes' scripts must not collide with these names.

const MAP_W = 1040;
const MAP_LANES = [
  {key: "sched", name: "Расписание шума", sub: "лестница, окно, DF", tone: "s4"},
  {key: "hist", name: "История при обучении", sub: "шум, ресэмплинг, DAgger", tone: "s3"},
  {key: "obj", name: "Прогон и цель", sub: "DMD, GAN, MMD", tone: "s2"},
  {key: "grad", name: "Градиент и награды", sub: "через историю, RL", tone: "s2"},
  {key: "long", name: "Длинный горизонт", sub: "прогон длиннее учителя", tone: "s1"},
  {key: "mem", name: "Память и кэш", sub: "sink, RoPE, сжатие", tone: "s1"},
  {key: "inter", name: "Интерактив", sub: "поток, управление, миры", tone: "s4"},
];

const MAP_NOTES = {
  1: "заметка 1, стриминговая генерация",
  2: "заметка 2, exposure bias",
  dmd: "заметка о DMD",
  3: "заметка 3, история при обучении",
  4: "заметка 4, Self Forcing",
  5: "заметка 5, длинный горизонт",
  6: "заметка 6, память и кэш",
  7: "заметка 7, интерактив",
};

// [arXiv id, name, lane, notes, abstract-only, shown label, summary, parent arXiv ids]
const MAP_PAPERS = [
  ["1506.03099", "Scheduled Sampling", "hist", [3], false, true, "Учебный план постепенно заменяет токены GT собственными предсказаниями", []],
  ["1610.09038", "Professor Forcing", "obj", [4], false, true, "Адверсариально выравнивает свободный прогон с teacher-forced; предок GAN-варианта Self Forcing", []],
  ["2309.17453", "StreamingLLM", "mem", [6], false, true, "Attention sink: первые токены держат внимание, и без них скользящее окно ломается", []],
  ["2311.18828", "DMD", "obj", ["dmd"], false, true, "Одношаговый генератор по разности score учителя и онлайн-модели fake", []],
  ["2312.12491", "StreamDiffusion", "inter", [7], false, true, "Батч из входов на разных шагах денойзинга для быстрых преобразований кадров с камеры", []],
  ["2402.09470", "Rolling Diffusion", "sched", [1, 5], false, true, "Скользящее окно, в котором поздние кадры шумнее: лестница для видео", []],
  ["2403.14773", "StreamingT2V", "mem", [], false, false, "Продление видео модулями краткой и долгой памяти от предыдущего блока и опорного кадра", []],
  ["2404.04057", "SiD", "obj", ["dmd"], false, false, "Дистилляция без данных через score identities", ["2311.18828"]],
  ["2405.11473", "FIFO-Diffusion", "sched", [1, 5], false, false, "Диагональный денойзинг очереди кадров уже обученной моделью, без обучения", []],
  ["2405.14867", "DMD2", "obj", ["dmd"], false, true, "DMD без регрессионного лосса, с GAN на реальных данных и обучением на имитированных входах вывода", ["2311.18828"]],
  ["2407.01392", "Diffusion Forcing", "sched", [1, 3], false, true, "Независимый уровень шума на токен: одна модель умеет и teacher forcing, и лестницу", []],
  ["2412.07772", "CausVid", "obj", [1, 4], false, true, "Двунаправленный DiT превращается в причинный 4-шаговый через DMD, контекст в стиле DF", ["2311.18828", "2407.01392"]],
  ["2501.05441", "R3GAN", "obj", [], false, false, "Релятивистский GAN с R1 + R2; лосс AAPT и GAN-варианта Self Forcing", []],
  ["2501.08316", "APT", "obj", [4], false, false, "Одношаговое видео адверсариальным пост-тренингом, дискриминатор из диффузионной сети", []],
  ["2502.06764", "History-Guided VD", "mem", [6], false, false, "DFoT: guidance по истории, сочетание короткого и длинного контекста на инференсе", ["2407.01392"]],
  ["2504.12626", "FramePack", "mem", [6], false, true, "Бюджет токенов истории: свежие кадры подробно, старые сжаты", []],
  ["2504.13074", "SkyReels-V2", "sched", [], false, false, "Чанки с неубывающим шумом для видео неограниченной длины", ["2407.01392"]],
  ["2505.13211", "MAGI-1", "sched", [], false, false, "Чанки с неубывающим шумом для видео неограниченной длины", []],
  ["2506.08009", "Self Forcing", "obj", [4], false, true, "Прогон при обучении и лосс на весь ролик (DMD, SiD, GAN); переломная работа направления", ["2412.07772", "1610.09038"]],
  ["2506.09350", "AAPT", "obj", [4, 5], false, true, "Student forcing с GAN: 1 NFE на латент, прогоны до минуты с оценкой по отрезкам", ["2501.08316", "2501.05441"]],
  ["2507.03745", "StreamDiT", "inter", [7], false, true, "Буфер, где группы кадров одновременно проходят разные стадии денойзинга", ["2407.01392"]],
  ["2508.13009", "Matrix-Game 2.0", "inter", [7], false, true, "Self forcing с DMD для управляемого мира: 25 FPS, минутные прогоны", ["2506.08009"]],
  ["2509.22622", "LongLive", "long", [5, 7], false, true, "Прогон до 60 с, DMD только на новый отрезок; смена промпта с пересчётом кэша", ["2506.08009"]],
  ["2509.25161", "Rolling Forcing", "long", [5, 6], false, true, "Лестница из чанков на собственных прогонах плюс sink с переиндексацией RoPE", ["2506.08009", "2402.09470", "2309.17453"]],
  ["2510.02283", "Self-Forcing++", "long", [5], false, true, "Учитель оценивает случайные отрезки длинного прогона ученика; до 4 мин 15 с", ["2506.08009", "2506.09350"]],
  ["2510.09212", "SVI", "hist", [3], false, true, "Error-Recycling Fine-Tuning: собственные ошибки DiT подаются во вход обучения", []],
  ["2511.07399", "StreamDiffusionV2", "inter", [7], false, false, "Видеомодель с историей и планирование вычислений под срок выдачи каждого кадра", ["2312.12491"]],
  ["2511.20649", "Infinity-RoPE", "mem", [6], false, false, "Подвижная временная система отсчёта для RoPE", []],
  ["2511.23429", "GameCraft-2", "inter", [7], false, false, "Self forcing для продления видео, пересчёт кэша при смене действия", ["2506.08009"]],
  ["2512.03520", "FloodDiffusion", "sched", [1], false, true, "Лестница для движения (motion): латенты выходят по одному с треугольным расписанием", ["2402.09470"]],
  ["2512.04040", "RELIC", "inter", [6, 7], false, false, "Сжатая память в KV-cache, учитель дообучен за пределы 5 с", []],
  ["2512.04678", "Reward Forcing", "mem", [6, 7], false, false, "Sink из первых кадров ведёт к копированию; EMA-Sink и DMD, взвешенный наградой за динамику", ["2309.17453"]],
  ["2512.05081", "Deep Forcing", "mem", [6, 7], false, false, "Большой sink из 10 латентов с выравниванием фазы RoPE", ["2309.17453"]],
  ["2512.12080", "BAgger", "hist", [3], false, true, "DAgger по обращённым во времени прогонам с обычным лоссом DF", ["2407.01392"]],
  ["2512.14614", "WorldPlay", "inter", [6, 7], false, true, "Восстановленная память контекста и выравнивание контекста учителя и ученика", []],
  ["2512.15702", "Resampling Forcing", "hist", [3], false, true, "История GT зашумляется и очищается текущей моделью; учитель не нужен", ["2407.01392"]],
  ["2601.16933", "Reward-Forcing", "grad", [], true, false, "Награда вместо тяжёлой дистилляции (другая работа, не Reward Forcing)", []],
  ["2602.02214", "Causal Forcing", "obj", [], true, false, "Авторегрессионный учитель для ODE-инициализации вместо двунаправленного", ["2412.07772"]],
  ["2602.04789", "Light Forcing", "mem", [], true, false, "Ускорение вывода: 27,4 FPS на RTX 5090", []],
  ["2602.06028", "Context Forcing", "long", [3, 5], true, false, "Учитель с длинным контекстом и памятью Slow-Fast вместо 5-секундного", []],
  ["2602.07775", "Rolling Sink", "mem", [6, 7], false, true, "Отказы за 5-секундным горизонтом объяснены расхождением кэша при обучении и выводе", ["2506.08009"]],
  ["2602.24289", "Mode Seeking meets Mean Seeking", "long", [5], true, false, "Глобальная flow-matching голова на длинных видео и локальная DMD-голова по окнам", []],
  ["2603.11647", "OmniForcing", "inter", [], true, false, "Совместный self forcing для аудио и видео, аудио-sink", []],
  ["2603.17461", "AR-CoPO", "grad", [], true, false, "Локальный контрастный GRPO на развилке чанка", []],
  ["2604.03118", "Salt", "obj", [], true, false, "Self-consistent DMD при 2–4 NFE", []],
  ["2604.08995", "Matrix-Game 3.0", "inter", [3], true, false, "Error-aware training: свои несовершенные кадры подаются обратно ещё до дистилляции", ["2508.13009"]],
  ["2604.21221", "Sparse Forcing", "mem", [], true, false, "Ускорение стримингового инференса", []],
  ["2605.13111", "Pyramid Forcing", "mem", [], true, false, "Политика кэша; VBench-Long Self Forcing на 60 с: 77,87 → 81,21", []],
  ["2605.14382", "Delta Forcing", "long", [], true, false, "После смены условия надзор учителя ограничен доверительной областью", []],
  ["2605.15141", "Causal Forcing++", "obj", [], true, false, "1–2 шага после causal consistency distillation", ["2602.02214"]],
  ["2605.22717", "Live Music DM", "inter", [7], false, false, "Тот же поток блоков с KV-cache для музыки, управление музыканта на лету", []],
  ["2605.23458", "One-Forcing", "obj", [], false, false, "DMD плюс вспомогательный GAN для одношаговой AR-генерации", []],
  ["2606.03972", "AAD-1", "obj", [], false, false, "Причинный генератор с двунаправленным клиповым дискриминатором после разогрева DMD", []],
  ["2606.18478", "Data-Forcing", "obj", [], true, false, "Расхождение учителя с реальными данными против коллапса мод и пересвета DMD", []],
  ["2606.25473", "Causal-rCM", "obj", [], true, false, "Consistency models с teacher forcing как инициализация DMD", []],
  ["2607.05376", "MV-Forcing", "inter", [], true, false, "Многовидовой self forcing", []],
  ["2607.08766", "OPSD-V", "obj", [], true, false, "Учитель оценивает состояния ученика при более чистом кэше", []],
  ["2607.20368", "Self Gradient Forcing", "grad", [4], true, true, "KV контекста пересчитывается с градиентом во втором, параллельном проходе", []],
  ["2608.05237", "In-Context Forcing", "hist", [3], false, false, "Чистые прошлые кадры дают модели ярлыки; контекст с убывающим шумом", []],
  ["2608.10439", "Stream Forcing", "hist", [3], false, false, "Распределение уровней шума при обучении постепенно сводится к выводному", []],
  ["2609.09123", "Mask Forcing", "obj", [], true, false, "Маски подмешивают в прогон более чистый сигнал против пересвета", []],
  ["2609.19729", "Recency Forcing", "mem", [], true, false, "Ещё одна политика чтения и обновления кэша", []],
  ["2609.35491", "Elastic Forcing", "obj", [], true, true, "MMD в замороженных самообученных признаках против эталонных видео, без учителя", []],
  ["2609.38114", "Self-Aligned Forcing", "grad", [4], true, false, "История с того же шага денойзинга остаётся дифференцируемой", []],
  ["2609.38562", "LongTake", "long", [5], true, false, "Teacher forcing на длинных реальных видео как инициализация DMD", []],
  ["2609.40037", "Radian", "obj", [], false, false, "DMD плюс hinge GAN на замороженных признаках DINOv2-S", []],
  ["2610.10429", "SGF+", "grad", [], true, false, "Денойзинг и запись контекста получают раздельные параметры; стрим до 24 ч", ["2607.20368"]],
  ["2610.11479", "Optica", "hist", [], true, false, "Conditional Residual Prediction: история даёт только остаток поверх предсказания без неё", []],
  ["2610.11756", "Memory Forcing", "mem", [], true, false, "Ещё одна политика чтения и обновления кэша", []],
  ["2610.12156", "Connected Self Forcing", "grad", [4], true, false, "Shortcut gradient replay между чанками", []],
  ["2610.14553", "AGF", "long", [2, 5], true, true, "Adversarial Gradient Forcing: возмущения своей истории по градиентам DMD", []],
  ["2610.18289", "LongForcing", "long", [5], true, false, "Учитель с удлинённым горизонтом для world models; стресс-тесты до 24 ч", []],
  ["2610.22347", "Speculative Forcing", "mem", [], true, false, "Ускорение стримингового инференса", []],
  ["2610.25634", "Clean Forcing", "hist", [3], false, true, "LoRA-корректор регрессирует контрфактический разрыв скорости, DAgger без реальных видео", []],
  ["2610.25666", "Fréchet Forcing", "hist", [3], false, false, "Flow matching после своей истории с якорем на реальных данных и расстояниями Фреше", []],
  ["2610.30861", "Direct Forcing", "obj", [], true, false, "Один этап вместо ODE и DMD, MMD по прогону", []],
  ["2610.33589", "Mix Forcing", "inter", [], true, false, "Причинное предобучение с MoBA, затем 14B в 4 шага; час без деградации", []],
  ["2610.35594", "SF²", "obj", [], true, false, "Предсказательный лосс представлений поверх DMD", []],
].map(([id, name, lane, notes, abstract, label, sum, parents]) =>
  ({id, name, lane, notes, abstract, label, sum, parents}));

const MAP_START = {y: 2023, m: 9}, MAP_END = {y: 2026, m: 12};
const MAP_ROOTS_BEFORE = 2023;  // papers before MAP_START go to the "roots" column
const mapState = {view: "all"};

function mapDate(id) {
  const yy = Number(id.slice(0, 2)), mm = Number(id.slice(2, 4));
  return {y: 2000 + yy, m: mm};
}

function mapMonthIndex({y, m}) { return (y - MAP_START.y) * 12 + (m - MAP_START.m); }

function mapMonthName({y, m}) {
  const names = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
  return `${names[m - 1]} ${y}`;
}

function mapTip(p, lane) {
  const where = p.notes.length
    ? `Где в серии: ${p.notes.map(n => MAP_NOTES[n]).join("; ")}.`
    : "В заметках серии не разбирается.";
  const flag = p.abstract ? "<br><em>(а) — описание по аннотации, числа не перепроверены.</em>" : "";
  return `<strong>${p.name}</strong> · ${mapMonthName(mapDate(p.id))} · arXiv ${p.id}<br>` +
    `${lane.name}. ${p.sum}.<br>${where}${flag}`;
}

function mapHover(node, html) {
  node.addEventListener("mousemove", ev => showTip(ev, html));
  node.addEventListener("mouseleave", hideTip);
}

function mapLayout() {
  const labelX = 20, rootsX = 262, x0 = 320, x1 = MAP_W - 16;
  const span = mapMonthIndex(MAP_END);
  const x = d => d.y < MAP_ROOTS_BEFORE ? rootsX : x0 + (x1 - x0) * mapMonthIndex(d) / span;
  const lanes = [];
  let top = 58;
  for (const lane of MAP_LANES) {
    const items = MAP_PAPERS.filter(p => p.lane === lane.key);
    const stacks = {};
    for (const p of items) {
      const d = mapDate(p.id), slot = d.y < MAP_ROOTS_BEFORE ? "roots" : mapMonthIndex(d);
      p.stack = (stacks[slot] = (stacks[slot] ?? -1) + 1);
      p.x = x(d);
    }
    const depth = Math.max(...Object.values(stacks)) + 1;
    const labelRows = 3, dotTop = top + 16 + labelRows * 14;
    let k = 0;
    for (const p of items) {
      p.y = dotTop + p.stack * 13;
      if (p.label) p.labelRow = k++ % labelRows;
    }
    const height = dotTop - top + depth * 13 + 8;
    lanes.push({lane, top, height});
    top += height + 6;
  }
  return {labelX, rootsX, x0, x1, x, lanes, bottom: top};
}

function mapAxis(g, L) {
  for (let y = MAP_START.y; y <= MAP_END.y; y++) {
    for (const m of [1, 7]) {
      const d = {y, m}, i = mapMonthIndex(d);
      if (i < 0 || i > mapMonthIndex(MAP_END)) continue;
      const xx = L.x(d);
      el("line", {x1: xx, x2: xx, y1: 46, y2: L.bottom, class: "gridline"}, g);
      text(g, xx, 38, m === 1 ? String(y) : "июль", {class: m === 1 ? "note" : "tick", "text-anchor": "middle"});
    }
  }
  text(g, L.rootsX, 38, "корни", {class: "tick", "text-anchor": "middle"});
  text(g, L.rootsX, 52, "2015–2016", {class: "tick", "text-anchor": "middle"});
  const sf = L.x(mapDate("2506"));
  el("line", {x1: sf, x2: sf, y1: 16, y2: L.bottom, class: "guide"}, g);
  text(g, sf + 6, 16, "Self Forcing и AAPT, июнь 2025", {class: "tick"});
}

function mapEdges(svg, g, byId) {
  for (const p of MAP_PAPERS) {
    for (const parentId of p.parents) {
      const q = byId[parentId];
      if (!q) continue;
      const mx = (q.x + p.x) / 2;
      sketch(svg, g, `M ${q.x} ${q.y} C ${mx} ${q.y}, ${mx} ${p.y}, ${p.x} ${p.y}`,
        {key: `map-edge-${q.id}-${p.id}`, width: 1, tone: "ink-2", roughness: 0.6});
    }
  }
}

function mapLabel(g, p) {
  const ly = p.y - (p.stack * 13) - 14 - (2 - p.labelRow) * 14;
  const nearEnd = p.x > MAP_W - 130;
  el("line", {x1: p.x, x2: p.x, y1: ly + 3, y2: p.y - 6, class: "guide"}, g);
  text(g, p.x + (nearEnd ? -3 : 3), ly, p.name, {class: "note", "text-anchor": nearEnd ? "end" : "start"});
}

function drawPapersMap() {
  const svg = document.getElementById("map-timeline");
  svg.innerHTML = "";
  const L = mapLayout(), g = el("g", {}, svg);
  const byId = Object.fromEntries(MAP_PAPERS.map(p => [p.id, p]));
  for (const {lane, top, height} of L.lanes) {
    el("rect", {x: 12, y: top, width: MAP_W - 24, height, rx: 8, style: "fill: var(--surface-0); opacity: .55"}, g);
    text(g, L.labelX, top + 22, lane.name, {class: "row-title"});
    text(g, L.labelX, top + 40, lane.sub, {class: "tick"});
  }
  mapAxis(g, L);
  const edges = el("g", {style: `opacity: ${mapState.view === "all" ? 0.55 : 0.25}`}, g);
  mapEdges(svg, edges, byId);
  const lanesByKey = Object.fromEntries(MAP_LANES.map(l => [l.key, l]));
  for (const p of MAP_PAPERS) {
    const lane = lanesByKey[p.lane];
    const dim = mapState.view === "series" && !p.notes.length;
    const pg = el("g", {style: dim ? "opacity: .2" : ""}, g);
    if (p.abstract) sketchDot(svg, pg, [p.x, p.y], {key: `map-${p.id}`, cls: `shape ${lane.tone}`, size: 10});
    else sketchDot(svg, pg, [p.x, p.y], {key: `map-${p.id}`, cls: `dot ${lane.tone}`, size: 11});
    if (p.label) mapLabel(pg, p);
    mapHover(el("circle", {cx: p.x, cy: p.y, r: 8, class: "hit"}, pg), mapTip(p, lane));
  }
  svg.setAttribute("viewBox", `0 0 ${MAP_W} ${L.bottom + 6}`);
}

function initPapersMap() {
  tabs("map-view", {all: "все работы", series: "разобранные в серии"}, mapState, "view", drawPapersMap);
  drawPapersMap();
}
