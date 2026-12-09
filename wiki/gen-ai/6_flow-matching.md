# Flow Matching и Conditional Flow Matching

Хотим генеративную модель: уметь сэмплировать из сложного $p_{\text{data}}$, имея только датасет. Идея flow matching в том, чтобы построить ODE, которая непрерывно переносит простое базовое распределение $p_0$ (обычно $\mathcal{N}(0, \mathbf{I})$) в $p_{\text{data}}$. Если у нас есть векторное поле скоростей этой ODE, то генерация это просто решение ODE из шумового сэмпла.

$$\frac{d\mathbf{x}_t}{dt} = \mathbf{f}(\mathbf{x}_t, t), \quad t \in [0, 1], \quad \mathbf{x}_0 \sim p_0$$

**Конвенция времени.** Везде в заметке $t = 0$ это шум ($\mathbf{x}_0 \sim p_0 = \mathcal{N}(0, \mathbf{I})$), $t = 1$ это данные ($\mathbf{x}_1 \sim p_{\text{data}}$), ODE интегрируем от $0$ к $1$. В литературе по диффузии конвенция часто обратная (данные при $t=0$, шум растёт с $t$), и смешивать их нельзя: половина знаков в формулах зависит от направления времени.

Поле $\mathbf{f}$ порождает **путь вероятности** $p_t(\mathbf{x})$: распределение в каждый момент времени, плавно переходящее от $p_0$ к $p_{\text{data}}$. Связь между полем и путём задаёт **уравнение непрерывности** (частный случай Fokker-Planck без диффузионного члена, для ODE):

$$\frac{\partial p_t(\mathbf{x})}{\partial t} = -\text{div}\bigl(\mathbf{f}(\mathbf{x}, t)\,p_t(\mathbf{x})\bigr)$$

Здесь $\text{div}$ это дивергенция по $\mathbf{x}$. Уравнение говорит простую вещь: плотность в точке меняется ровно настолько, насколько поле приносит или уносит из неё «массу вероятности».

Полезно сразу разделить два объекта. Поле $\mathbf{f}(\mathbf{x}, t)$ говорит, куда движется конкретная частица, а путь $p_t(\mathbf{x})$ говорит, где в среднем оказывается масса вероятности. Это разные вещи, и не любое поле порождает заданный путь плотностей: они связаны строгим уравнением непрерывности выше.

![[wiki/gen-ai/figures/6_flow-matching/fm-objects-decomposition.png]]

Одна 1D-задача ($p_0 = \mathcal{N}(0,1)$, $p_1$ это смесь трёх гауссиан) с трёх ракурсов: (a) только поле, линии тока расходятся к трём модам; (b) только путь плотности $p_t$, heatmap с маргиналами $p_0$ и $p_1$ по бокам, видно как один гауссиан расщепляется на три моды; (c) оба объекта вместе плюс траектории частиц, каждая приземляется в свою моду.

Интегрируя логарифмическую форму уравнения непрерывности, можно получить замкнутое выражение для плотности вдоль траектории:

$$\log p_1(\mathbf{x}(1)) = \log p_0(\mathbf{x}(0)) - \int_0^1 \text{tr}\left(\frac{\partial \mathbf{f}(\mathbf{x}(t), t)}{\partial \mathbf{x}(t)}\right) dt$$

В принципе это позволяет обучать CNF по maximum likelihood (Neural ODE, Chen et al. 2018), но вычисление следа якобиана на каждом шаге ODE дорого и нестабильно. Flow matching обходит это, обучая поле напрямую. Зная поле $\mathbf{f}$ и стартовое $p_0$, мы однозначно определяем весь путь $p_t$.

### Постановка: чего мы хотим и в чём сложность

Если поле $\mathbf{f}$ известно, генерация тривиальна: сэмплируем $\mathbf{x}_0 \sim p_0$ и решаем ODE любым солвером (Euler, RK45) от $t=0$ до $t=1$. На выходе $\mathbf{x}_1$ это сэмпл из $p_{\text{data}}$.

Проблема в том, что истинное $\mathbf{f}$ мы **не знаем**, и есть две отдельные трудности:

1. Векторных полей, переводящих $p_0$ в $p_{\text{data}}$, существует **бесконечно много**. Какое из них выбрать?
2. Даже если зафиксировать какое-то «целевое» поле, мы не умеем его явно вычислить: $p_t(\mathbf{x})$ в общем случае неизвестно.

![[wiki/gen-ai/figures/6_flow-matching/fm-multiple-fields.png]]

Одни и те же концы $p_0 \to p_{\text{data}}$ соединяет бесконечно много полей: прямые, закрученные, с завихрениями. Задача это выбрать конкретное и при этом вычислимое.

Естественная loss, если бы мы знали целевое поле $\mathbf{f}$, это просто регрессия:

$$\mathcal{L}_{\text{FM}}(\theta) = \mathbb{E}_{t \sim U[0,1]}\;\mathbb{E}_{\mathbf{x} \sim p_t(\mathbf{x})}\bigl\|\mathbf{f}(\mathbf{x}, t) - \mathbf{f}_\theta(\mathbf{x}, t)\bigr\|^2 \to \min_\theta$$

Это **Flow Matching** в наивном виде. Но он невычислим ровно по двум причинам выше: мы не знаем $\mathbf{f}(\mathbf{x}, t)$ и не умеем сэмплировать из $p_t(\mathbf{x})$. Нужен способ обойти обе проблемы сразу.

### Conditional Flow Matching: трюк с латентной переменной

Идея в том, чтобы ввести вспомогательную латентную переменную $\mathbf{z} \sim p(\mathbf{z})$ и разложить путь вероятности как маргинал по ней:

$$p_t(\mathbf{x}) = \int p_t(\mathbf{x} \mid \mathbf{z})\,p(\mathbf{z})\,d\mathbf{z}$$

Здесь $p_t(\mathbf{x} \mid \mathbf{z})$ это **условный путь вероятности**. Смысл такой: маргинальный путь сложный, но условные пути мы конструируем сами, и можем сделать их простыми, чтобы из них легко сэмплировать и легко выписывать условное поле. Условный путь подчиняется своему уравнению непрерывности с **условным векторным полем** $\mathbf{f}(\mathbf{x}, \mathbf{z}, t)$:

