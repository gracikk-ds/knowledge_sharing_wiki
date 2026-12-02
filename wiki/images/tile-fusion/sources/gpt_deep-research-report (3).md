# Склеивание тайлов для изображений и видео

## Исполнительное резюме

За период 2023–2026 поле заметно разделилось на две почти независимые ветви. Первая ветвь — **классическое и гибридное stitching реальных изображений/видео**: здесь главные проблемы — параллакс, экспозиция, цветовой дрейф, шум, а для видео ещё и временная нестабильность. Вторая ветвь — **потайловая генерация и суперразрешение**: здесь ключевой вопрос не столько геометрическое совмещение, сколько то, как согласовать несколько локальных окон/тайлов без видимых швов, дублей объектов и разрыва глобальной структуры. В 2024–2026 наблюдается явный сдвиг от «чистых» seam-finder’ов к **гибридам**: гибкий warp или tiled denoising сочетаются с learned fusion, diffusion-inpainting, depth priors или temporal regularization. citeturn15view0turn15view1turn23academia21turn23academia27turn29academia37

Для **статических изображений с реальным перекрытием и параллаксом** наиболее сильными выглядят UDIS++, NIS, SRStitcher/RDIStitcher и DSFN. UDIS++ хорошо закрывает связку «homography + TPS + learned composition» и уходит от блюра старых deep-stitching-схем; NIS добавляет частотное/implicit-представление и латентное смешивание для устранения цветовых и seam-ошибок; SRStitcher и RDIStitcher переформулируют fusion/rectangling как diffusion-inpainting; DSFN добавляет depth-consistency и soft-seam diffusion для тяжёлого параллакса. Для **онлайн-видео** наиболее релевантны StabStitch и особенно StabStitch++, потому что они явно моделируют stitching trajectories и подавляют warping shake, то есть ту проблему, которую покадровая склейка изображений обычно не решает. citeturn24view0turn28view1turn23academia21turn23academia27turn20search0turn14academia33turn14academia41

Для **потайловой генерации и SR/панорам** в 2023–2026 сложился другой набор лидеров. MultiDiffusion дал базовую training-free схему со слиянием перекрывающихся denoising paths; SyncDiffusion добавил перцептуальную синхронизацию окон и резко улучшил глобальную когерентность; SpotDiffusion убрал необходимость в overlap-ensemble на каждом шаге, сдвигая неперекрывающиеся окна во времени; DemoFusion и HiDiffusion сделали масштабирование к высоким разрешениям практичнее; FrescoDiffusion перенёс идею регуляризованного tiled-fusion в 4K image-to-video и добавил глобальный низкоразрешённый prior для пространственно-временной согласованности. citeturn16academia52turn17academia36turn33academia17turn15view6turn29academia39turn29academia37

Чисто **частотные/оконные** методы в этом корпусе уже не являются front-end research-фокусом, но как инженерный baseline они всё ещё чрезвычайно важны. Практика overlap-add с Hanning/cosine/Gaussian окнами остаётся самым дешёвым способом убрать жёсткий edge seam, особенно в tiled SR и latent upscaling; однако такие окна не решают ни семантический рассинхрон между тайлами, ни temporal flicker в видео. Это прямо видно и в недавнем инженерном исследовании по 4K tile-SR, и в вашем практическом описании tiled SR-инференса для Kandinsky-5 SR: Hanning заметно смягчает шов, но не убирает проблему того, что соседние тайлы генерируются без общего контекста и могут расходиться по деталям и во времени. citeturn11search1 fileciteturn0file0

Практический вывод для исследовательской работы такой. Если задача — **реальная пара изображений/камер**, starting point должен быть гибридом типа UDIS++/DSFN/RDIStitcher, а не pure seam blending. Если задача — **панорама или large-format generation**, сегодня наиболее чистая линия: MultiDiffusion → SyncDiffusion/SpotDiffusion → HiDiffusion/FrescoDiffusion, в зависимости от того, важнее ли вам глобальная когерентность, скорость или 4K-video. Если же цель — **просто бесшовное слияние уже выровненных SR-тайлов**, weighted overlap-add с Gaussian/Hanning окном остаётся разумным baseline, который стоит бить только тогда, когда у вас есть явные доказательства, что основные артефакты вызваны не границей, а именно межтайловой семантической декогерентностью. citeturn11search1turn16academia52turn17academia36turn33academia17turn29academia39turn29academia37

## Корпус работ и тренды

В этот отчёт вошёл **отобранный корпус последних работ 2023–2026**, где я ориентировался на первоисточники и наиболее цитируемые/репрезентативные открытые реализации: DSeam, UDIS++, MultiDiffusion, SyncDiffusion, GPU-accelerated real-time video stitching, NIS, StabStitch, SRStitcher, RDIStitcher, DemoFusion, HiDiffusion, SpotDiffusion, StabStitch++, Tiled Diffusion, DSFN, FrescoDiffusion и Tiled Prompts. Этот корпус заведомо не исчерпывающий, но хорошо покрывает пространство между классическим stitching, online video stitching и tiled diffusion/SR. citeturn15view0turn15view1turn10academia34turn16academia52turn17academia36turn14academia40turn14academia33turn23academia21turn23academia27turn15view6turn29academia39turn33academia17turn14academia41turn12academia21turn20search0turn29academia37turn9search2

