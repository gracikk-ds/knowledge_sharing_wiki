# Метрики качества в Super-Resolution

Обучили SR-модель: на входе видео в низком качестве (LQ), на выходе апскейл (SR). Возникает вопрос: как понять, что выход хороший? Ответ зависит от того, есть ли у нас эталон.

Если деградацию мы сделали сами (взяли HR-видео, ужали, добавили шум и компрессию), то оригинал на руках, и SR можно сравнивать с этим ground truth (GT) попиксельно. Если же видео пришло из реального мира уже битым, никакого GT нет: судить выход придётся самого по себе. Это главная ось, по которой делятся метрики: **full-reference** (нужен GT) против **no-reference** (он не нужен, метрика смотрит только на выход).

Глубже лежит вещь, из-за которой одной метрикой не обойтись. Даже когда GT есть, «попиксельно близко к GT» и «выглядит резко и реалистично» это разные и часто конфликтующие цели. Модель, минимизирующая ошибку к GT, выдаёт сглаженную усреднённую картинку (про корень этого ниже), а модель, дорисовывающая правдоподобную текстуру, по пикселям от GT уезжает. Это perception-distortion tradeoff[1], и почти вся структура метрик растёт из него.

> **Картинка (ещё не сгенерирована):** `wiki/metrics/figures/sr-metrics/sr-metrics-reference-split.prompt.md`
>
> Под картинкой: один и тот же SR-выход оценивается двумя путями. На синтетике LQ получен деградацией известного HR, поэтому GT есть и доступны full-reference метрики. На real-world входе GT никогда не существовал, остаются только no-reference метрики.

**Три оси классификации.** Помимо reference/no-reference, метрику полезно класть на три оси, по ним понятно, что она вообще ловит. Первая это **level**: на чём считаем. Бывает *frame-level* (покадрово, потом усредняем), *temporal* (смотрит на согласованность между кадрами, на движение) и *subjective* (люди ставят оценки). Вторая это **computation**: *pixel-based* (явная формула над пикселями) или *DL* (прогон через обученную сеть). Третья это **evaluation intent**, и она самая содержательная: *fidelity* (насколько выход совпадает с пиксельно-точным GT), *perceptual quality* (насколько резко и приятно человеку) и *realism* (похожа ли дорисованная деталь на настоящее видео, а не на AI-шум).

Эти оси ортогональны reference-оси: бывают full-reference fidelity-метрики (PSNR) и full-reference perceptual (LPIPS), бывают no-reference perceptual (DOVER) и no-reference realism (NIQE). Дальше идём по reference-оси как по главной, а intent проговариваем у каждой метрики.

### Full-reference метрики

Здесь GT есть, и метрика это функция $m(\text{SR}, \text{GT})$. Делятся по тому, что они считают похожестью.

**PSNR (Peak Signal-to-Noise Ratio).** ↑, frame-level, pixel-based, fidelity. Самая прямолинейная: меряет среднеквадратичную ошибку и переводит её в децибелы. Пусть $I$ это GT-кадр, $K$ это SR-кадр размера $m \times n$, тогда

$$
\text{MSE} = \frac{1}{mn} \sum_{i,j} \big[I(i,j) - K(i,j)\big]^2, \qquad \text{PSNR} = 10 \log_{10} \frac{\text{MAX}_I^2}{\text{MSE}}
$$

Здесь $\text{MAX}_I$ это максимально возможное значение пикселя (255 для 8 бит). Для RGB MSE суммируется по трём каналам и делится на их число. Интуиция: чем меньше попиксельная ошибка, тем выше PSNR (бесконечность при идеальном совпадении), типичные значения 20-40 дБ. Проблема в том что MSE усредняет по пикселям и ничего не знает про структуру: сдвиг яркости на константу и реалистичный шум она штрафует сильно, а размытие почти не штрафует. Поэтому PSNR любит сглаженный выход и плохо коррелирует с тем, что видит человек.

**SSIM (Structural Similarity Index).** ↑, $[0,1]$, frame-level, pixel-based, fidelity. Идея в том что деградация это изменение структуры, а не просто попиксельная разница. SSIM сравнивает два окна $x$ (GT) и $y$ (SR) по трём составляющим:

$$
\text{SSIM}(x,y) = l(x,y)^\alpha \cdot c(x,y)^\beta \cdot s(x,y)^\gamma
$$

где $l$ это сравнение яркостей (через средние $\mu_x, \mu_y$), $c$ это сравнение контраста (через дисперсии $\sigma_x, \sigma_y$), $s$ это структурная корреляция (через ковариацию $\sigma_{xy}$); $\alpha,\beta,\gamma$ это веса (обычно 1). Каждый член это дробь вида $(2\mu_x\mu_y + c_1)/(\mu_x^2+\mu_y^2+c_1)$ с маленькими константами $c_i$ против деления на ноль. Считается по скользящему окну (11×11 гаусс, $\sigma=1.5$) и усредняется. В SSIM встроены два перцептивных эффекта: luminance masking (искажения менее заметны в ярких зонах) и contrast masking (искажения прячутся в текстуре). На блюре SSIM падает заметнее, чем PSNR, но это всё ещё fidelity-метрика, и реалистичную дорисовку она тоже наказывает.

**MS-SSIM (Multi-Scale SSIM).** ↑. SSIM на одном масштабе зависит от того, с какого расстояния смотришь: высокочастотный артефакт виден вблизи и пропадает издалека. MS-SSIM считает structural similarity на пирамиде из $M$ downscale-версий и перемножает по масштабам:

$$
\text{MS-SSIM}(x,y) = [l_M(x,y)]^{\alpha_M} \prod_{j=1}^{M} [c_j(x,y)]^{\beta_j}\,[s_j(x,y)]^{\gamma_j}
$$

Здесь structural ($s_j$) и contrast ($c_j$) члены берутся на каждом масштабе $j$, а luminance ($l_M$) только на самом грубом масштабе $M$, который играет роль «самой дальней дистанции просмотра». Практически устойчивее обычного SSIM и чаще встречается в видео-бенчмарках.

**LPIPS (Learned Perceptual Image Patch Similarity)[2].** ↓, frame-level, DL, perceptual. Тут уходим от пикселей к фичам. Наблюдение: глубокие CNN, обученные на классификацию, внутри развивают фильтры, похожие на человеческое зрение. LPIPS прогоняет GT и SR через предобученную сеть (AlexNet или VGG), берёт активации с нескольких слоёв и считает взвешенную $L_2$-дистанцию между ними. Веса не случайные: они подобраны на датасете BAPPS, где люди в парном сравнении (2AFC) голосовали, какая из двух искажённых картинок ближе к оригиналу. Ниже значит перцептивно ближе. Почему это важно для SR: PSNR и SSIM штрафуют GAN-текстуры (травинки, поры кожи), если те не совпали с GT по пикселям, а LPIPS прощает сдвиг текстуры, если она перцептивно правильная. Поэтому LPIPS это де-факто стандарт для генеративного SR.

**DISTS (Deep Image Structure and Texture Similarity)[3].** ↓, full-reference, DL, perceptual. Развивает LPIPS: тоже фичи (VGG-16 с пяти слоёв), но поверх них применяет SSIM-логику. Считает отдельно structure similarity (корреляция фич, «формы совпадают») и texture similarity (глобальная статистика, среднее и дисперсия фич), затем взвешенную сумму по слоям. Веса подобраны так, чтобы метрика была инвариантна к ресэмплингу текстуры: две разные, но статистически одинаковые травы дадут высокую похожесть. Это ровно то, чего не хватает PSNR.

**VMAF (Video Multi-Method Assessment Fusion)[4].** ↑, $[0,100]$, full-reference, DL, perceptual. От Netflix. Ансамбль: SVM-регрессор, обученный на больших данных человеческих оценок (MOS), объединяет фичи трёх типов: VIF (visual information fidelity, потеря информации на нескольких масштабах), DLM (detail loss metric, потеря видимых деталей) и Motion (средняя межкадровая разница яркости). Индустриальный стандарт для оценки QoE (quality of experience) у стриминга.