$$\frac{\partial p_t(\mathbf{x} \mid \mathbf{z})}{\partial t} = -\text{div}\bigl(\mathbf{f}(\mathbf{x}, \mathbf{z}, t)\,p_t(\mathbf{x} \mid \mathbf{z})\bigr)$$

**Маргинальное поле через условное.** Маргинал $p_t(\mathbf{x})$ и условные $p_t(\mathbf{x}\mid\mathbf{z})$ связаны интегралом по $\mathbf{z}$, и соответствующие поля тоже связаны:

$$\mathbf{f}(\mathbf{x}, t) = \mathbb{E}_{p_t(\mathbf{z} \mid \mathbf{x})}\bigl[\mathbf{f}(\mathbf{x}, \mathbf{z}, t)\bigr] = \int \mathbf{f}(\mathbf{x}, \mathbf{z}, t)\,\frac{p_t(\mathbf{x} \mid \mathbf{z})\,p(\mathbf{z})}{p_t(\mathbf{x})}\,d\mathbf{z}$$

То есть маргинальное поле это ожидание условного по апостериору $p_t(\mathbf{z} \mid \mathbf{x})$. Напрямую использовать формулу мы пока не можем (в ней стоит неизвестное $p_t(\mathbf{x})$), но она понадобится в доказательстве эквивалентности ниже.

> [!note]- Вывод: маргинальное поле порождает $p_t(\mathbf{x})$
> Начинаем с производной маргинала по времени и подставляем разложение $p_t(\mathbf{x}) = \int p_t(\mathbf{x}|\mathbf{z}) p(\mathbf{z}) d\mathbf{z}$:
> $$\frac{\partial p_t(\mathbf{x})}{\partial t} = \int \frac{\partial p_t(\mathbf{x}|\mathbf{z})}{\partial t}\,p(\mathbf{z})\,d\mathbf{z} = \int \bigl(-\text{div}(\mathbf{f}(\mathbf{x}, \mathbf{z}, t)\,p_t(\mathbf{x}|\mathbf{z}))\bigr)\,p(\mathbf{z})\,d\mathbf{z}$$
> Дивергенция берётся по $\mathbf{x}$, а интеграл по $\mathbf{z}$, поэтому $\text{div}$ выносится за интеграл:
> $$\frac{\partial p_t(\mathbf{x})}{\partial t} = -\text{div}\left(\int \mathbf{f}(\mathbf{x}, \mathbf{z}, t)\,p_t(\mathbf{x}|\mathbf{z})\,p(\mathbf{z})\,d\mathbf{z}\right)$$
> Сравнивая с уравнением непрерывности для маргинала $\frac{\partial p_t}{\partial t} = -\text{div}(\mathbf{f}(\mathbf{x}, t) p_t(\mathbf{x}))$, получаем под дивергенцией:
> $$\mathbf{f}(\mathbf{x}, t)\,p_t(\mathbf{x}) = \int \mathbf{f}(\mathbf{x}, \mathbf{z}, t)\,p_t(\mathbf{x}|\mathbf{z})\,p(\mathbf{z})\,d\mathbf{z} \qquad \blacksquare$$

**Геометрическая интуиция.** В каждой точке $(t, \mathbf{x})$ условное поле $\mathbf{f}(\mathbf{x}, \mathbf{z}, t)$ это вектор «куда тянет конкретная цель $\mathbf{z}$». Маргинальное поле это взвешенная сумма этих тяг с весами $w_i = p_t(\mathbf{z}^{(i)} \mid \mathbf{x})$, апостериором «из какой цели я скорее всего пришёл». Чем больше точка похожа на потомка $\mathbf{z}^{(i)}$, тем сильнее эта цель тянет. Это же объясняет, почему оптимальная сеть сходится именно к маргинальному полю: минимум $\mathbb{E}\|V(\mathbf{x}) - U\|^2$ достигается на условном среднем $V^*(\mathbf{x}) = \mathbb{E}[U \mid \mathbf{x}]$, а здесь в роли $U$ стоит условное поле.

![[wiki/gen-ai/figures/6_flow-matching/fm-marginal-averaging.png]]

Маргинальное поле как апостериорное усреднение (conical paths с тремя точками данных). (a) Условные траектории к разным $\mathbf{x}_1$ пересекаются. (b) В точке: прозрачность стрелки пропорциональна весу $w_i$, чёрная стрелка это маргинальное поле. (c) Маргинальные ODE-траектории не пересекаются и расходятся к трём модам.

Теперь вместо наивного FM рассмотрим **Conditional Flow Matching**, где целевой объект это условное поле:

$$\mathcal{L}_{\text{CFM}}(\theta) = \mathbb{E}_{t \sim U[0,1]}\;\mathbb{E}_{\mathbf{z} \sim p(\mathbf{z})}\;\mathbb{E}_{\mathbf{x} \sim p_t(\mathbf{x}|\mathbf{z})}\bigl\|\mathbf{f}(\mathbf{x}, \mathbf{z}, t) - \mathbf{f}_\theta(\mathbf{x}, t)\bigr\|^2$$

Эту loss мы **умеем** считать: сэмплируем $\mathbf{z}$, затем $\mathbf{x}$ из условного пути (он простой по построению), а условное поле $\mathbf{f}(\mathbf{x}, \mathbf{z}, t)$ известно явно. Замечательно, что оптимум при этом тот же самый.

**Теорема (FM = CFM).** Если $\text{supp}(p_t(\mathbf{x})) = \mathbb{R}^m$, то $\argmin_\theta \mathcal{L}_{\text{FM}} = \argmin_\theta \mathcal{L}_{\text{CFM}}$.

То есть оптимизация вычислимой CFM loss даёт то же оптимальное поле $\mathbf{f}_\theta$, что и невычислимая FM loss. Обучая сеть предсказывать **условное** поле, мы в среднем получаем **маргинальное**.