```mermaid
xychart-beta
    title "Отобранный корпус работ по годам"
    x-axis [2023, 2024, 2025, 2026]
    y-axis "Число работ" 0 --> 8
    bar [5, 6, 4, 2]
```

Диаграмма выше отражает не все публикации на тему stitching, а именно **ядро работ, которые реально двигают постановку задачи**: 2023 дал сильный фундамент в seam prediction, parallax-aware deep stitching и tiled diffusion; 2024 стал пиком diversification, когда появились implicit/frequency-informed stitching, diffusion rectangling/inpainting и первые действительно сильные resolution-scaling методы; 2025 принёс явный акцент на online video stability, depth-supervised stitching и efficient seamless panorama generation; 2026 пока представлен в основном preprint-работами, и это важно учитывать при интерпретации результатов. citeturn15view0turn15view1turn16academia52turn17academia36turn14academia40turn14academia33turn23academia21turn23academia27turn29academia39turn33academia17turn14academia41turn20search0turn29academia37turn9search2

```mermaid
pie title Распределение классов методов в отобранном корпусе
    "Геометрические" : 2
    "Частотные/оконные" : 1
    "ML" : 5
    "Гибриды и diffusion" : 9
```

Главный тренд в распределении очень жёсткий: **гибриды и diffusion-подходы доминируют**. Это особенно заметно в работах после 2024 года: stitcher теперь редко состоит только из одного компонента. Почти всегда есть сочетание нескольких уровней — геометрия + depth, warp + seam mask, tiled denoising + perceptual synchronization, low-res global prior + high-res tile regularization. Одновременно корпус показывает, что **чисто частотных новых работ немного**: оконные blending-схемы не исчезли, но стали скорее «инженерным substrate», на который навешиваются более сложные learned-модули. citeturn24view0turn28view1turn23academia21turn23academia27turn20search0turn16academia52turn17academia36turn33academia17turn29academia37turn11search1

## Таксономия и критерии сравнения

В практическом смысле методы полезно делить не только по архитектуре, но и по тому, **какой артефакт они минимизируют**. Геометрические методы минимизируют ошибку регистрации и деформации; seam-driven методы минимизируют заметность самой границы; частотные/оконные методы уменьшают спектральный скачок на краю тайла; ML-гибриды пытаются сразу выучить и warp, и fusion; diffusion-методы переносят задачу в latent space и фактически решают «согласованную генерацию нескольких локальных траекторий денойзинга». Именно поэтому прямое сравнение методов без учёта входа — static image, multi-view video, online stream, tiled SR/generation — часто вводит в заблуждение. citeturn21view0turn24view0turn15view0turn23academia21turn16academia52turn17academia36turn29academia37

По устойчивости картинка тоже неоднородна. Если доминирует **параллакс**, лучше всего работают методы с TPS/depth/virtual midplane/soft seam: UDIS++, DSFN, StabStitch++. Если доминирует **цветовой и экспозиционный дрейф** при уже хорошем совмещении, surprisingly strong baseline остаются weighted blending и learned latent blending в духе NIS; в видео-пайплайнах отдельным ответом является online color correction. Если доминирует **глобальная семантическая рассогласованность** между тайлами в generation/SR, обычный Hanning blend уже бессилен, и нужны MultiDiffusion/SyncDiffusion/SpotDiffusion/FrescoDiffusion, то есть методы, которые стягивают тайлы не только в пикселях, но и в траектории генерации. citeturn24view0turn20search0turn14academia41turn28view1turn10academia34turn11search1turn16academia52turn17academia36turn33academia17turn29academia37 fileciteturn0file0

По метрикам за 2023–2026 сложился прагматичный набор. Для real-image stitching по synthetic/reference-aware setup чаще всего используются **PSNR, SSIM, MSE**; для no-reference оценки — **NIQE, PIQE, BRISQUE**, а в новых diffusion-stitching работах — **CCS** и даже **MLLM-based SIQS**. Для panorama/tiled diffusion популярны **FID, CLIPScore, CLIP aesthetic, GIQA, ImageReward**. Для video stitching важны не только image metrics, но и **temporal smoothness / trajectory stability / temporal consistency**; для image-to-video работ в 2026 уже встречается **VBench-I2V**. Важный мета-результат даёт StitchEval: сообщество по-прежнему недооценивает человеческую субъективную оценку, хотя видимость шва и temporal annoyance плохо описываются только PSNR/SSIM. citeturn21view0turn28view1turn17academia36turn18search0turn29academia37turn23academia27