**ERQA (Edge Restoration Quality Assessment)[5].** ↑, full-reference. Смотрит только на края. Детектит рёбра (Canny) на GT и SR, выравнивает их с учётом субпиксельных сдвигов и считает edge recall (сколько настоящих рёбер GT восстановлено, низкий значит модель замыливает) и edge precision (сколько рёбер SR реально существуют, низкий значит модель галлюцинирует фейковые края), затем F-score. Полезна, потому что прямо разделяет два провала SR: пересглаживание и hallucination.

**CER (Color Error Rate).** ↓, full-reference, pixel-based, fidelity. SR-модели, гоняясь за резкостью, иногда «подтекают» цветом или сдвигают баланс белого. CER переводит GT и SR в CIELAB (где цвет отделён от яркости), считает евклидову $\Delta E$ по пикселям и долю пикселей, превысивших порог заметности. Узкая, но ловит специфический артефакт.

**FID и FVD (Fréchet Inception / Video Distance)[6].** ↓, DL, realism. Особый вид reference: сравнивает не пару $(\text{SR}, \text{GT})$, а распределения. Прогоняет набор реальных и набор сгенерированных кадров через предобученную сеть (Inception-v3 для FID, I3D с 3D-свёртками для FVD), моделирует фичи как гауссианы и считает дистанцию Фреше (Wasserstein-2 между гауссами):

$$
d^2 = \lVert \mu_r - \mu_g \rVert^2 + \mathrm{Tr}\!\left( \Sigma_r + \Sigma_g - 2(\Sigma_r \Sigma_g)^{1/2} \right)
$$

где $\mu_r, \Sigma_r$ это среднее и ковариация фич реального набора, $\mu_g, \Sigma_g$ это то же для сгенерированного. Ловит два провала: «пластиковые» нереалистичные текстуры (распределения фич разъедутся) и mode collapse (если SR выдаёт одну и ту же текстуру на все деревья, ковариация $\Sigma_g$ схлопывается). FID и FVD нужен только набор реальных кадров, а не выровненная пара, поэтому это «reference на уровне распределения», а не попиксельный GT. FVD к тому же смещён в сторону image quality, потому что I3D учился на action recognition и тащит объекты сильнее, чем плавность движения.

**tOF (Temporal Optical Flow error).** ↓, temporal, pixel-based, fidelity, full-reference. Меряет «дрожание» (tOF и tLP ниже идут из TecoGAN). Считает optical flow (поле скоростей пикселей) на GT-видео и на SR-видео и сравнивает их:

$$
\text{tOF} = \sqrt{(u_{\text{ref}} - u_{\text{sr}})^2 + (v_{\text{ref}} - v_{\text{sr}})^2}
$$

где $(u,v)$ это вектор движения пикселя. Усредняется по пикселям и кадрам. Идея: если SR делает резкие кадры, но чуть по-разному двигает объект от кадра к кадру, видео «стробит», и tOF это ловит, а покадровые метрики нет.

**tLP (Temporal LPIPS).** ↓, temporal, DL, perceptual, full-reference. Ловит перцептивное мерцание: модель может делать каждый кадр отлично (низкий LPIPS), но реконструировать текстуру чуть по-разному в соседних кадрах, и при проигрывании она «кипит». tLP сравнивает перцептивное изменение между соседними кадрами у SR и у GT:

$$
\text{tLP} = \big\lvert \text{LPIPS}(\text{SR}_t, \text{SR}_{t+1}) - \text{LPIPS}(\text{GT}_t, \text{GT}_{t+1}) \big\rvert
$$

Иначе говоря, естественное изменение (в GT) вычитается, остаётся лишний фликер, добавленный моделью.

### No-reference метрики

Теперь GT нет, и метрика это функция только от выхода $m(\text{SR})$. Это единственный вариант для real-world SR, где оригинал никогда не существовал. Раз сравнивать не с чем, метрика должна нести в себе представление о том, как выглядит хорошее видео: либо статистическое (natural scene statistics), либо обученное на человеческих оценках (VQA-модель).

