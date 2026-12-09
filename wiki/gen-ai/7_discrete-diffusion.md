 # Дискретная диффузия и discrete flow matching

Генерация текста почти везде держится на авторегрессии (AR): раскладываем $p(x)=\prod_i p(x_i\mid x_{<i})$ и предсказываем токен за токеном. У этого есть встроенные минусы. Ранняя ошибка не чинится: предсказал плохой токен и едешь с ним дальше, откатить нельзя. Контроль генерации (длина, вставки, структура вроде кода и таблиц) делается костылями на этапе декодирования. И само декодирование строго последовательное, упирается в memory-bandwidth. Хочется как с картинками: порождать всю последовательность сразу и итеративно уточнять, с двусторонним контекстом, тогда модель может чинить ранние ошибки и заполнять пропуски.

Наивный перенос не проходит. В непрерывном случае мы зашумляем гауссовым шумом и учим score $\nabla_x \log p_t$. К тексту это не применить: нельзя добавить «0.1 гауссова шума» к слову cat и получить слегка размытое, но осмысленное слово. Токены дискретны, между ними нет метрики, и $\nabla_x \log p_t$ просто не определён. Нужен другой аппарат, и это теория непрерывно-временных цепей Маркова (continuous-time Markov chain, CTMC). В ней discrete diffusion и discrete flow matching оказываются двумя координатами на одной картинке.

![[wiki/gen-ai/figures/7_discrete-diffusion/discrete-ar-vs-dlm.jpeg]]

AR предсказывает токены слева направо, каждый выход возвращается на вход. DLM стартует с шумного набора токенов и итеративно уточняет всю последовательность сразу. Источник: блог Xiaochen Zhu.

Зафиксируем словарь соответствий с непрерывным случаем, дальше будем на него опираться.

| Непрерывный случай ($\mathbb R^d$) | Дискретный аналог (CTMC) | Что это |
|---|---|---|
| forward SDE / Fokker–Planck | прямое уравнение Колмогорова | как эволюционирует $p_t$ |
| drift + diffusion коэффициенты | rate matrix / generator $Q_t$ | мгновенные скорости переходов |
| score $\nabla_x \log p_t$ | concrete score $p_t(y)/p_t(x)$ | объект для разворота времени |
| reverse SDE | reverse CTMC | генеративный процесс |
| velocity field $u_t$ (flow matching) | probability velocity $u_t$ (DFM) | тот же rate matrix, другой язык |

Одно отличие стоит проговорить сразу, потому что оно меняет интуицию. В непрерывном пространстве масса вероятности течёт плавно вдоль траекторий. В дискретном она телепортируется: за скачок токен целиком меняется на другой, промежуточных состояний нет.

![[wiki/gen-ai/figures/7_discrete-diffusion/discrete-ctmc-bridge.png]]

Непрерывная картина (SDE, score, reverse SDE) сверху и её дискретный аналог (CTMC, concrete score, reverse CTMC) снизу, колонки выровнены. Структура одна и та же, меняется только тип пространства и конкретный объект для разворота времени.

**CTMC: два способа зашумлять и генератор**

Зашумлять текст идейно можно двумя способами: гнать каждый токен к специальному состоянию $[\text{MASK}]$ (absorbing-схема) или к равномерному распределению по словарю (uniform-схема). В absorbing с ростом времени токен в случайный момент превращается в маску и больше из неё не выходит, к концу вся последовательность замаскирована. В uniform токен в случайный момент заменяется на равномерно случайный другой, к концу получаем равномерный шум. Конечное состояние (всё маски или всё равномерно) это стационарное распределение, дискретный аналог «чистого шума».