> [!note]- Доказательство: FM и CFM дают один оптимум
> Раскроем квадрат нормы в обеих loss, выбросив $\theta$-независимые константы:
> $$\mathcal{L}_{\text{FM}} = \mathbb{E}_{p_t(\mathbf{x})}\bigl[\|\mathbf{f}_\theta\|^2 - 2\mathbf{f}_\theta^\top\mathbf{f}(\mathbf{x},t)\bigr] + \text{const}, \quad \mathcal{L}_{\text{CFM}} = \mathbb{E}_{p(\mathbf{z})}\mathbb{E}_{p_t(\mathbf{x}|\mathbf{z})}\bigl[\|\mathbf{f}_\theta\|^2 - 2\mathbf{f}_\theta^\top\mathbf{f}(\mathbf{x},\mathbf{z},t)\bigr] + \text{const}$$
> Нужно показать, что совпадают оба оставшихся члена.
>
> **Член $\|\mathbf{f}_\theta\|^2$.** Меняя порядок интегрирования в CFM и сворачивая интеграл по $\mathbf{z}$ обратно в маргинал:
> $$\mathbb{E}_{p(\mathbf{z})}\mathbb{E}_{p_t(\mathbf{x}|\mathbf{z})}\|\mathbf{f}_\theta\|^2 = \int \|\mathbf{f}_\theta\|^2\underbrace{\int p(\mathbf{z})\,p_t(\mathbf{x}|\mathbf{z})\,d\mathbf{z}}_{=\,p_t(\mathbf{x})}\,d\mathbf{x} = \mathbb{E}_{p_t(\mathbf{x})}\|\mathbf{f}_\theta\|^2 \;\checkmark$$
>
> **Перекрёстный член $\mathbf{f}_\theta^\top \mathbf{f}$.** Подставляем формулу маргинального поля $\mathbf{f}(\mathbf{x}, t)\,p_t(\mathbf{x}) = \int \mathbf{f}(\mathbf{x}, \mathbf{z}, t)\,p_t(\mathbf{x}|\mathbf{z})\,p(\mathbf{z})\,d\mathbf{z}$:
> $$\mathbb{E}_{p_t(\mathbf{x})}\bigl[\mathbf{f}_\theta^\top\mathbf{f}(\mathbf{x}, t)\bigr] = \int \mathbf{f}_\theta^\top \int \mathbf{f}(\mathbf{x}, \mathbf{z}, t)\,p_t(\mathbf{x}|\mathbf{z})\,p(\mathbf{z})\,d\mathbf{z}\,d\mathbf{x} = \mathbb{E}_{p(\mathbf{z})}\mathbb{E}_{p_t(\mathbf{x}|\mathbf{z})}\bigl[\mathbf{f}_\theta^\top\mathbf{f}(\mathbf{x}, \mathbf{z}, t)\bigr] \;\checkmark$$
> Оба члена совпали, значит совпадают и $\argmin$. $\blacksquare$
>
> Заметим: совпадают оптимальные $\mathbf{f}_\theta$, но **не значения loss**: отброшенные константы разные, поскольку $\mathbb{E}\|\mathbf{f}(\mathbf{x}, t)\|^2 \ne \mathbb{E}\|\mathbf{f}(\mathbf{x}, \mathbf{z}, t)\|^2$ в общем случае.

Остаётся одно ограничение, которое мы обязаны соблюсти при любом выборе $\mathbf{z}$ и $p_t(\mathbf{x}|\mathbf{z})$. Маргинал должен сходиться к правильным распределениям на концах, и подстановка $p_0 = \mathcal{N}(0,\mathbf{I})$, $p_1 = p_{\text{data}}$ в разложение даёт **граничные условия на условный путь**:

$$\mathcal{N}(0, \mathbf{I}) = \mathbb{E}_{p(\mathbf{z})}\bigl[p_0(\mathbf{x}|\mathbf{z})\bigr], \qquad p_{\text{data}}(\mathbf{x}) = \mathbb{E}_{p(\mathbf{z})}\bigl[p_1(\mathbf{x}|\mathbf{z})\bigr]$$

Иначе мы построим ODE, которая переводит не то распределение и не в то. С этим всё сводится к простой схеме:

**Training:** сэмплируем $t \sim U[0,1]$, $\mathbf{z} \sim p(\mathbf{z})$, затем $\mathbf{x}_t \sim p_t(\mathbf{x}|\mathbf{z})$ и минимизируем $\|\mathbf{f}(\mathbf{x}_t, \mathbf{z}, t) - \mathbf{f}_\theta(\mathbf{x}_t, t)\|^2$.

**Sampling:** $\mathbf{x}_0 \sim \mathcal{N}(0, \mathbf{I})$, затем $\mathbf{x}_1 = \text{ODESolve}_{\mathbf{f}_\theta}(\mathbf{x}_0, 0, 1)$.

Открытыми остаются два вопроса дизайна: **Q1** какое $\mathbf{z}$ выбрать и **Q2** как задать $p_t(\mathbf{x}|\mathbf{z})$.

### Гауссов условный путь [Q2]

Граничные условия не предписывают конкретную форму $p_t(\mathbf{x}|\mathbf{z})$, подойдёт любое семейство, удовлетворяющее им. На практике берут **гауссов условный путь**:

$$p_t(\mathbf{x}|\mathbf{z}) = \mathcal{N}\bigl(\boldsymbol{\mu}_t(\mathbf{z}),\; \boldsymbol{\sigma}_t^2(\mathbf{z})\bigr)$$

Причин три: из гауссиана просто сэмплировать через репараметризацию $\mathbf{x}_t = \boldsymbol{\mu}_t(\mathbf{z}) + \boldsymbol{\sigma}_t(\mathbf{z}) \odot \boldsymbol{\epsilon}$ с $\boldsymbol{\epsilon} \sim \mathcal{N}(0, \mathbf{I})$; условное поле выписывается аналитически; и подбором $\boldsymbol{\mu}_t, \boldsymbol{\sigma}_t$ легко удовлетворить граничные условия.

Но задав путь плотностей, мы зафиксировали только семейство распределений в каждый момент, а не поле. Полей, порождающих один и тот же путь, бесконечно много (то же уравнение непрерывности это одно скалярное уравнение на $m$-компонентное поле). Нам нужно выбрать одно конкретное, и делаем мы это через фиксацию $\boldsymbol{\epsilon}$.

