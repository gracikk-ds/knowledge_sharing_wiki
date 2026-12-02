---
title: ML Notes Wiki
Updated: 2026-08-17
---
## Классические модели

- [[linear-models|Линейные модели]] — вывод МНК аналитически (нормальные уравнения, QR/SVD для устойчивости) и через градиентный спуск/SGD, регуляризация L1/L2 (ridge/lasso) и разреживание весов, альтернативные лоссы (MAE, MAPE, Huber), линейная классификация через margin, perceptron loss и hinge loss (SVM), логистическая регрессия через MLE и сигмоиду, многоклассовая классификация (one-vs-all, all-vs-all, softmax regression), масштабируемость через hashing trick и шардированные hash-таблицы.

## Генеративные модели

- [[1_elbo-vae|ELBO и VAE]] — вывод ELBO через неравенство Йенсена, разложение на reconstruction и KL, вариационный EM, амортизация и reparameterization trick.
- [[4_ddpm|DDPM]] — forward-процесс диффузии, связь с динамикой Ланжевена, denoising score matching, обратный процесс и ELBO через взгляд на диффузию как VAE.
- [[2_energy-based-models|Energy-based models]] — score-функция, denoising score matching с полным доказательством, динамика Ланжевена и annealed-сэмплирование в NCSN.
- [[3_classifier-guidance|Classifier guidance]] — вывод classifier guidance и classifier-free guidance через разложение условной score-функции по Байесу с guidance scale.
- [[7_discrete-diffusion|Дискретная диффузия и discrete flow matching]] — генерация дискретных последовательностей через D3PM, SEDD, MDLM/MD4 и discrete flow matching.
- [[6_flow-matching|Flow Matching и Conditional Flow Matching]] — построение ODE-переноса между распределениями, conditional flow matching, гауссовы пути, optimal transport, rectified flow и основные параметризации модели.
- [[8_diffusion-forcing|Diffusion Forcing]] — обучение diffusion-модели последовательностей с независимым уровнем шума для каждого токена: связь teacher forcing и full-sequence diffusion, двумерные sampling schedules, causal-семплинг, guidance и ограничения метода.

## Дистилляция

- [[consistency-models|Consistency Models и flow-map семейство]] — one- и few-step генерация через consistency-модели, ShortCut и Mean Flow, их обучение, семплинг и типовые failure modes.
- [[pi-flow|π-Flow: дистилляция через политику и имитацию]] — дистилляция flow-модели через network-free политику, DAgger-подобное imitation learning и малое число вызовов сети.

## Трансформеры

- [[attentions|Attention]] — варианты attention (MHA, MQA, GQA, MLA, gated, linear) и long-context паттерны с разбором trade-off между KV-cache и capacity.
- [[rope|RoPE]] — вывод через матрицы поворота, обобщение на 2D/3D и методы расширения контекста (PI, NTK-aware, YaRN, DyPE).

## Прикладные модели

- [[detr|DETR]] — эволюция DETR-детекторов: недостатки vanilla-версии и их устранение в Deformable, DAB, DN, DINO и CO-DETR.
- [[decoding_llm|Декодирование в LLM]] — стратегии выбора продолжения: greedy decoding, beam search, sampling и генерация нескольких токенов за шаг.
- [[dino|DINO]] — self-supervised энкодеры DINO, DINOv2 и DINOv3 и использование их признаков как perceptual loss и backbone дискриминатора.
- [[dit-architecture|DiT: архитектура видео-модели (Kandinsky-5)]] — устройство видео-DiT от VAE и патчификации до packed attention, conditioning и SR-надстроек Kandinsky-5.
- [[gradient-checkpointing|Gradient checkpointing: меняем вычисления на память]] — точное снижение памяти под активации через сохранение границ сегментов и повторный forward во время backward; вывод компромисса между памятью и вычислениями.
- [[nabla-attention|NABLA: разреженный attention для видео-DiT]] — адаптивный block-sparse attention для длинных видеопоследовательностей и его отличие от статичных локальных окон.
- [[tile-fusion|Склейка тайлов: high-res картинки и видео]] — способы убрать швы и ghosting при тайловой обработке: от пиксельного blending до latent fusion, общей инициализации и архитектурных решений.

## Метрики

- [[quality-metric-vsr|Своя метрика качества для VSR: разметка, модель, обучение]] — доменная VSR-метрика на MUSIQ с псевдоразметкой по чекпоинтам и learning-to-rank обучением.
- [[sr-metrics|Метрики качества в Super-Resolution]] — full-reference, no-reference и субъективные метрики для SR/VSR и perception-distortion trade-off.

## Математика

- [[Yet another math|План просмотра: Yet another math + matstat + ML (Ф. Ульянкин)]] — учебный маршрут по линейной алгебре, математическому анализу, оптимизации, теории вероятностей, математической статистике и классическому ML.