Дальше смотрим на один токен в одной позиции: его состояние это индекс в словаре $V$, а зашумление это случайное блуждание по словарю. Матрица переходов тут квадратная, $|V|\times|V|$. Для всей последовательности из $L$ токенов состояний уже $V^L$, и общий генератор над ними был бы размера $V^L\times V^L$ (нереально большой). Поэтому процесс факторизуют: каждая позиция зашумляется независимо своей матрицей $|V|\times|V|$, то есть $L$ небольших матриц вместо одной гигантской, и за скачок меняется ровно один токен. Зависимость между позициями возвращается только в обученном reverse-процессе, где denoiser смотрит на всю последовательность сразу.

![[wiki/gen-ai/figures/7_discrete-diffusion/discrete-rate-matrix-general-vs-factorized.png]]

Один токен живёт на словаре, переходы это квадратная матрица. Слева общий генератор по всей последовательности (за скачок меняется что угодно), справа факторизованный (за скачок меняется один токен). Источник: MIT 6.S184 Lecture 05, фигура Yaron Lipman.

Динамику задаёт **rate matrix** (она же generator) $Q_t$. Для $x\neq y$ значение $Q_t(x,y)\ge 0$ это скорость скачка $x\to y$ (вероятность в единицу времени), а диагональ $Q_t(x,x)=-\sum_{y\neq x}Q_t(x,y)$ равна минус суммарной скорости ухода из $x$, чтобы строка переходов давала вероятность 1. За малый шаг $\Delta t$ матрица переходов есть

$$
P_{t+\Delta t\mid t}(x,y) = \delta_{xy} + \Delta t\, Q_t(x,y),
$$

в матричной форме $P\approx I+\Delta t\,Q_t$. Здесь $\delta_{xy}$ это символ Кронекера (1 при $x=y$, иначе 0), $x,y$ это токены, $t$ это время зашумления.

Маргинал $p_t$ подчиняется прямому уравнению Колмогорова (дискретному аналогу уравнения непрерывности), и удобнее всего читать его как баланс прихода и ухода массы в токен $y$:

$$
\frac{d}{dt} p_t(y) = \sum_x Q_t(x,y)\, p_t(x) = \underbrace{\sum_{x\neq y} Q_t(x,y)\, p_t(x)}_{\text{приток в } y} - \underbrace{p_t(y)\sum_{x\neq y} Q_t(y,x)}_{\text{отток из } y}.
$$

Приток это масса, натекающая в $y$ из всех $x$; отток это масса, утекающая из $y$ во все $x$.

> **Картинка (ещё не сгенерирована):** `wiki/gen-ai/figures/7_discrete-diffusion/discrete-mass-flow.prompt.md`
>
> Под картинкой: приток в токен $y$ по входящим рёбрам и отток по исходящим, их разность это скорость изменения $p_t(y)$.

**Обратный процесс и concrete score**

Time-reversal CTMC это снова CTMC, и его off-diagonal rates выражаются аналитически:

$$
\hat Q_t(x,y) = \frac{p_t(y)}{p_t(x)}\, Q_t(y,x), \qquad y\neq x.
$$

Reverse rate из $x$ в $y$ это forward rate по встречному ребру $y\to x$, умноженный на отношение маргиналов $p_t(y)/p_t(x)$. Это отношение называют **concrete score**, оно играет роль score $\nabla_x\log p_t$: для соседних состояний $\frac{p_t(y)}{p_t(x)}-1$ это дискретная конечная разность логарифма плотности. Forward мы задаём сами, значит достаточно выучить concrete score (или, эквивалентно, апостериор чистого токена) и симулировать reverse CTMC из шума. Чем модели ниже отличаются это какой forward выбран, что именно предсказывает сеть и какой лосс.

> [!note]- Две параметризации reverse-процесса (почему они эквивалентны)
> Reverse rate можно записать через апостериор чистых данных $p(x_0\mid x_t=x)$. Раскрывая $p_t(y)/p_t(x)$ через $x_0$:
> $$
> \hat Q_t(x,y) = Q_t(y,x)\sum_{x_0} \frac{p_{t\mid 0}(y\mid x_0)}{p_{t\mid 0}(x\mid x_0)}\, p(x_0\mid x_t=x),
> $$
> и после подстановки Байеса это схлопывается обратно в $Q_t(y,x)\, p_t(y)/p_t(x)$. Поэтому есть два равноправных способа: **denoiser** $p_\theta(x_0\mid x_t)$ (предсказываем чистый токен) и **concrete score** $s_\theta(x_t,t)_y\approx p_t(y)/p_t(x_t)$. Оба приближают один и тот же reverse-генератор.