**Что значит фиксировать $\boldsymbol{\epsilon}$.** Обычное сэмплирование берёт новый $\boldsymbol{\epsilon}$ в каждый момент, и о траектории частицы говорить нельзя. Если же зафиксировать $\boldsymbol{\epsilon}$ один раз и смотреть, куда движется эта частица с ростом $t$, мы получаем одну конкретную траекторию $\mathbf{x}_t = \boldsymbol{\mu}_t + \boldsymbol{\sigma}_t \odot \boldsymbol{\epsilon}$, а её скорость это и есть векторное поле в точке, где она находится. Частицы с разными $\boldsymbol{\epsilon}$ при этом никогда не смешиваются: получается самое простое, «ламинарное» поле без завихрений.

![[wiki/gen-ai/figures/6_flow-matching/fm-eps-fixation.png]]

Зачем фиксировать $\boldsymbol{\epsilon}$: (a) без фиксации новый $\boldsymbol{\epsilon}$ в каждый момент даёт несвязанные сэмплы, траектории нет; (b) с фиксацией $\boldsymbol{\epsilon}$ это одна гладкая кривая; (c) поле $\mathbf{f}(\mathbf{x}, t)$ это касательная к проходящей через точку траектории.

Дифференцируя траекторию по $t$ при фиксированном $\boldsymbol{\epsilon}$, получаем общую формулу условного поля для гауссова пути:

$$\boxed{\;\mathbf{f}(\mathbf{x}_t, \mathbf{z}, t) = \boldsymbol{\mu}_t'(\mathbf{z}) + \frac{\boldsymbol{\sigma}_t'(\mathbf{z})}{\boldsymbol{\sigma}_t(\mathbf{z})} \odot \bigl(\mathbf{x}_t - \boldsymbol{\mu}_t(\mathbf{z})\bigr)\;}$$

Здесь $\boldsymbol{\mu}_t'$ и $\boldsymbol{\sigma}_t'$ это производные по $t$. Подставляя конкретные $\boldsymbol{\mu}_t, \boldsymbol{\sigma}_t$, получаем явное поле для любого выбора $\mathbf{z}$.

> [!note]- Вывод условного поля
> Берём формулу сэмплирования и дифференцируем по $t$ при фиксированном $\boldsymbol{\epsilon}$ (он от $t$ не зависит, производная проходит только через $\boldsymbol{\mu}_t$ и $\boldsymbol{\sigma}_t$):
> $$\frac{d\mathbf{x}_t}{dt} = \boldsymbol{\mu}_t'(\mathbf{z}) + \boldsymbol{\sigma}_t'(\mathbf{z}) \odot \boldsymbol{\epsilon}$$
> Левая часть по определению есть условное поле $\mathbf{f}(\mathbf{x}_t, \mathbf{z}, t)$. Выражаем $\boldsymbol{\epsilon}$ обратно через $\mathbf{x}_t$ из формулы сэмплирования, $\boldsymbol{\epsilon} = (\mathbf{x}_t - \boldsymbol{\mu}_t)/\boldsymbol{\sigma}_t$, и подставляем. $\blacksquare$

**Два уровня неединственности.** Произвол выбора в CFM возникает дважды. На **условном** уровне путь $p_t(\mathbf{x}|\mathbf{z})$ фиксирован, а поле выбираем мы: фиксация $\boldsymbol{\epsilon}$ это самый простой выбор, но не единственный (optimal-transport flow, probability flow ODE, другие score-параметризации дают то же семейство плотностей, но другие траектории). На **маргинальном** уровне выбор это сам дизайн пары $(\mathbf{z}, p_t(\mathbf{x}|\mathbf{z}))$, а маргинальное поле уже определяется однозначно через апостериорное усреднение. Оба выбора влияют на геометрию траекторий и число шагов солвера, но не на корректность: любой валидный выбор переводит $p_0$ в $p_{\text{data}}$.

### Conical Gaussian paths: $\mathbf{z} = \mathbf{x}_1$

Первый ответ на Q1: пусть $\mathbf{z} = \mathbf{x}_1$ это конечная точка, сэмпл из датасета. Тогда $p(\mathbf{z}) = p_{\text{data}}(\mathbf{x}_1)$. Граничные условия на маргинал превращаются в условия на условный путь:

$$p_0(\mathbf{x}|\mathbf{x}_1) = \mathcal{N}(0, \mathbf{I}), \qquad p_1(\mathbf{x}|\mathbf{x}_1) = \delta(\mathbf{x} - \mathbf{x}_1)$$

В момент $t=0$ условное распределение это широкий гауссиан, не зависящий от $\mathbf{x}_1$, и при усреднении по $\mathbf{x}_1$ остаётся $\mathcal{N}(0,\mathbf{I})$. В момент $t=1$ это дельта-функция в точке данных, и усреднение даёт обратно $p_{\text{data}}$. Простейшее расписание, удовлетворяющее этому, это линейная интерполяция среднего и убывающая дисперсия:

$$\boldsymbol{\mu}_t(\mathbf{x}_1) = t\mathbf{x}_1, \qquad \boldsymbol{\sigma}_t(\mathbf{x}_1) = 1 - t \quad\Rightarrow\quad p_t(\mathbf{x}|\mathbf{x}_1) = \mathcal{N}\bigl(t\mathbf{x}_1,\, (1-t)^2\mathbf{I}\bigr)$$

То есть $\mathbf{x}_t = t\mathbf{x}_1 + (1-t)\mathbf{x}_0$, где $\mathbf{x}_0 \sim \mathcal{N}(0, \mathbf{I})$ играет роль $\boldsymbol{\epsilon}$. На плоскости $(t, \mathbf{x})$ зона сосредоточения $p_t(\mathbf{x}|\mathbf{x}_1)$ это конус: в $t=0$ широкое распределение с дисперсией 1, сужающееся в точку $\mathbf{x}_1$ к $t=1$. Отсюда название.

![[wiki/gen-ai/figures/6_flow-matching/fm-conical-paths.png]]

Conical paths для трёх разных $\mathbf{x}_1$: каждый стартует из общего $\mathcal{N}(0,\mathbf{I})$ при $t=0$ и сужается в свою точку данных к $t=1$.