## Сравнительная таблица методов

| Метод | Класс | Вход | Требование к перекрытию | Устойчивость к экспозиции, цвету, шуму, движению | Сложность и скорость | Качество шва | Ручная калибровка | Обучающие данные | Метрики в статье | Реализация и лицензия | Примеры применения | Источники |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Windowed overlap-add: Hanning / cosine / Gaussian** | Частотный / оконный | Уже выровненные статические тайлы, tiled SR | Требует явного overlap; practically useful при 10–50%, точная доля зависит от пайплайна | Экспозиция/цвет: средняя устойчивость; шум: средняя; движение: слабая, т.к. метод не моделирует motion | Очень дёшево, близко к `O(N)` по числу пикселей; fastest baseline | Хорошо снимает edge seam, но не решает semantic mismatch и temporal flicker | Нет | Не нужны | PSNR, SSIM, latency per MP; в инженерной практике — визуальная seam visibility | Кастомные реализации; лицензия зависит от конкретного кода; в вашем кейсе — практический tiled SR pipeline | SR, latent upscaling, tiled restoration | citeturn11search1 fileciteturn0file0 |
| **DSeam** | ML seam prediction | Статические изображения после alignment | Требуется overlap и разумное предварительное совмещение | Экспозиция/цвет: средняя; шум: средняя; движение: слабая | Сообщается ~15× быстрее GraphCut из OpenCV 2.4.9 при сопоставимом качестве шва | Высокое качество seam selection, если registration уже хороший | Upstream alignment нужен, но ручная разметка seam не нужна | GT seam не требуется; обучается через selection consistency loss | В статье акцент на seam quality и speed; полный набор чисел извлекается не полностью | Репозиторий в открытых источниках найден не был / не указан явно | Панорамы и post-alignment seam finding | citeturn15view0 |
| **UDIS++** | ML / гибрид: homography + TPS + learned composition | Статические изображения | Требуется overlap сцены; точный процент не фиксирован | Параллакс: высокая; low-texture сцены: выше classical baselines; движение: не целевой случай | Warp на RTX 3090 Ti: 0.731 s / 0.210 s / 0.117 s на трёх датасетах; итеративная адаптация ~0.1 s за итерацию | Лучше предыдущих deep-stitching схем, особенно без блюра в parallax region | Ручная калибровка не нужна | UDIS-D + другие наборы; 100 эпох warp, 50 эпох composition | PSNR, SSIM; в ablation Homography+TPS = 25.43 / 0.838 против 24.46 / 0.802 для Homography+Homography | `nie-lang/UDIS2`; лицензия в root README не распознана GitHub-парсером | Общая image stitching для сложного параллакса | citeturn24view0turn28view0turn27view2turn16search1 |
| **NIS** | Гибрид ML + implicit/frequency representation | Статические изображения | Требуется overlap | Цвет/экспозиция: высокая за счёт latent blending; параллакс: средне-высокая; движение: не целевой случай | У submodule neural warping reported 0.24 GB и 5.37 ms против 0.36 GB и 20.50 ms у LTEW | Очень хорошая seam hiding за счёт latent blending | Нет ручной калибровки | Stage 1 synthetic enhancement + Stage 2 seam-region blending; batch 20, 250k iterations на первом этапе | mPSNR, mSSIM, NIQE, PIQE, BRISQUE; synthetic: 38.69 / 0.98, real no-reference metrics лучше UDIS/APAP-like baselines | `minshu-kim/Neural-Image-Stitching`; лицензия не распознана в выдаче GitHub | High-fidelity image stitching, где важны детали и цветовое согласование | citeturn28view1turn27view5turn35view0 |
| **SRStitcher** | Гибрид diffusion-inpainting | Статические изображения | Требуется overlap и mask-based fusion area | Экспозиция/цвет: хорошая; misregistration tolerance: выше классических fusion+rectangling схем; движение: не целевой случай | Training-free, но тяжелее чистого seam blend; скорость зависит от diffusion backbone | Очень хорошее визуальное качество seams + rectangling | После initial warp ручная калибровка не нужна | Новые обучающие данные не нужны; использует pre-trained diffusion model | Количественные и качественные сравнения; CCS metric в репозитории | `yayoyo66/SRStitcher`, **MIT** | Fusion + rectangling в одном проходе | citeturn23academia21turn36view3turn36view4turn37view4 |
| **RDIStitcher** | Гибрид diffusion-inpainting + self-supervised LoRA | Статические изображения | Требуется overlap | Hue mismatch и large parallax: сильнее SRStitcher; zero-shot generalization: заявлена сильной; движение: не целевой случай | Training heavier than SRStitcher; inference reported ~6 GB VRAM | Seamlessness и content coherence улучшены относительно SOTA | Ручная калибровка не нужна | Self-supervised training без размеченных stitched labels; training config: 512 px, batch 4, LoRA rank 8, alpha 16, dropout 0.1 | Вводит MLLM-based SIQS; также qualitative/zero-shot benchmarks | `yayoyo66/RDIStitcher`, **Apache-2.0** | Сложные пары с крупным параллаксом и цветовым сдвигом | citeturn23academia27turn36view6turn36view7turn37view2turn37view3 |
| **DSFN** | Гибрид: depth-supervised warp + graph seam + soft-seam diffusion | Статические изображения | Требуется overlap | Параллакс и глубинный разброс: высокая; шум/экспозиция: не детализированы; движение: не целевой случай | Двухэтапный pipeline; reparameterization введена для ускорения, точные fps в abstract не указаны | Natural seamless result за счёт optimal seam + soft diffusion region | Ручная калибровка не нужна; нужны depth maps | Требует depth supervision; код советует предварительно строить depth через DepthAnything | Количественные сравнения на UDIS-D и IVSD; точные числа в README даны как картинки и не распарсены | `DLUT-YRH/DSFN`; лицензия не распознана в веб-выдаче | Наиболее перспективный direct-stitching hybrid 2025 года | citeturn20search0turn20academia36turn38view0turn38view2 |
| **StabStitch++** | Гибрид ML для online video stitching | Видео / потоки | Пространственное overlap между камерами + temporal context | Временная нестабильность и warping shake: высокая устойчивость; статический seam без времени — не главный фокус | Заявлена real-time online system | Хороший spatial seam плюс существенно лучшая temporal stability | Ручная калибровка не акцентируется; метод unsupervised | Нужен video stitching dataset; обучение без GT stitched labels | Stitching performance, robustness, efficiency, trajectory smoothness | Код доступен в экосистеме `nie-lang/StabStitch`; лицензия неясна в выдаче | Панорамное видео, multi-camera online stitching, surveillance, sports | citeturn14academia41turn14search2turn30search7 |
| **MultiDiffusion** | Training-free hybrid diffusion fusion | Статические изображения, панорамы, spatially guided generation | Нужны overlapping denoising windows | Экспозиция/цвет/шум как для генеративного backbone; глобальная семантика иногда распадается | Медленнее single-pass, т.к. требует множество overlapping predictions | Seamless output часто хороший, но глобальная когерентность может страдать | Нет | Новые данные не нужны; использует pre-trained Stable Diffusion | FID, CLIP-score, CLIP-aesthetic | `omerbt/MultiDiffusion`; лицензия на GitHub-странице не отображается | Панорамы, layout-guided generation, region control | citeturn16academia52turn28view3turn39view0 |
| **SyncDiffusion** | Training-free hybrid diffusion + perceptual synchronization | Статические изображения, панорамы, 360° | Нужны overlapping windows; добавляется sync through perceptual gradients | Глобальная семантическая когерентность заметно лучше MultiDiffusion; speed хуже из-за extra gradient steps | Медленнее MultiDiffusion, но качественнее по coherence | 66.35% vs 33.65% в user study по coherence; fidelity and prompt compatibility сохраняются | Нет | Новые данные не нужны | User study, GIQA, CLIP score | `KAIST-Visual-AI-Group/SyncDiffusion`, **MIT** | Coherent panorama generation, ControlNet-conditioned seams, 360° montage | citeturn17academia36turn17search1turn40view5turn40view6turn40view7 |
| **SpotDiffusion** | Training-free hybrid diffusion with shifted non-overlapping windows | Статические изображения, панорамы | Не требует overlapping views на каждом шаге; швы гасит temporal shift окон | Глобальная когерентность близка к overlap baselines; speed сильно лучше | Существенно быстрее MultiDiffusion/SyncDiffusion при похожем качестве | Good seamlessness without border artifacts; шов исправляется на соседних timesteps | Нет | Новые данные не нужны | FID, CLIPScore, ImageReward, inference time | `stanifrolov/spotdiffusion`; лицензия в выдаче GitHub не отображается | Fast panorama generation, high-res seamless images | citeturn33academia17turn18search0turn34view0 |
| **DemoFusion** | Гибрид high-res diffusion scaling | Статические изображения | Использует локальные патчи; stride 64 по умолчанию задаёт overlap | Seam artifacts уменьшаются меньшим stride; глобальная структура удерживается skip residual/dilated sampling | В README: ~17 GB VRAM для 3072×3072; view_batch_size 16; slower than lightweight wrappers | Хорошее качество seams для high-res generation, но compute heavy | Нет | Новые данные не нужны | FID, IS, FIDcrop, IScrop, CLIP; exact table values частично не распарсены | `PRIS-CV/DemoFusion`, **MIT** | Высокое разрешение text-to-image/image enhancement | citeturn15view6turn28view2turn40view0turn40view1turn40view2 |
| **HiDiffusion** | Training-free hybrid resolution scaling | Статические изображения, ControlNet, inpainting | Перекрытие не является главным управляющим параметром | Снимает object duplication и attention redundancy при росте разрешения | 1.5–6× faster than previous methods; supports up to 4096×4096 | Не seam method в узком смысле, но улучшает large-scale coherence и снижает tile-like duplication artifacts | Нет | Новые данные не нужны | SOTA on higher-resolution synthesis tasks; exact metric table в snippet не извлечена | `megvii-research/HiDiffusion`, **Apache-2.0** | UHD generation, ControlNet, inpainting, practical scaling | citeturn29search0turn29academia39turn40view3turn40view4turn41view0 |
| **FrescoDiffusion** | Training-free hybrid tiled I2V with low-res latent prior | Видео из одного изображения | High-res tiled denoising + low-res global prior; spatial overlap по тайлам нужен | Пространственно-временная когерентность: высокая; особенно для сложных «фресковых» сцен | Computationally efficient relative to tiled baselines; exact throughput не указан | Лучше global consistency и fidelity, чем у tiled baselines | Нет | Новые данные не нужны | VBench-I2V + fresco dataset; точные числа в abstract не раскрыты | Публичный код в доступных источниках не указан | 4K image-to-video, museum/fresco-style scenes, controlled motion regions | citeturn29academia37turn8search3 |