## Системный дизайн

- [[lesson-1_intro|Урок 1: Где/зачем нужен системный дизайн]] — обзорная карта курса: последовательность тем от требований и нагрузки до баз данных, модульности, масштабирования, отзывчивости, поиска и доп. подсистем.
- [[lesson-2_system-requirements|Урок 2: Требования к системе]] — функциональные и нефункциональные требования (cost, scalability, latency, reliability/durability, availability, consistency), CAP-теорема и PACELC, разбор на типовых сервисах (сокращатель ссылок, автодополнение, облачный диск, Telegram, Twitter, Netflix, такси).
- [[lesson-3_system-load|Урок 3: Расчёт нагрузки на систему]] — воронка от MAU/DAU до RPS с поправкой на peak factor, отдельно пользовательский, сетевой (закон Литтла для соединений, стоимость трафика и CDN), вычислительный (пределы чтения/записи БД) и storage-load (репликация ×3, актуальные цены на диски/RAM с поправкой на дефицит памяти 2025–2026), семишаговый алгоритм оценки на собеседовании и разбор на тех же сервисах.
- [[lesson-4_high-level-design|Урок 4: Высокоуровневый дизайн]] — высокоуровневый дизайн как MVP-уровень архитектуры (front-end/back-end/хранилище, балансировка нагрузки для систем с миллионами пользователей) — база, которую следующие уроки насыщают деталями.
- [[lesson-5_choosing-databases|Урок 5: Выбор подходящих баз данных]] — движки B-tree и LSM, row- vs column-хранение, гарантии ACID/BASE/CAP/PACELC, семейства БД (RDBMS, key-value, wide-column, колоночные, документные, object storage) и алгоритм выбора БД под сервис.
- [[lesson-6_modular-design|Урок 6: Модульный подход к дизайну]] — модульная декомпозиция системы на примере интернет-магазина, очереди сообщений: устройство и сравнение RabbitMQ vs Kafka, проектирование сервиса уведомлений и сервиса бронирования.
- [[lesson-7_scaling|Урок 7: Масштабирование системы]] — балансировка нагрузки, распределение и партиционирование данных, репликация и избыточность, консистентное хеширование — на примере абстрактного «сферического» сервиса.
- [[lesson-8_responsiveness|Урок 8: Повышение отзывчивости]] — кэширование (инвалидация, вытеснение, CDN, Netflix Open Connect), генерация ID записей (UUID, сервис-генератор, подход Twitter), протоколы для реального времени: AJAX polling, long-polling, WebSockets, SSE.
- [[lesson-9_search-subsystems|Урок 9: Подсистемы для поиска]] — автодополнение через префиксное дерево, поиск подстрок (префикс-функция, Ахо-Корасик), полнотекстовый поиск и wildcard matching, геопоиск (GeoHash vs QuadTree), архитектура поисковых подсистем.
- [[lesson-10_additional-subsystems|Урок 10: Дополнительные подсистемы]] — ограничение нагрузки (token bucket, leaky bucket, fixed/sliding window, sliding log), модули защиты (прокси, файрвол), внешние сервисы и подсистемы мониторинга.
- [[lesson-3_homework|Google Meet (домашка к уроку 3)]] — черновик функциональных требований видеозвонков (комнаты, аудио/видео, шаринг экрана, чат) и прикидка DAU/MAU для расчёта нагрузки; нефункциональные требования не дописаны.
- [[amazon|Amazon (домашка, Excalidraw)]] — скетч скоупа и требований для системного дизайна интернет-магазина: функциональные требования (просмотр, поиск, корзина, оплата, заказы) и нефункциональные (latency, availability, consistency).

## ML-системный дизайн

- [[payments-info|Платёжный контекст для системы выявления мошенничества]] — участники карточного платежа и их роли, этапы авторизации и движения денег, чарджбэки и оспаривание, виды мошенничества из задачи PayFlow и словарь платёжных терминов.

## Лекции (слайды)

- **Дистилляция** — `distillation/flow-map-models.pdf`: flow-map и few-step дистилляция генеративных моделей.
- **Дистилляция** — `distillation/DMM.pdf`: ODE-free few-step генерация — подходы без численного решения ODE.
- **Метрики** — `metrics/VSR_metrics_pt1.pdf`: метрики качества для задач восстановления видео (часть 1).
- **Метрики** — `metrics/VSR_metrics_pt2.pdf`: метрики качества для задач восстановления видео (часть 2).
- **Математика** — `math/linal.pdf`: лекции Димы Трушина по линейной алгебре (2022–2023) — от СЛАУ, матриц и определителей до векторных пространств и классификации линейных операторов.
- **Математика** — `math/probability_dna.pdf`: «Теория вероятностей: культурный код» — сборник фольклорных задач по элементарной теории вероятностей.