Подставляя $\boldsymbol{\mu}_t' = \mathbf{x}_1$, $\boldsymbol{\sigma}_t' = -1$, $\boldsymbol{\sigma}_t = 1-t$ в общую формулу, условное поле упрощается до удивительно простого выражения:

$$\mathbf{f}(\mathbf{x}_t, \mathbf{x}_1, t) = \frac{\mathbf{x}_1 - \mathbf{x}_t}{1 - t} = \mathbf{x}_1 - \mathbf{x}_0$$

Поле **не зависит ни от $t$, ни от $\mathbf{x}_t$**, это просто постоянный вектор из точки шума в точку данных. Условные траектории это прямые линии.

> [!note]- Вывод условного поля и финальной loss
> Поле:
> $$\mathbf{f}(\mathbf{x}_t, \mathbf{x}_1, t) = \mathbf{x}_1 + \frac{-1}{1-t}(\mathbf{x}_t - t\mathbf{x}_1) = \frac{\mathbf{x}_1 - \mathbf{x}_t}{1-t} = \frac{\mathbf{x}_1 - t\mathbf{x}_1 - (1-t)\mathbf{x}_0}{1-t} = \mathbf{x}_1 - \mathbf{x}_0$$
> Подставляем в CFM loss, заменяя сэмплирование $\mathbf{x}_t \sim p_t(\mathbf{x}|\mathbf{x}_1)$ на репараметризацию $\mathbf{x}_t = t\mathbf{x}_1 + (1-t)\mathbf{x}_0$ (тогда матожидание по $p_t(\mathbf{x}|\mathbf{x}_1)$ становится матожиданием по $\mathcal{N}(0,\mathbf{I})$, а таргет $\frac{\mathbf{x}_1-\mathbf{x}_t}{1-t}$ упрощается до $\mathbf{x}_1 - \mathbf{x}_0$):
> $$\mathcal{L} = \mathbb{E}_{t \sim U[0,1]}\;\mathbb{E}_{\mathbf{x}_1 \sim p_{\text{data}}}\;\mathbb{E}_{\mathbf{x}_0 \sim \mathcal{N}(0, \mathbf{I})}\bigl\|(\mathbf{x}_1 - \mathbf{x}_0) - \mathbf{f}_\theta(t\mathbf{x}_1 + (1-t)\mathbf{x}_0,\, t)\bigr\|^2$$

Алгоритм обучения и семплинга получается совсем простой:

**Training:** $\mathbf{x}_1 \sim p_{\text{data}}$, $t \sim U[0,1]$, $\mathbf{x}_0 \sim \mathcal{N}(0,\mathbf{I})$, строим $\mathbf{x}_t = t\mathbf{x}_1 + (1-t)\mathbf{x}_0$ и минимизируем $\|(\mathbf{x}_1 - \mathbf{x}_0) - \mathbf{f}_\theta(\mathbf{x}_t, t)\|^2$.

**Sampling:** $\mathbf{x}_0 \sim \mathcal{N}(0, \mathbf{I})$, затем $\mathbf{x}_1 = \text{ODESolve}_{\mathbf{f}_\theta}(\mathbf{x}_0, 0, 1)$.

Важная оговорка: **условные** траектории прямые по построению, но **маргинальные** траектории, по которым реально идёт обученное поле $\mathbf{f}_\theta$, в общем случае кривые. Маргинальное поле $\mathbf{f}(\mathbf{x}, t) = \mathbb{E}_{p_t(\mathbf{x}_1|\mathbf{x})}[\mathbf{x}_1 - \mathbf{x}_0]$ это усреднение прямых условных полей по апостериору, и оно не прямое. Это ровно картинка апостериорного усреднения из секции про CFM выше: прямые условные траектории пересекаются, а маргинальные ODE-траектории расходятся к модам и не пересекаются.

### Linear interpolation: $\mathbf{z} = (\mathbf{x}_0, \mathbf{x}_1)$

Второй ответ на Q1: пусть $\mathbf{z} = (\mathbf{x}_0, \mathbf{x}_1)$ это **пара** начальной и конечной точек. Совместное распределение $p(\mathbf{x}_0, \mathbf{x}_1)$ это отдельный design choice (к нему вернёмся в следующей секции). Граничные условия теперь требуют дельта-функций на обоих концах:

$$p_0(\mathbf{x}|\mathbf{x}_0, \mathbf{x}_1) = \delta(\mathbf{x} - \mathbf{x}_0), \qquad p_1(\mathbf{x}|\mathbf{x}_0, \mathbf{x}_1) = \delta(\mathbf{x} - \mathbf{x}_1)$$

Проверка на $t=0$ даёт $\int \delta(\mathbf{x} - \mathbf{x}_0)\,p(\mathbf{x}_0, \mathbf{x}_1)\,d\mathbf{x}_0\,d\mathbf{x}_1 = p_{X_0}(\mathbf{x})$, маргинал по $\mathbf{x}_0$, что и нужно. Важно, что это работает при **любом** совместном $p(\mathbf{x}_0, \mathbf{x}_1)$, независимость не требуется. Параметризация это прямая интерполяция между концами с пренебрежимо малой дисперсией:

$$\boldsymbol{\mu}_t = t\mathbf{x}_1 + (1-t)\mathbf{x}_0, \qquad \boldsymbol{\sigma}_t = \delta \;(\text{малая константа})$$

Строго дельты получаются в пределе $\delta \to 0$, но на практике берут гауссиан с очень малой $\delta^2$: итоговое поле от $\delta$ не зависит. На плоскости $(t, \mathbf{x})$ это **тонкая трубка постоянной ширины** $\delta$ вместо конуса.

![[wiki/gen-ai/figures/6_flow-matching/fm-linear-tubes.png]]

Linear interpolation: условный путь это трубка постоянной ширины вокруг прямой $\mathbf{x}_0 \to \mathbf{x}_1$, в отличие от расширяющегося конуса варианта с $\mathbf{z} = \mathbf{x}_1$.

Поле получается тем же, что и в conical paths, но другим путём: $\boldsymbol{\mu}_t' = \mathbf{x}_1 - \mathbf{x}_0$, $\boldsymbol{\sigma}_t' = 0$, и второй член зануляется сразу:

$$\mathbf{f}(\mathbf{x}_t, \mathbf{x}_0, \mathbf{x}_1, t) = \mathbf{x}_1 - \mathbf{x}_0$$

Loss и процедура обучения совпадают с conical, но смысл другой. Главное отличие: linear interpolation **не требует** $p_0 = \mathcal{N}(0, \mathbf{I})$, можно транспортировать любое $p_0$ в любое $p_1$. Это открывает paired-задачи: super-resolution (LQ $\to$ HQ), denoising, style transfer, image-to-image в общей постановке. Conical paths оказываются частным случаем, где $p_0$ зафиксировано как стандартный гауссиан.

| | Conical ($\mathbf{z} = \mathbf{x}_1$) | Linear ($\mathbf{z} = (\mathbf{x}_0, \mathbf{x}_1)$) |
|---|---|---|
| $p_t(\mathbf{x}\mid\mathbf{z})$ | $\mathcal{N}(t\mathbf{x}_1, (1-t)^2\mathbf{I})$ | $\mathcal{N}(t\mathbf{x}_1 + (1-t)\mathbf{x}_0, \delta^2\mathbf{I})$ |
| Форма пути | конус | трубка постоянной ширины |
| Условное поле | $\mathbf{x}_1 - \mathbf{x}_0$ | $\mathbf{x}_1 - \mathbf{x}_0$ |
| $p_0$ обязан быть $\mathcal{N}(0,\mathbf{I})$? | да | нет |
| Парные задачи | нет | да |

Формулы сэмплирования и loss одинаковы, но в варианте A $\mathbf{x}_0$ это случайная величина внутри условного пути, и спаривание шума с данными обязательно независимое. В варианте B обе точки зафиксированы в $\mathbf{z}$, а их совместное распределение $p(\mathbf{x}_0, \mathbf{x}_1)$ можно выбирать.

### Спаривание $(\mathbf{x}_0, \mathbf{x}_1)$: от независимого к оптимальному транспорту

В linear interpolation совместное $p(\mathbf{x}_0, \mathbf{x}_1)$ это свободный параметр. Самый простой выбор это **независимое спаривание** $p_0(\mathbf{x}_0)\,p_1(\mathbf{x}_1)$: берём случайный шум и случайный сэмпл данных. Но он плох геометрически. Случайные пары дают прямые $\mathbf{x}_0 \to \mathbf{x}_1$, которые массово **пересекаются**, и когда маргинальное поле усредняет их в точке пересечения, оно получается «закрученным», а таргет регрессии шумным.

![[wiki/gen-ai/figures/6_flow-matching/fm-coupling-independent-vs-ot.png]]

Независимое спаривание (слева): много пересекающихся линий. OT-спаривание (справа): близкие точки соединены, пересечений почти нет, пути прямее.

Идея **OT-CFM** (Tong et al.) в том, чтобы заменить случайное спаривание на оптимальное по транспорту: соединять близкие точки. Внутри минибатча из $\mathbf{x}_0$ и $\mathbf{x}_1$ решается дискретная задача оптимального транспорта (точный OT через Earth-Mover решатель, а не Sinkhorn; Sinkhorn идёт в энтропийном варианте Schrödinger Bridge), и пары сэмплируются из полученного плана $\pi(\mathbf{x}_0, \mathbf{x}_1)$ с квадратичной стоимостью $\|\mathbf{x}_0 - \mathbf{x}_1\|^2$:

$$q(\mathbf{z}) = \pi(\mathbf{x}_0, \mathbf{x}_1), \qquad \text{остальное в CFM без изменений}$$

Условный путь и поле те же ($\mathbf{x}_1 - \mathbf{x}_0$), меняется только распределение пар. Маргиналы при этом сохраняются: **любой** план с фиксированными маргиналами $p_0$ и $p_1$ даёт правильные граничные условия, так что выбор плана это design choice, а не новая модель. Выигрыш двойной: меньше пересечений делает маргинальное поле прямее (быстрее сэмплинг), а согласованные пары снижают дисперсию таргета регрессии (быстрее обучение). На практике хватает батча порядка 64, при батче 1 OT-CFM вырождается в обычный CFM.

Тонкость: minibatch-OT это не глобальный OT, оценка смещена размером батча. Точный динамический OT восстановился бы только при батче размером с весь датасет. Но сеть «доусредняет» план через оптимизацию, и эмпирически небольшого батча достаточно.

### Rectified flow и reflow: спрямление траекторий

Linear interpolation с независимым спариванием это в точности то, что называют **1-rectified flow**: тот же лосс $\mathbb{E}\|(\mathbf{x}_1 - \mathbf{x}_0) - \mathbf{f}_\theta(\mathbf{x}_t, t)\|^2$ с оптимумом $\mathbf{f}^*(\mathbf{x}, t) = \mathbb{E}[\mathbf{x}_1 - \mathbf{x}_0 \mid \mathbf{x}_t = \mathbf{x}]$. Мы уже знаем, что маргинальные траектории при этом кривые (поле усредняет много пересекающихся условных прямых). Чем прямее траектория, тем крупнее можно брать шаг ODE-солвера, вплоть до одного.

**Reflow** это итерация, которая спрямляет пути. Берём обученную модель и прогоняем ODE из каждого шумового $\mathbf{x}_0$ до конца, получая **детерминированную** конечную точку $\mathbf{z}_1 = \text{ODE}(\mathbf{x}_0)$. Это сгенерированный самой моделью сэмпл, не реальные данные. Теперь у нас новая пара $(\mathbf{x}_0, \mathbf{z}_1)$: тот же шум, привязанный к конкретному выходу, который модель и так выдаёт. На этих парах строим новую линейную интерполяцию и переобучаем поле.

Ключевой момент: концы те же самые. И до, и после reflow модель из $\mathbf{x}_0$ приходит примерно в тот же $\mathbf{z}_1$, но раньше путь между ними был кривой (маргинальное усреднение по многим целям), а теперь мы явно учим модель идти из $\mathbf{x}_0$ в $\mathbf{z}_1$ **по прямой**. Раз каждому $\mathbf{x}_0$ сопоставлен ровно один $\mathbf{z}_1$, а не размазанное по апостериору облако целей, через точку проходит согласованное направление, пересечений меньше, новое поле ближе к постоянному.