Из таблицы следует довольно строгий вывод. Если нужен **надежный seam minimization при уже хорошей регистрации**, DSeam и оконный overlap-add остаются дешёвыми и сильными baseline’ами. Если нужен **robust stitching при параллаксе**, выигрывают UDIS++, NIS, DSFN, RDIStitcher. Если нужен **онлайн-видео stitching**, фактически выбирать приходится между StabStitch-family и инженерными GPU-системами с color correction/flow compensation. Если речь о **потайловой генерации**, то вместо «какой blender лучше?» вопрос надо формулировать как «какой механизм лучше согласует несколько denoising trajectories?» — и тогда сравнение смещается к MultiDiffusion, SyncDiffusion, SpotDiffusion, HiDiffusion и FrescoDiffusion. citeturn15view0turn24view0turn28view1turn20search0turn14academia41turn10academia34turn16academia52turn17academia36turn33academia17turn29academia39turn29academia37

## Репрезентативные нейросетевые архитектуры

Ниже — не «рисунки из статьи», а **аналитические схемы**, собранные по описанию авторов, чтобы компактно показать, где именно в пайплайне решается проблема шва. Это особенно важно, потому что в современных работах seam handling почти никогда не находится в одном isolated module — он размазан по warp, mask prediction, diffusion fusion и temporal regularization. citeturn24view0turn28view1turn14academia41turn29academia37