**NIQE (Natural Image Quality Evaluator)[7].** ↓, frame-level, pixel-based/statistical, realism. Opinion-unaware: вообще не учится на искажениях. Стоит на natural scene statistics (NSS): у «природных» (необработанных, качественных) изображений есть устойчивые статистические свойства. NIQE нормирует картинку через MSCN (mean subtracted contrast normalization, убирает контент, оставляет текстуру и шум), у натуральных картинок MSCN-коэффициенты ложатся в гаусс. Дальше фитит многомерную гауссиану (MVG) на тестовой картинке и меряет дистанцию до MVG, посчитанной на корпусе чистых изображений. Дальше от натуральной статистики значит хуже.

**MUSIQ (Multi-Scale Image Quality Transformer)[8].** ↑, frame-level, DL, perceptual, no-reference. От Google. Чинит фундаментальный недостаток CNN-метрик: те требуют фиксированный вход и портят картинку ресайзом или кропом. MUSIQ берёт картинку в нативном разрешении плюс несколько downscale-версий, бьёт на патчи и кормит трансформеру; чтобы тот понимал, откуда патч, добавляются три эмбеддинга: spatial (2D-позиция через хеш), scale (уровень пирамиды) и patch (сам контент). За счёт нативного разрешения видит 4K без потери деталей и держит одни из лучших корреляций с MOS на KonIQ-10k и PaQ-2-PiQ.

**MANIQA (Multi-dimension Attention Network for IQA)[9].** ↑, frame-level, DL, perceptual. Смотрит на картинку через два внимания сразу: channel attention (TAB, transposed attention block, что в фильтрах-каналах) и spatial attention (SSTB, scale swin transformer block, локальная согласованность). Поверх ViT, дальше двойная голова: scoring branch (оценка каждого 8×8 патча) и weighting branch (важность патча). Спроектирована именно под «пластиковые» и галлюцинированные текстуры AI-апскейла.

**CLIP-IQA[10].** ↑, frame-level, DL, perceptual. Эксплуатирует CLIP: кладёт картинку в пространство, где её можно сравнить с парой антонимов-промптов («Good photo» против «Bad photo»). Считает эмбеддинги пары промптов и эмбеддинг картинки через CLIP image encoder, softmax по близости даёт скор. При этом у CLIP убирают positional embedding: с ним нужен фиксированный вход 224×224, и ресайз искажает картинку, а без него корреляция с MOS заметно выше.

**FasterVQA[11].** ↑, temporal, DL, perceptual, no-reference. Решает вычислительную проблему video VQA через Grid Mini-patch Sampling (GMS): кадр бьётся на сетку, из каждой ячейки берётся крошечный мини-патч (32×32), патчи сшиваются в один маленький фрагментированный кадр. Получаем низкое разрешение, но с сырыми, неотскейленными пикселями, поэтому видны мелкие SR-артефакты (алиасинг, шум), а считать дёшево. Поверх Video Swin-T с fragment attention (FANet) и temporal attention.

**DOVER (Disentangled Objective Video Quality Evaluator)[12].** ↑, $[0,1]$, temporal, DL, perceptual, no-reference. Главная идея: качество видео раскладывается на две независимые вещи. Aesthetic branch (inflated ConvNeXt-T на сжатом глобальном виде) судит, насколько приятно содержимое, не вникая в пиксели. Technical branch (Video Swin-T на GMS-мини-патчах в сыром разрешении) ловит микро-искажения уровня пикселей. Их разделение и есть ценность: резкий, но искусственный SR даст высокий technical и низкий aesthetic; красивый, но размытый даст наоборот. Финальный MOS сливает обе ветки.

**FineVQ[13].** ↑, no-reference, VLM-based. Самый новый подход: берёт vision-language модель (InternVL-Chat, чекпойнт `IntMeGroup/FineVQ_score`), равномерно сэмплит 8 кадров и фактически спрашивает «How would you rate the overall quality of this video?», вытаскивая из модели скалярный скор. Судит качество холистически, как человек-ассессор.

### Subjective: MOS и CMOS

**MOS / CMOS (Mean Opinion Score / Comparative MOS).** ↑, subjective, no-reference. Золотой стандарт, к которому калибруются все автоматические метрики: живые люди ставят оценки. MOS это абсолютная шкала (обычно 1-5), её беда это calibration drift: чья-то «4» это чужая «3», потому что эталона перед глазами нет. CMOS лечит это парным сравнением side-by-side (обычно новая модель против старой), шкала $-3$ (much worse) … $+3$ (much better), итог это CMOS gap. Дорого и медленно, поэтому в разработке его заменяют автоматическими прокси, а MOS держат для финальной валидации.