![[wiki/gen-ai/figures/6_flow-matching/fm-reflow-straightening.png]]

Синие точки это шум $\mathbf{x}_0$, красные это его детерминированный ODE-конец $\mathbf{z}_1 = \text{ODE}(\mathbf{x}_0)$. Слева: маргинальные траектории из $\mathbf{x}_0$ в $\mathbf{z}_1$ кривые. Справа: reflow переучивает модель идти из тех же $\mathbf{x}_0$ в те же $\mathbf{z}_1$ по прямой.

По сути это self-distillation на собственных сэмплах: «лейблы» $\mathbf{z}_1$ модель генерирует сама, поэтому reflow склонен накапливать ошибку (детали и сколько итераций безопасно в toggle ниже).

Прямизну измеряют метрикой

$$S(\{\mathbf{z}_t\}) = \int_0^1 \mathbb{E}\bigl[\|\mathbf{z}_1 - \mathbf{z}_0 - \dot{\mathbf{z}}_t\|^2\bigr]\, dt$$

где $\mathbf{z}_1 - \mathbf{z}_0$ это хорда (прямой путь от старта до конца), а $\dot{\mathbf{z}}_t$ это фактическая скорость на траектории. $S = 0$ ровно тогда, когда скорость постоянна вдоль всего пути, то есть путь идеально прямой и один шаг Euler точен.

> [!note]- Подводные камни reflow
> Каждая reflow-итерация обучается на парах, сгенерированных предыдущей (неидеальной) ODE, поэтому ошибки аппроксимации накапливаются от итерации к итерации. На практике делают 1–2 итерации. Гарантия сходимости прямизны это $\mathbb{E}_k[S(\{\mathbf{z}^k\})] = \mathcal{O}(1/K)$, и она только «в среднем по $k$», не монотонная. Чистое спрямление при этом может слегка ухудшать качество многошагового сэмплинга, поэтому прямизна это средство, а не самоцель.

Связь с предыдущей секцией: OT-спаривание достигает похожего спрямления **за один проход**, без reflow-итераций, переназначая пары так, чтобы прямые минимально пересекались. Reflow добивается того же итеративно. Любопытно, что **Stable Diffusion 3 reflow не использует**: там обучают только 1-rectified flow, но с logit-normal расписанием сэмплирования $t$ (чаще берут середину траектории, где предсказание скорости труднее всего). FLUX тоже основан на rectified flow.

**Reflow vs дистилляция.** Reflow это довольно грубый приём: он спрямляет поле через переспаривание в data-space, чтобы солверу хватило меньше шагов (или одного, после дополнительной дистилляции). Современные few-step методы (consistency models, MeanFlow, distribution-matching distillation, π-flow) учат модель **прыгать** сразу, не интегрируя ODE по шагам, и обычно дают лучшее качество на 1–4 шагах. MeanFlow, например, учит среднюю скорость на интервале, что и есть один большой прыжок. Так что интуиция верная: для агрессивного few-step выделенная дистилляция обычно выигрывает у reflow, а reflow ближе к препроцессингу-спрямлению поля. Подробнее про few-step дистилляцию: [[pi-flow]].

### Параметризации: velocity, $\mathbf{x}_1$, $\boldsymbol{\epsilon}$, score

Гауссов путь записывается как $\mathbf{x}_t = \alpha_t \mathbf{x}_1 + \sigma_t \boldsymbol{\epsilon}$ (для conical $\alpha_t = t$, $\sigma_t = 1-t$, роль $\boldsymbol{\epsilon}$ играет $\mathbf{x}_0$). Зашумлённое состояние линейно по двум «чистым» компонентам, данным и шуму, поэтому **все целевые величины обучения это одно и то же поле в разных координатах**: velocity $\mathbf{f}$, прогноз данных $\hat{\mathbf{x}}_1$, прогноз шума $\hat{\boldsymbol{\epsilon}}$ и score $\nabla_\mathbf{x}\log p_t$. Зная любую одну плюс наблюдаемое $\mathbf{x}_t$, остальные восстанавливаются линейно.

Ключевой мостик это score гауссиана, $\nabla_\mathbf{x}\log p_t(\mathbf{x}_t|\mathbf{x}_1) = -\boldsymbol{\epsilon}/\sigma_t$, а velocity это $\mathbf{f} = \dot\alpha_t \mathbf{x}_1 + \dot\sigma_t \boldsymbol{\epsilon}$. Отсюда связка velocity и score:

$$\mathbf{f}_t(\mathbf{x}|\mathbf{z}) = \dot{\boldsymbol{\mu}}_t - \dot\sigma_t\,\sigma_t\,\nabla_\mathbf{x}\log p_t(\mathbf{x}|\mathbf{z})$$

Обучать можно любую из них. Для linear FM ($\alpha_t = t$, $\sigma_t = 1-t$) получаются совсем простые переходы: $\mathbf{f} = \mathbf{x}_1 - \mathbf{x}_0$, $\hat{\mathbf{x}}_1 = \mathbf{x}_t + (1-t)\mathbf{f}$, $\hat{\mathbf{x}}_0 = \mathbf{x}_t - t\mathbf{f}$.

Что именно предсказывать это инженерный выбор. v-prediction ($\mathbf{v} = \alpha_t \boldsymbol{\epsilon} - \sigma_t \mathbf{x}_1$, где $\mathbf{x}_1$ это данные, Salimans-Ho) устойчив по всему диапазону SNR и популярен в дистилляции. Прогноз данных $\hat{\mathbf{x}}_1$ предпочтителен при слабом сигнале и коррелированных парах: например в super-resolution, где вход уже близок к таргету, residual $\mathbf{x}_1 - \mathbf{x}_0$ мал по норме и даёт слабые градиенты, а $\hat{\mathbf{x}}_1$ остаётся информативным. По сути выбор параметризации это выбор неявного weighting'а loss по $t$, и при переходе между ними нужно осознанно переносить вес, иначе сместится оптимум.