**UDIS++**

```mermaid
flowchart LR
    A[Пара изображений] --> B[Warp stage]
    B --> C[Homography + residual TPS]
    C --> D[Итеративная адаптация к домену и разрешению]
    D --> E[Warped images]
    E --> F[Composition stage]
    F --> G[Seam-driven composition masks]
    G --> H[Seamless stitched output]
```

Смысл UDIS++ в том, что шов перестаёт быть чистым post-processing: сначала flexible warp делает overlap region «более stitchable», а затем composition mask учится выбирать шов без реконструкционного блюра. Именно это отличает его от older deep-stitching, где устранение артефактов происходило через feature-to-pixel reconstruction и часто заканчивалось размытием параллаксных зон. citeturn24view0

| Параметр | Значение |
|---|---|
| Оптимизатор | Adam |
| Эпохи warp / composition | 100 / 50 |
| Доп. адаптация | ~0.1 s на итерацию |
| GPU в статье | RTX 3090 Ti |
| Доступные числа | Homography+TPS: 25.43 PSNR / 0.838 SSIM; warp time 0.731/0.210/0.117 s на трёх датасетах |
| Что не указано в доступном HTML | Часть точных final-result чисел таблицы и число control points |

Данные и результаты для этой сводки взяты из доступного HTML-представления статьи; часть формул и отдельных ячеек таблиц там теряется, поэтому я сознательно отмечаю их как неполные. citeturn28view0turn27view2turn27view3

**NIS**

```mermaid
flowchart LR
    A[Левое и правое изображение] --> B[Geometric warp в общее поле]
    B --> C[Enhanced feature reconstruction]
    C --> D[Implicit neural representation / Fourier-aware features]
    D --> E[Latent blending module]
    E --> F[INR decoder to RGB]
    F --> G[Stitched image]
```

NIS полезен именно как пример **частотно-ориентированного гибрида**: авторы не просто выбирают seam, а сначала повышают fidelity warped representation через implicit/Fourier-like reconstruction, а затем отдельно обучают latent blender скрывать color mismatch и parallax residuals в seam region. В корпусе 2023–2026 это один из самых чистых случаев, где «частотный класс» реально интегрирован в modern learned stitcher. citeturn14academia40turn28view1