### D3PM

D3PM это базовая дискретно-**временная** формулировка, исторически первая общая. Forward это категориальная цепь Маркова с матрицами переходов:

$$
q(x_t\mid x_{t-1}) = \mathrm{Cat}\big(x_t;\, x_{t-1} Q_t\big),
$$

где $x$ это one-hot строка, а $Q_t$ это **стохастическая** матрица (строки в сумме 1, в отличие от генератора, где строки в сумме 0; связь $Q_{\text{trans}}\approx I+\Delta t\,Q_{\text{gen}}$). Кумулятивный переход берётся в закрытой форме: $q(x_t\mid x_0)=\mathrm{Cat}(x_t;\, x_0\bar Q_t)$, $\bar Q_t=Q_1\cdots Q_t$, что даёт прямой сэмпл $x_t$ из $x_0$ без рекурсии.

Как задают $Q_t$. Выбирают, к чему сходимся (стационарное распределение) и как быстро (расписание $\beta_t$), а матрицу строят так, чтобы процесс тёк к этому стационару. Содержательно различают ядра:

- **uniform**: токен с вероятностью $\beta_t$ заменяется на равномерно случайный, стационар равномерный;
- **absorbing (masked)**: токен с вероятностью $\beta_t$ уходит в $[\text{MASK}]$ и там остаётся, стационар это вся масса на $[\text{MASK}]$;
- **discretized Gaussian**: вероятность перехода убывает с расстоянием $|i-j|$ между состояниями, имитируя гауссово ядро на упорядоченных (ординальных) данных вроде интенсивностей пикселей.

Для какого домена какое ядро. На изображениях лучшим оказывается discretized Gaussian, он уважает порядок интенсивностей пикселей (на CIFAR-10 лучший D3PM-вариант даже обгоняет непрерывный DDPM по плотности, хотя по качеству сэмплов уступает). Для текста выигрывает absorbing: текст не ординален, а $[\text{MASK}]$ напрямую связывает диффузию с masked language modeling, как в BERT.

![[wiki/gen-ai/figures/7_discrete-diffusion/discrete-d3pm-swissroll-kernels.webp]]

Forward (верх) гонит квантованный swiss-roll к стационару тремя ядрами (uniform, discretized Gaussian, absorbing; insets это сами матрицы $Q$), reverse (низ) восстанавливает данные из стационара. Источник: Hunter Heidenreich по D3PM (Austin et al., 2021).

Обучается D3PM по ELBO (KL между категориальными $q(x_{t-1}\mid x_t,x_0)$ и $p_\theta$) плюс вспомогательный кросс-энтропийный член на предсказание чистого токена. Минус это тяжесть матричных операций при больших словарях и отставание по перплексии от AR (на масштабе D3PM это порядка 2-3x хуже GPT-2).

### SEDD

SEDD переносит в дискретный мир score matching. Сеть моделирует concrete score напрямую, $s_\theta(x,t)_y \approx p_t(y)/p_t(x)$ для соседних $y$. Наивный $\ell_2$-лосс тут расходится: он не штрафует отрицательные предсказания, а отношения вероятностей строго положительны. Поэтому используют **score entropy**, неотрицательный выпуклый лосс типа дивергенции Брегмана, оптимум которого это в точности concrete score. После обучения reverse-генератор собирается как $\hat Q_t(x,y)\propto s_\theta(x,t)_y\,Q_t(y,x)$ и симулируется. Это честный дискретный аналог denoising score matching, и первая дискретная диффузия, конкурентная с AR на масштабе GPT-2.

### MDLM и MD4