### Что реально считается в Kandinsky-5-SR

Во время валидации Kandinsky считает подмножество этого зоопарка, и набор прямо отражает reference-ось. Конфиг это `configs/metrics/sr_metrics.yaml`.

**Full-reference (на датасете `sr_val`, где GT есть).** Активны PSNR, SSIM, LPIPS. DISTS закомментирована: есть в коде (`full_reference_metrics.py`), но выключена. Считаются реже остальных (`validation_interval_ref_metrics: 500` против 250), потому что требуют сгенерировать полный SR и декодировать GT.

**No-reference, relevant для SR (на `sr_val_inter_tiled`).** MUSIQ, DOVER, FineVQ и кастомная Laplacian-artifacts. Именно DOVER выбран критерием лучшего чекпойнта (`metric_for_best_model: metrics/sr_val_inter_tiled/dover`).

**No-reference, not relevant для SR.** CLIP-IQA и MANIQA лежат в конфиге под отдельным заголовком и не используются для выбора модели. Логика отсечения: это общие IQA-метрики, не заточенные под SR. CLIP-IQA меряет семантико-эстетическое соответствие тексту и слабо чувствительна к специфическим SR-артефактам (шум апскейла, ringing). MANIQA обучена на классических искажениях (JPEG, blur, noise) и не видит ни SR-специфики, ни темпоральной согласованности. Тогда как MUSIQ держит нативное разрешение, DOVER даёт video-level technical и aesthetic, FineVQ судит видео целиком, а Laplacian бьёт прямо в добавленный артефакт. Их держат в конфиге для сравнения, но не доверяют выбор модели.

**Laplacian-artifacts (кастомная, `laplacian_no_ref_metric.py`).** ↓. Единственная SR-специфичная метрика тут, и её стоит разобрать, потому что она не из стандартного набора. Идея: SR-модель добавляет синтетические высокочастотные артефакты (ringing, избыточная резкость) поверх того, что было в LQ, и метрика измеряет ровно эту добавленную высокочастотную энергию. Берёт grayscale SR-кадр и bicubic-апскейл LQ-кадра, считает на обоих лапласиан (ядро 3×3) и берёт положительную разницу модулей:

$$
\text{added} = \mathrm{ReLU}\big( \lvert \nabla^2 \text{SR} \rvert - \lvert \nabla^2 (\text{LQ}{\uparrow}) \rvert \big)
$$

То есть штрафуется только та высокочастотная энергия, которой в апскейле LQ не было. Дальше edge-маска: на LQ считается Sobel, и пиксели выше 75-го перцентиля по магнитуде (настоящие края) исключаются (`edge_percentile=0.75`), потому что на реальных краях резкость законна. Остаётся «добавленная высокочастотная энергия в гладких зонах», её суммируем по гладким пикселям, нормируем на их число и умножаем на 100. Порог `noise_floor=0.01` зануляет мелочь, чтобы чистый кадр давал ровно 0. Усреднение по 8 кадрам. Флаг `needs_lq=True`: этой метрике, в отличие от прочих no-reference, нужен LQ-вход, но не GT, поэтому она всё ещё blind.

**`val_sr_loss` это не метрика качества.** Отдельно считается validation loss (`sr_validation_loss.py`): MSE между предсказанным и целевым velocity в латентном пространстве, то есть сам тренировочный objective на валидации (прогон DiT на зашумлённом входе). Меряет, как модель попадает в denoising-таргет. Полезна как индикатор переобучения, но воспринимаемое качество не отражает: точка, усреднённая по соседям, даёт почти нулевой loss в латенте, а декодится в блюр (ровно как обсуждается ниже в perception-distortion).

### Перцепционно-дистортный компромисс

Вернёмся к напряжению из интро, теперь предметно. Perception-distortion tradeoff[1]: существует фундаментальная граница, ниже которой нельзя одновременно и уменьшать distortion (расти по PSNR/SSIM), и улучшать perceptual quality. Двигаясь по этой границе, за резкость и реализм платишь попиксельной точностью, и наоборот.