| Параметр | Значение |
|---|---|
| Stage 1 training | batch size 20, 250k iterations |
| Stage 2 fine-tuning | single-batch regime; 60k/300k iterations |
| Метрики synthetic | 38.69 mPSNR, 0.98 mSSIM |
| Метрики real no-reference | NIQE 3.15, PIQE 43.05, BRISQUE 31.14 для лучшего варианта |
| Параметры, нечитабельные в HTML | Часть crop-size / learning-rate символов |

Это один из немногих recent методов, где одновременно доступны и full-reference, и no-reference метрики, что делает его особенно полезным для research benchmarking. citeturn28view1turn27view5

**StabStitch++**

```mermaid
flowchart LR
    A[Пары видеокадров] --> B[Bidirectional decomposition]
    B --> C[Virtual midplane projection]
    C --> D[Spatial warp]
    D --> E[Stitching trajectories]
    E --> F[Warp smoothing model]
    F --> G[Online stitched video]
```

Ключевая идея StabStitch++ — шов в видео нельзя считать решённым, если он покадрово отличный, но temporal trajectory дрожит. Поэтому метод одновременно оптимизирует spatial alignment и temporal stabilization, причём делает это в online setting и без supervised stitched labels. Это принципиально другая постановка, чем у image-only методов. citeturn14academia41

| Параметр | Значение |
|---|---|
| Тип обучения | Unsupervised |
| Главные модули | Bidirectional decomposition + warp smoothing |
| Режим | Online / real-time system |
| Reported outcome | Лучше StabStitch по alignment, robustness и efficiency без компромисса по stabilization |
| Чего не хватает в abstract | Точных чисел fps и полных metric tables |

Для задач многокамерного стрима это на сегодняшний день один из самых релевантных первоисточников. citeturn14academia41turn14search2

**FrescoDiffusion**

```mermaid
flowchart LR
    A[Input image] --> B[Low-res I2V generation]
    B --> C[Upsampled latent trajectory as global prior]
    A --> D[4K tiled denoising]
    C --> E[Weighted least-squares fusion in model-output space]
    D --> E
    E --> F[Spatial regularization for motion control]
    F --> G[4K video]
```

FrescoDiffusion важен потому, что он явно показывает: для high-res video stitching/generation одного overlap blend уже недостаточно. Нужен **глобальный prior**, который говорит тайлам, какой должна быть общая пространственно-временная структура, а tile-level predictor потом только уточняет детали. Эта логика очень созвучна практическим проблемам tiled SR/video, где локальная деталь без global anchor быстро превращается в drift. citeturn29academia37

| Параметр | Значение |
|---|---|
| Режим | Training-free |
| Core fusion | Closed-form weighted least squares |
| Global anchor | Low-resolution latent trajectory |
| Reported evaluation | Улучшение global consistency и fidelity на VBench-I2V и fresco dataset |
| Не указано в abstract | Публичный код, точные числа по таблицам, рекомендуемые значения регуляризации |

С исследовательской точки зрения это очень сильный кандидат для переноса идей в tiled VSR и tiled restoration for video, даже если сама статья формально относится к I2V. citeturn29academia37turn8search3

## Ключевые статьи и репозитории

**Ключевые статьи**

| Работа | Где опубликована | Краткое резюме | Код |
|---|---|---|---|
| **Deep Seam Prediction for Image Stitching Based on Selection Consistency Loss** | arXiv 2023 | Первый recent deep seam predictor, который переводит seam prediction в задачу mask prediction и достигает скорости примерно 15× относительно GraphCut при сопоставимом seam quality. citeturn15view0 | не указано явно |
| **Parallax-Tolerant Unsupervised Deep Image Stitching** | ICCV 2023 | Сильный двухстадийный baseline: homography+TPS warp, затем learned seam-driven composition; один из лучших открытых прямых stitcher’ов для параллакса. citeturn15view1turn24view0 | UDIS2 |
| **MultiDiffusion** | ICML 2023 | Базовый training-free принцип fused denoising paths для панорам и spatial control; от него отталкивается почти вся последующая tiled diffusion литература. citeturn16academia52turn28view3 | есть |
| **SyncDiffusion** | NeurIPS 2023 | Добавляет perceptual synchronization и заметно улучшает глобальную coherence панорам относительно MultiDiffusion. citeturn17academia36turn27view12 | есть |
| **Implicit Neural Image Stitching** | WACV 2024 | Один из лучших примеров frequency-informed deep stitching с implicit representation и latent blending. citeturn14academia40turn28view1 | есть |
| **StabStitch** | ECCV 2024 | Переопределяет stitching для видео через warping shake и stitching trajectories; важен как переход от image stitching к video stitching. citeturn14academia33 | есть |
| **SRStitcher** | arXiv 2024 | Переводит fusion+rectangling в unified inpainting, training-free, сильная и методологически чистая идея. citeturn23academia21 | есть |
| **RDIStitcher** | arXiv 2024 | Усиливает diffusion-inpainting подход, вводит MLLM-based metric и улучшает seamlessness under hue/parallax shift. citeturn23academia27 | есть |
| **DemoFusion** | CVPR 2024 | Делает high-resolution tiled diffusion practical via progressive upscaling, skip residual и dilated sampling. citeturn15view6turn28view2 | есть |
| **HiDiffusion** | ECCV 2024 | Tuning-free wrapper, который уменьшает duplication и ускоряет large-resolution generation до 1.5–6×. citeturn29search0turn29academia39 | есть |
| **SpotDiffusion** | WACV 2025 | Убирает overlap-ensemble на каждом шаге и даёт fast seamless panorama generation via shifted windows. citeturn18search0turn33academia17 | есть |
| **StabStitch++** | TPAMI / arXiv 2025 | Сильнейшая линия для online video stitching: bidirectional warp + temporal stabilization без компромисса по alignment. citeturn30search7turn14academia41 | есть |
| **Depth-Supervised Fusion Network for Seamless-Free Image Stitching** | NeurIPS 2025 | Один из самых сильных direct 2025 stitcher’ов: depth-consistency + graph seam + soft diffusion region. citeturn20search0turn20academia36 | есть |
| **Tiled Diffusion** | CVPR 2025 | Генерация tileable imagery и many-to-many tile connections; важна для безшовных текстур и tiled image synthesis. citeturn12academia21turn12search0 | есть |
| **FrescoDiffusion** | arXiv 2026 preprint | 4K I2V с глобальным latent prior и регуляризованной fused tiled denoising. Перспективно, но пока preprint. citeturn29academia37 | не указано |
| **Tiled Prompts** | arXiv 2026 preprint | Вводит tile-specific prompts для image/video SR и прямо борется с tile-level hallucinations и prompt misguidance. citeturn9search2turn9search1 | не указано |