> [!note]- Точные переходы для общего гауссова пути
> Из $\mathbf{x}_t = \alpha_t \mathbf{x}_1 + \sigma_t \boldsymbol{\epsilon}$ и $\mathbf{f} = \dot\alpha_t \mathbf{x}_1 + \dot\sigma_t \boldsymbol{\epsilon}$ система решается через определитель $\alpha_t\dot\sigma_t - \sigma_t\dot\alpha_t$:
> $$\hat{\mathbf{x}}_1 = \frac{\dot\sigma_t\,\mathbf{x}_t - \sigma_t\,\mathbf{f}}{\alpha_t\dot\sigma_t - \sigma_t\dot\alpha_t}, \qquad \hat{\boldsymbol{\epsilon}} = \frac{\alpha_t\,\mathbf{f} - \dot\alpha_t\,\mathbf{x}_t}{\alpha_t\dot\sigma_t - \sigma_t\dot\alpha_t}, \qquad \nabla_\mathbf{x}\log p_t = -\frac{\boldsymbol{\epsilon}}{\sigma_t}$$
> Деление на определитель и на $\sigma_t$ взрывается у границ ($\sigma_t \to 0$), отсюда нужда в guard'ах и в preconditioning типа EDM ($c_{\text{skip}}, c_{\text{out}}$ зависят от SNR и держат вход, выход и таргет сети единичной дисперсии).

### Семплинг и число шагов (NFE)

Главная стоимость генерации это **NFE** (number of function evaluations), число вызовов сети $\mathbf{f}_\theta$. Семплинг это численное решение ODE от $t=0$ к $t=1$, и сеть зовётся несколько раз на каждый дискретный шаг. Самый простой солвер это Euler:

$$\mathbf{x}_{t+h} = \mathbf{x}_t + h\,\mathbf{f}_\theta(\mathbf{x}_t, t)$$

Один вызов сети на шаг, глобальная ошибка $O(h)$. Солверы выше порядком (Heun делает предиктор-корректор за 2 вызова, $O(h^2)$; RK4 за 4 вызова, $O(h^4)$; adaptive RK45 порядка 5 за ~6 вызовов с контролем ошибки) тратят больше вызовов на шаг, но дают меньшую ошибку, так что шаг можно брать крупнее. Конечная метрика это не число шагов, а $\text{NFE} = N \times (\text{вызовов на шаг})$ при заданной точности.

![[wiki/gen-ai/figures/6_flow-matching/fm-euler-step-curvature.png]]

На кривой траектории шаг Euler промахивается (касательная уходит от пути), и нужно много мелких шагов. На прямой траектории один шаг точен.

Почему FM дешевле диффузии в семплинге: условные пути прямые и с постоянной скоростью, что делает **маргинальное** поле прямее и глаже, чем у диффузии, где траектории петляют. Меньшая кривизна это меньшая локальная ошибка на шаг, значит крупнее допустимый шаг и меньше NFE при той же точности (Lipman сообщает около 60% от NFE диффузии, на практике десятки шагов, порядка 20–50, против 100–1000).

Оговорка важна: прямые только **условные** траектории, а сеть учит **маргинальное** поле, и именно его кривизна лимитирует шаг. Поэтому спрямление маргинали (rectified flow, OT-спаривание) напрямую переводится в меньшее число шагов. Логический предел этого это дистилляция в единицы шагов, вплоть до одного, когда обученное поле амортизируют отдельной сетью. Это уже отдельная тема, см. заметку про few-step дистилляцию ([[pi-flow]]).

![[wiki/gen-ai/figures/6_flow-matching/fm-2d-generation.png]]

Обученный на 2D flow matching: поле переносит $\mathcal{N}(0,\mathbf{I})$ в целевое распределение, траектории сэмплов изгибаются к ближайшей моде.

### Связи с соседними методами

**Score matching (DSM).** CFM использует ту же идею маргинализации, что и Denoising Score Matching: ввести латентную $\mathbf{z}$, выразить маргинальный объект через ожидание условного, обучаться по условному. Разница в целевом объекте: DSM учит $\nabla_\mathbf{x}\log p_t(\mathbf{x})$, CFM учит $\mathbf{f}(\mathbf{x}, t)$. Как показано в секции про параметризации, для гауссова пути это линейно связанные величины, так что методы родственны теснее, чем кажется.

**Probability flow ODE.** В score-based подходе сначала определяют SDE, учат score, а потом собирают ODE: $\frac{d\mathbf{x}}{dt} = \mathbf{f}(\mathbf{x}, t) - \frac{1}{2}g^2(t)\nabla_\mathbf{x}\log p_t(\mathbf{x})$, где правая часть строится из выученного score. Flow matching устраняет посредника и учит поле ODE напрямую.

**Слабый сигнал при парных данных.** Когда $\mathbf{x}_0 \approx \mathbf{x}_1$ (коррелированные пары, как LQ/HQ кадры), residual $\mathbf{x}_1 - \mathbf{x}_0$ мал по норме и градиенты слабые. Помимо прогноза $\mathbf{x}_1$ напрямую (секция про параметризации), помогает $\sigma_t = \sigma_{\min}\, t(1-t)$ вместо константы: дисперсия раздувается в середине пути (стохастический мост).

**Приложения.** Stable Diffusion 3 и FLUX (Esser et al., 2024) это rectified flow на основе CFM: линейная интерполяция, predict velocity, и переразвешивание расписания $t$.

**Источники:**

- [Lipman et al. Flow Matching for Generative Modeling (2022)](https://arxiv.org/abs/2210.02747)
- [Tong et al. Improving and Generalizing Flow-Based Generative Models with Minibatch Optimal Transport (2023)](https://arxiv.org/abs/2302.00482)
- [Liu et al. Flow Straight and Fast: Rectified Flow (2022)](https://arxiv.org/abs/2209.03003)
- [Esser et al. Scaling Rectified Flow Transformers (SD3, 2024)](https://arxiv.org/abs/2403.03206)
- [Salimans & Ho. Progressive Distillation (v-prediction, 2022)](https://arxiv.org/abs/2202.00512)
- [Karras et al. Elucidating the Design Space of Diffusion Models (EDM, 2022)](https://arxiv.org/abs/2206.00364)
- Лекции 11–12 курса Deep Generative Models (Р. Исаченко, МФТИ/ШАД)