Корень в many-to-one природе задачи: одному LQ соответствует много правдоподобных HR. Distortion-метрика с $L_2$ любит среднее этих вариантов, а среднее изображений это блюр; perceptual-метрика любит один резкий правдоподобный вариант, который по пикселям от GT отъедет. Поэтому PSNR-оптимальный выход выглядит мыльным, а DOVER- или LPIPS-оптимальный острым, но «дорисованным».

> **Картинка (ещё не сгенерирована):** `wiki/metrics/figures/sr-metrics/sr-metrics-perception-distortion.prompt.md`
>
> Под картинкой: верхний-левый угол «и точно, и красиво» недостижим, рабочая область лежит ниже-правее граничной кривой. Двигаясь по границе, за рост perceptual платишь distortion.

Практический вывод и причина, почему набор в Kandinsky именно такой: репортить надо пару, минимум одну distortion-метрику (PSNR или SSIM) и минимум одну perceptual/no-reference (LPIPS, DOVER). Одна без другой обманывает: высокий PSNR может быть у мыла, высокий DOVER у красивой галлюцинации, не имеющей отношения к GT. Выбор лучшего чекпойнта по DOVER это ставка на perceptual-конец (для апскейлера разумно), но рядом держат PSNR/SSIM как страховку, что модель не уехала в чистую выдумку.

**Замечания**:
- reference-ось это спектр, а не бинарная метка: full-reference нужен выровненный GT, FID и FVD достаточно корпуса реальных кадров (distribution-reference), а чисто no-reference (NIQE, DOVER, MUSIQ) не нужно ничего, кроме выхода.
- FineVQ и FasterVQA это разные вещи: FasterVQA в Kandinsky не считается (в коде её нет), в конфиге стоит FineVQ.

**Источники**:

1. [The Perception-Distortion Tradeoff (Blau & Michaeli, 2018)](https://arxiv.org/abs/1711.06077)
2. [The Unreasonable Effectiveness of Deep Features as a Perceptual Metric / LPIPS (Zhang et al., 2018)](https://arxiv.org/abs/1801.03924)
3. [Image Quality Assessment: Unifying Structure and Texture Similarity / DISTS (Ding et al., 2020)](https://arxiv.org/abs/2004.07728)
4. [Toward A Practical Perceptual Video Quality Metric / VMAF (Netflix Tech Blog, 2016)](https://netflixtechblog.com/toward-a-practical-perceptual-video-quality-metric-653f208b9652)
5. [ERQA: Edge-Restoration Quality Assessment for Video Super-Resolution (Kirillova et al., 2021)](https://arxiv.org/abs/2110.09992)
6. [GANs Trained by a Two Time-Scale Update Rule Converge to a Local Nash Equilibrium / FID (Heusel et al., 2017)](https://arxiv.org/abs/1706.08500) · [Towards Accurate Generative Models of Video / FVD (Unterthiner et al., 2018)](https://arxiv.org/abs/1812.01717)
7. [Making a Completely Blind Image Quality Analyzer / NIQE (Mittal et al., 2013)](https://ieeexplore.ieee.org/document/6353522)
8. [MUSIQ: Multi-scale Image Quality Transformer (Ke et al., 2021)](https://arxiv.org/abs/2108.05997)
9. [MANIQA: Multi-dimension Attention Network for No-Reference Image Quality Assessment (Yang et al., 2022)](https://arxiv.org/abs/2204.08958)
10. [Exploring CLIP for Assessing the Look and Feel of Images / CLIP-IQA (Wang et al., 2022)](https://arxiv.org/abs/2207.12396)
11. [Neighbourhood Representative Sampling for Efficient End-to-end Video Quality Assessment / FAST-VQA, FasterVQA (Wu et al., 2022)](https://arxiv.org/abs/2210.05357)
12. [Exploring Video Quality Assessment on User Generated Contents from Aesthetic and Technical Perspectives / DOVER (Wu et al., 2022)](https://arxiv.org/abs/2211.04894)
13. [FineVQ: Fine-Grained User Generated Content Video Quality Assessment (Duan et al., 2024)](https://arxiv.org/abs/2412.19238)