Если зафиксировать absorbing-случай и аккуратно посчитать, вся машинерия отношений маргиналов оказывается избыточной. Это параллельно показали MDLM и MD4. Forward на токен это «либо остался собой, либо стал маской»:

$$
q(x_t^i\mid x_0^i) = (1-\alpha_t)\,\delta_{x_0^i} + \alpha_t\,\delta_{[\text{M}]},
$$

где $\alpha_t$ это вероятность быть замаскированным к моменту $t$ (растёт от 0 к 1). Непрерывно-временной ELBO для такого forward схлопывается во взвешенную смесь masked-LM кросс-энтропий:

$$
\mathcal L = \mathbb E_q \int_0^1 \frac{\alpha_t'}{1-\alpha_t}\sum_{i:\,x_t^i=[\text{M}]} \big(-\log p_\theta(x_0^i\mid x_t)\big)\, dt.
$$

На каждом уровне зашумления это обычный masked-LM лосс (восстанови замаскированные токены), а вес $\alpha_t'/(1-\alpha_t)$ тем выше, чем меньше mask-rate: когда контекста видно много, за ошибку штрафуют сильнее. Для $t\sim U[0,1]$ всё упрощается до $\mathbb E\big[\tfrac1t\sum_i \mathbf 1[x_t^i=[\text{M}]](-\log p_\theta)\big]$, это и использует LLaDA.

Отсюда два следствия. Сеть не нужно кондишнить на $t$: уровень шума читается из доли $[\text{MASK}]$ во входе. И связь с BERT становится буквальной, обычный masked-LM это частный случай с одним фиксированным mask-rate и без генеративного сэмплинга, так что BERT с 2018 года неявно обучал denoiser для дискретной диффузии (это post-hoc переосмысление objective, а не исходный замысел BERT). Недостающим куском был только reverse-процесс: как из этого сэмплировать.

![[wiki/gen-ai/figures/7_discrete-diffusion/discrete-mdlm-training-overview.png]]

Слева masked diffusion как усреднение masked-LM лоссов по уровням маскирования, справа перплексия по поколениям дискретных моделей с AR-бейзлайном. Источник: блог Xiaochen Zhu (по MDLM, Sahoo et al., 2024).

Генерация: старт со всех $[\text{MASK}]$, на каждом шаге сеть предсказывает все позиции, стохастический сэмплер раскрывает уверенные и при необходимости снова маскирует неуверенные. Текст «кристаллизуется» как картинка денойзится: сначала функциональные слова и синтаксис, потом содержательные слова, потом конкретика (имена, числа). Связанный результат RADD доказывает, что в absorbing-случае concrete score равен апостериору чистых данных, умноженному на аналитический скаляр от времени, что и объясняет, почему denoiser и concrete-score параметризации тут одно и то же.

### Discrete Flow Matching

Центральный вопрос: чем discrete flow matching (DFM) отличается от дискретной диффузии. Это не одно и то же, но и не разные миры: diffusion это частный случай DFM внутри общего CTMC-фреймворка. Разница в точке старта. В диффузии мы фиксируем forward corruption и разворачиваем его теоремой об обращении времени, для чего учим concrete score. В DFM мы фиксируем **probability path** $p_t$ (траекторию от source $p_0$ к данным $p_1$) и ищем **probability velocity** $u_t$, которая его реализует. Математически $u_t$ это тот же rate matrix, просто названный по аналогии с velocity field непрерывного flow matching, и связаны они дискретным уравнением непрерывности (тем же Колмогоровым).

Для mixture-путей velocity берётся в закрытой форме из denoiser:

$$
u_t^i(a, z) = \frac{\dot\kappa_t}{1-\kappa_t}\Big[\, p_{1\mid t}^i(a\mid z) - \delta_{z_i}(a)\,\Big],
$$

где $z$ это текущее состояние $X_t$, $a$ это кандидат-токен в позицию $i$, $\kappa_t$ это scheduler (растёт от 0 к 1), $p_{1\mid t}$ это обученный denoiser. Обучение это кросс-энтропия denoiser по всем позициям, как у masked-LM (ровно эта формула разбирается в курсе MIT 6.S184, а masked diffusion это её частный случай).

Где реальная разница, а не игра слов: в степени свободы, которую Campbell et al. назвали **CTMC stochasticity**. Один и тот же path $p_t$ реализуется целым семейством rate matrices, они дают одинаковые маргиналы, но разное число скачков в траектории. Это видно прямо в коде toy-реализаций: у сэмплера есть ручка (`div_free` в библиотеке Meta flow_matching, `noise` у Campbell, `stochasticity` у RobinKa), при нуле получаем минимальную детерминированную траекторию, при росте добавляется ре-маскирование уже раскрытых токенов при той же $p_t$. Диффузия фиксирует этот выбор ещё при обучении (он зашит в forward), DFM делает его настраиваемой ручкой на инференсе. Плюс DFM не обязан стартовать из маски или uniform: source, coupling (вплоть до optimal transport) и scheduler выбираются свободно, включая операции вставки и удаления токенов.

$$
\boxed{\;\text{discrete diffusion}\ \subset\ \text{CTMC-based discrete flow matching}\;}
$$

Если сжать: diffusion = «зафиксируй зашумление и обрати его», flow matching = «зафиксируй путь и выучи velocity для него». На пересечении (masked path и независимый coupling) они совпадают, и DFM-лосс схлопывается в MDLM.

![[wiki/gen-ai/figures/7_discrete-diffusion/discrete-diffusion-vs-dfm.png]]

Две философии конструирования. Diffusion фиксирует forward-зашумление и разворачивает его во времени (учит concrete score), DFM фиксирует probability path и учит velocity. На пересечении (masked path) они совпадают, а diffusion это подмножество DFM.

**Практика: text diffusion модели**

В 2024–2026 академические прототипы выросли в крупные модели. Доминирующий рецепт почти везде один: absorbing/masked corruption, двунаправленный (bidirectional) трансформер, лосс как взвешенная masked-CE, итеративное параллельное декодирование от полностью замаскированного холста, затем confidence-based remasking (фиксируем уверенные токены, неуверенные снова маскируем, чтобы сеть могла «передумать»).

Знаковые точки: **SEDD**[3] это CTMC + concrete score, с нуля на масштабе GPT-2. **Plaid**[11] стоит особняком, это continuous (embedding-space) диффузия, не CTMC, важна как контроль (likelihood-based text diffusion масштабируется). **MDLM/MD4**[4][5] это поворот к простому masked-рецепту, перплексия подходит к AR. **LLaDA**[10] это watershed на масштабе LLM: 8B, обучена с нуля на 2.3T токенов плюс SFT, и она заметно ломает reversal curse (на обратном дополнении обгоняет сильные AR-бейзлайны). **Dream** идёт через адаптацию из готовой AR-модели (инициализация весами Qwen2.5), как и линия **DiffuLLaMA/DiffuGPT** (рецепт AR→diffusion: shift-операция плюс отжиг causal-маски в bidirectional), и это сейчас очень сильный и дешёвый ингредиент.

Слабое место стабильно повторяется: vanilla full-sequence диффузия несовместима с KV-cache (каждый denoising-шаг это полный двусторонний проход), а качество зависит от числа шагов и эвристик сэмплера. Отсюда **block / semi-autoregressive diffusion** (BD3-LM: AR между блоками плюс diffusion внутри блока, что возвращает KV-cache и генерацию произвольной длины) и гибриды вроде Eso-LM. Из индустриальных сигналов: коммерческие диффузионные LLM (Mercury, Gemini Diffusion) заявляют 1000+ токенов/с, Google выпустил открытую diffusion-Gemma. Конкретные числа throughput и часть деталей этих моделей это вендорские заявления, не воспроизведённые публично как academic apples-to-apples, относиться к ним стоит осторожно.

> Замечание про свежесть: специфика самых поздних моделей (точные конфиги DiffusionGemma, Dream, Mercury, направления вроде Edit Flows и Neural CTMC, обновлённые оценки compute-gap) идёт из deep-research отчётов и выходит за мой knowledge cutoff. Теоретический костяк выше (D3PM → CTMC → SEDD → MDLM → DFM) это consensus, а конкретные 2026-числа лучше перепроверять по первоисточнику.

**AR против диффузии на 2026**

Не «одно вытеснило другое», а разделение ниш. Diffusion выигрывает там, где AR ограничена структурно: параллельная генерация при низком batch size (AR упирается в memory-bandwidth, diffusion грузит tensor cores), infilling и any-order генерация (двусторонний контекст по построению), глобальное планирование и самокоррекция (можно исправить ранние токены, отсюда устойчивость к reversal curse), и tunable trade-off качество/скорость через число шагов.

AR доминирует там, где важны точная likelihood (diffusion даёт только ELBO-границу), топовое general-качество на больших масштабах, эффективность обучения (compute-gap сокращается, но не закрыт) и зрелая serving-экосистема (KV-cache, speculative decoding, continuous batching дают почти 100% утилизацию GPU при высоком QPS, где параллелизм диффузии даёт убывающую отдачу). Перспективный мостик это Diffusion Duality[12]: uniform-дискретная диффузия выводится как проекция гауссовской непрерывной, что позволяет тащить в текст consistency distillation и метить в few-step генерацию.

**Связь с непрерывным flow matching и diffusion**

Всё из непрерывного случая переносится со заменой объектов: continuity equation становится уравнением Колмогорова, velocity field становится rate matrix, score становится concrete score, reverse SDE становится reverse CTMC, а развилка «фиксируем путь vs фиксируем зашумление» сохраняется буквально. Ещё глубже это видно в Generator Matching (Holderrieth et al.): ODE, SDE и CTMC это частные случаи марковского генератора, и рецепт flow matching (условный путь, маргинализация в маргинальный, регрессия на генератор) один и тот же для всех. Поэтому DFM и непрерывный FM это буквально один рецепт на разных генераторах, а reverse rates, concrete scores и probability velocities это разные координаты на одной транспортной геометрии.

**С чего начать: блоги, ноутбуки, репозитории**

Самый мягкий вход это блоги. [Xiaochen Zhu, «What are Diffusion Language Models?»](https://spacehunterinf.github.io/blog/2025/diffusion-language-models/) даёт мотивацию (AR-минусы против DLM-плюсов) и интуицию «почему дискретно тяжело». [Hunter Heidenreich, «D3PM»](https://hunterheidenreich.com/notes/machine-learning/generative-models/discrete-diffusion-models/) это аккуратный разбор D3PM с swiss-roll визуализацией ядер. [Блог Aaron Lou](https://aaronlou.com/blog/2024/discrete-diffusion/) (автор SEDD) это лучший мост continuous→discrete и интуиция concrete score, а [Sander Dieleman, «Diffusion language models»](https://sander.ai/2023/01/09/diffusion-language.html) объясняет, почему диффузия для текста трудна.

Руками. Начни с [andrew-cr/discrete_flow_models](https://github.com/andrew-cr/discrete_flow_models) (офиц. код Campbell et al.): в `notebooks/toycode_general.ipynb` ~50 строк чистого PyTorch на CPU, где `p_xt_g_x1` это $p_t$, её производная это $\dot p_t$, а блок с $R_t^*$ это $u_t$ выписанная руками; переключение masking↔uniform это раскомментирование веток, а переменная `noise` в цикле сэмплинга это та самая CTMC stochasticity (`0` → детерминированная траектория, `>0` → ре-маскирование при той же $p_t$). Дальше та же математика через API в [ноутбуке 2D discrete flow matching](https://facebookresearch.github.io/flow_matching/notebooks/2d_discrete_flow_matching.html) (`MixtureDiscreteProbPath` ↔ $p_t$, `PolynomialConvexScheduler(n=2)` ↔ $\kappa_t=t^2$, `MixturePathGeneralizedKL` ↔ лосс, `MixtureDiscreteEulerSolver` ↔ Euler по Колмогорову), и компактный текстовый пример [RobinKa/discrete-flow-matching-pytorch](https://github.com/RobinKa/discrete-flow-matching-pytorch) со слайдером демаскирования. Обзор кода D3PM→SEDD→MDLM→LLaDA на ~150 строках модели и ~50 строках обучения без фреймворков: [Janu Verma, «Diffusion Models III»](https://januverma.substack.com/p/diffusion-models-iii-language-models). Официальные репозитории: [SEDD](https://github.com/louaaron/Score-Entropy-Discrete-Diffusion), [MDLM](https://github.com/kuleshov-group/mdlm), [MD4](https://github.com/google-deepmind/md4), [flow_matching](https://github.com/facebookresearch/flow_matching), [LLaDA](https://github.com/ML-GSAI/LLaDA).

Если читать первоисточники по порядку: D3PM[1] → Campbell CTMC[2] → SEDD[3] → MD4[5] и MDLM[4] → Campbell DFM[7] и Gat DFM[8] → Lipman Guide[9]. Лекция [MIT 6.S184 Lecture 05](https://diffusion.csail.mit.edu/2026/docs/20260130_Lecture_05.pdf) это лучший компактный разбор именно дискретной части (rate matrix, factorized CTMC, Колмогоров, DFM-лосс), а строгий непрерывный фундамент это конспект [An Introduction to Flow Matching and Diffusion Models (Holderrieth & Erives)](https://arxiv.org/abs/2506.02070).

**Замечание**:
- Терминология намеренно перегружена. «rate matrix», «generator», «probability velocity» это часто один объект (off-diagonal $\ge 0$, строки в сумме 0). «transition matrix» из D3PM это другое: дискретно-временная стохастическая матрица (строки в сумме 1), связь $Q_{\text{trans}}\approx I+\Delta t\,Q_{\text{gen}}$. Это главный источник путаницы при чтении статей.

**Источники**:

1. [Structured Denoising Diffusion Models in Discrete State-Spaces (D3PM, Austin et al., 2021)](https://arxiv.org/abs/2107.03006)
2. [A Continuous Time Framework for Discrete Denoising Models (Campbell et al., 2022)](https://arxiv.org/abs/2205.14987)
3. [Discrete Diffusion Modeling by Estimating the Ratios of the Data Distribution (SEDD, Lou et al., 2023)](https://arxiv.org/abs/2310.16834)
4. [Simple and Effective Masked Diffusion Language Models (MDLM, Sahoo et al., 2024)](https://arxiv.org/abs/2406.07524)
5. [Simplified and Generalized Masked Diffusion for Discrete Data (MD4, Shi et al., 2024)](https://arxiv.org/abs/2406.04329)
6. [Your Absorbing Discrete Diffusion Secretly Models the Conditional Distributions of Clean Data (RADD, Ou et al., 2024)](https://arxiv.org/abs/2406.03736)
7. [Generative Flows on Discrete State-Spaces (Discrete Flow Matching, Campbell et al., 2024)](https://arxiv.org/abs/2402.04997)
8. [Discrete Flow Matching (Gat et al., 2024)](https://arxiv.org/abs/2407.15595)
9. [Flow Matching Guide and Code (Lipman et al., 2024)](https://arxiv.org/abs/2412.06264)
10. [Large Language Diffusion Models (LLaDA, Nie et al., 2025)](https://arxiv.org/abs/2502.09992)
11. [Likelihood-Based Diffusion Language Models (Plaid, Gulrajani & Hashimoto, 2023)](https://arxiv.org/abs/2305.18619)
12. [The Diffusion Duality (Sahoo et al., 2025)](https://arxiv.org/abs/2506.10892)