**Репозитории и минимальный запуск**

| Репозиторий | Что даёт | Зависимости | Минимальный запуск | Лицензия |
|---|---|---|---|---|
| `nie-lang/UDIS2` | Direct image stitching с parallax-tolerant warp + composition | `numpy 1.19.5`, `pytorch 1.7.1`, `scikit-image 0.15.0`, `tensorboard 2.9.0` | Root README отправляет в `Warp/readme.md` и `Composition/readme.md`; exact one-line launch из root не дан. citeturn16search1 | не распознана в выдаче GitHub |
| `minshu-kim/Neural-Image-Stitching` | NIS | `conda env create --file environment.yaml`; требуется отдельно собрать `pysrwarp` | `bash scripts/train.sh 0`, `bash scripts/eval.sh 0`, `bash scripts/stitch.sh left.jpg right.jpg` citeturn35view0 | не отображена в выдаче GitHub |
| `yayoyo66/SRStitcher` | Fusion + rectangling как inpainting | `conda create -n srstitcher python==3.9`, `pip install -r requirements.txt`; авторы просят `transformers==4.35.2`, `diffusers==0.27.2` | `python run.py --config configs/inpaint_config.yaml`; варианты: `configs/SD2_config.yaml`, `configs/unclipSD2_config.yaml`, `configs/controlnet_config.yaml` citeturn36view4turn37view4 | **MIT** citeturn36view3 |
| `yayoyo66/RDIStitcher` | Reference-driven diffusion stitching + training/inference + SIQS | `conda create -n rdistitcher python==3.10`, `pip install -r requirements.txt` | Inference: `python inference.py --device "cuda" --pretrained_model_name_or_path "stabilityai/stable-diffusion-2-inpainting" --loramodel_path "loraweight" --data_root "path-to-test-set" --test_prompt "<A>" --num_seed 5`; training: `accelerate launch train.py ... --lora_rank=8 --lora_alpha=16 --lora_dropout=0.1 ...` citeturn36view7turn37view2turn37view3 | **Apache-2.0** citeturn36view6 |
| `DLUT-YRH/DSFN` | Depth-supervised seamless-free stitching | `conda env create -f environment.yml`; depth maps предлагается генерировать через DepthAnything | Train: `python train.py`; test: `python test_output.py` для Warp и `python test.py` для Fusion; запуск последовательный. citeturn38view0turn38view2 | не распознана в выдаче GitHub |
| `omerbt/MultiDiffusion` | Official MultiDiffusion + diffusers panorama | Основан на Hugging Face diffusers и Stable Diffusion | Через diffusers: `StableDiffusionPanoramaPipeline.from_pretrained(...)`; Gradio demo: `python app_gradio.py` citeturn39view0 | в выдаче GitHub не отображена |
| `KAIST-Visual-AI-Group/SyncDiffusion` | Panorama generation с perceptual sync | `conda env create -f environment.yaml` или `pip install -r requirements.txt` | `sh sample_syncdiffusion.sh`; для demo: `python gradio_syncdiffusion.py` citeturn40view6turn40view7 | **MIT** citeturn40view5 |
| `PRIS-CV/DemoFusion` | High-resolution tiled diffusion | `conda create -n demofusion python=3.9`, `pip install -r requirements.txt` | Python usage через `DemoFusionSDXLPipeline`; defaults: `view_batch_size=16`, `stride=64`, `num_inference_steps=50`, 3072×3072, ~17 GB VRAM citeturn40view1turn40view2 | **MIT** citeturn40view0 |
| `megvii-research/HiDiffusion` | installable wrapper для high-res scaling | Main requirements: Python 3.8, torch≥1.13.1, diffusers≥0.25.0, transformers, accelerate, xformers; install: `pip3 install hidiffusion` | Typical usage: `from hidiffusion import apply_hidiffusion`; затем `apply_hidiffusion(pipe)` в diffusers pipeline citeturn40view4turn41view0turn41view1 | **Apache-2.0** citeturn40view3 |
| `stanifrolov/spotdiffusion` | Fast seamless panorama generation | `pip install -r requirements.txt` | `git clone https://github.com/stanifrolov/spotdiffusion.git && cd spotdiffusion && python panorama.py` citeturn34view0 | в выдаче GitHub не отображена |
| `madaror/tiled-diffusion` | Tileable image generation, many-to-many tile constraints | `conda create -n td python==3.10`, `pip install -r requirements.txt` | `python run.py`; есть examples для ControlNet / DiffDiff / SD3 / SDXL и GIF-утилита citeturn12search0 | в выдаче GitHub не отображена |
| `PanoDiffusion/PanoDiffusion` | 360° panorama outpainting via diffusion | `conda env create -f environment.yml` | `python inference.py --indir ... --outdir ... --ckpt ... --config ... --refinenet_ckpt ...` или `bash inference.sh` citeturn32search0 | есть `LICENSE`, но тип лицензии веб-парсером не извлечён |

Для production/use-in-research у репозиториев с неясной лицензией надо делать отдельную юридико-техническую проверку. GitHub прямо указывает, что публичность репозитория **сама по себе не означает open-source reuse**, а при отсутствии явной лицензии действуют ограничения обычного авторского права; кроме того, автоматическое распознавание лицензии GitHub опирается на `Licensee` и может не распознать нестандартный `LICENSE` файл. citeturn31search0turn17search3

## Выводы и открытые вопросы

Если формулировать вывод строго, то **единого «лучшего» способа склейки тайлов больше нет**. В 2023–2026 лучшие решения почти всегда task-specific. Для реального image stitching с параллаксом оптимальны гибриды, которые сначала стабилизируют геометрию, а затем решают seam/fusion как learned mask или inpainting problem. Для video stitching нужно explicitly учитывать temporal trajectory — здесь image-only seam оптимизация недостаточна. Для tiled generation/SR локальное window blending остаётся полезным, но уже не является достаточным: ключевая переменная сместилась с «маски шва» к «согласованию нескольких локальных путей генерации». citeturn24view0turn23academia21turn23academia27turn14academia41turn16academia52turn17academia36turn33academia17turn29academia37

Самые надёжные high-confidence рекомендации по выбору метода такие. Для **статической пары реальных изображений**: UDIS++ как мощный открытый baseline, NIS как high-fidelity frequency-aware baseline, DSFN/RDIStitcher как более свежие 2025-level альтернативы, если важны depth/parallax и seamlessness. Для **видео и потоков**: StabStitch++ как основной научный reference point. Для **панорамной и tiled diffusion generation**: MultiDiffusion как базовый training-free baseline, SyncDiffusion — если решающа global coherence, SpotDiffusion — если решающа эффективность, HiDiffusion/DemoFusion — если bottleneck в high-res inference, FrescoDiffusion — если вас интересует именно 4K image-to-video. Для **просто tiled SR-инференса**: сначала сравнивать Hanning/Gaussian overlap-add против learned alternatives; переходить к более сложным моделям только при подтверждённых semantic/timing артефактах. citeturn24view0turn28view1turn20search0turn23academia27turn14academia41turn16academia52turn17academia36turn33academia17turn29academia39turn29academia37turn11search1 fileciteturn0file0

Открытые вопросы тоже вполне явные. Во-первых, у stitching-сообщества до сих пор нет universally accepted **перцептуальной метрики шва**, которая одинаково хорошо работала бы для real stitching, diffusion stitching и video stitching; новые попытки вроде SIQS и StitchEval пока скорее обещание, чем стандарт. Во-вторых, между image stitching и tiled video generation почти нет unified benchmark’ов: temporal consistency в одной ветви и tiled coherence в другой измеряются разными наборами метрик. В-третьих, часть самых интересных 2025–2026 работ всё ещё находится в статусе **preprint / early code release**, поэтому точные сравнительные выводы по ним нужно считать предварительными. Наконец, в открытых репозиториях заметен licensing gap: код есть, но юридическая пригодность к воспроизводимому внедрению не всегда прозрачно оформлена. citeturn21view0turn23academia27turn29academia37turn9search2turn31search0