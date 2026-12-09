---
Created: 2025-10-25T13:57
Reviewed: Todo
---
# ODE и SDE

## Ordinary differential equation (ODE)

Рассмотрим динамику $\mathbf{x}(t)\colon \mathbb{R} \to \mathbb{R}^m$. Её можно задать с помощью обыкновенного дифференциального уравнения:

$$
\frac{d\mathbf{x}(t)}{dt} = \mathbf{f}_\theta(\mathbf{x}(t), t),
\qquad \mathbf{x}(t_0) = \mathbf{x}_0.
$$

Здесь $\mathbf{f}_\theta\colon \mathbb{R}^m \times [t_0, t_1] \to \mathbb{R}^m$ — векторное поле. В каждой точке пространства и в каждый момент времени оно задаёт направление движения $\mathbf{x}$.

Зная начальную точку, мы можем найти состояние системы в момент $t_1$:

$$
\mathbf{x}(t_1)
= \mathbf{x}_0
+ \int_{t_0}^{t_1} \mathbf{f}_\theta(\mathbf{x}(t), t)\,dt.
$$

Если $\mathbf{f}_\theta$ задана нейросетью, такое уравнение называют **Neural ODE**.

### Метод Эйлера

В общем случае интеграл нельзя вычислить аналитически, поэтому ODE решают численно. Самый простой численный метод — метод Эйлера, который следует прямо из определения производной:

$$
\frac{\mathbf{x}(t + \Delta t) - \mathbf{x}(t)}{\Delta t}
\approx \mathbf{f}_\theta(\mathbf{x}(t), t).
$$

Отсюда получаем один шаг метода:

$$
\mathbf{x}(t + \Delta t)
= \mathbf{x}(t) + \Delta t \cdot \mathbf{f}_\theta(\mathbf{x}(t), t).
$$

Повторяя этот шаг, мы постепенно доходим от $t_0$ до $t_1$.

![[wiki/gen-ai/figures/5_ode-sde/ode-sde-euler-method.png|296]]

*Иллюстрация метода Эйлера.*

Метод Эйлера быстро накапливает ошибку и может быть неустойчивым. На практике используют более точные методы, например семейство методов Рунге — Кутты.
### Probability path
Теперь вместо одной начальной точки возьмём распределение. Пусть $\mathbf{x}(0) \sim p_0$ — простое базовое распределение, например нормальное, а $p_1$ — распределение данных. ODE переносит каждую точку из начального распределения и тем самым задаёт семейство промежуточных распределений $p_t$. Это семейство называют **probability path**.

![[wiki/gen-ai/figures/5_ode-sde/ode-sde-probability-path.png|356]]

*Probability path, заданный векторным полем.*

Единственная случайность здесь возникает при выборе $\mathbf{x}(0)$. После этого траектория точки полностью детерминирована.
### Теорема Пикара — Линделёфа
Если векторное поле $\mathbf{f}(\mathbf{x}, t)$ непрерывно по $t$ и равномерно липшицево по $\mathbf{x}$, то решение задачи Коши существует и единственно. Равномерная липшицевость означает, что существует константа $L$, для которой

$$
\left\|\mathbf{f}(\mathbf{x}_1, t) - \mathbf{f}(\mathbf{x}_2, t)\right\|
\leq L\left\|\mathbf{x}_1 - \mathbf{x}_2\right\|.
$$

Поэтому поток ODE можно интегрировать в обе стороны:

$$
\begin{aligned}
\mathbf{x}(1)
&= \mathbf{x}(0) + \int_0^1 \mathbf{f}_\theta(\mathbf{x}(t), t)\,dt, \\
\mathbf{x}(0)
&= \mathbf{x}(1) + \int_1^0 \mathbf{f}_\theta(\mathbf{x}(t), t)\,dt.
\end{aligned}
$$

Из единственности решения следуют два важных свойства:
1. **Обратимость.** Между начальной точкой $\mathbf{x}(0)$ и конечной точкой $\mathbf{x}(1)$ существует взаимно однозначное соответствие. Интегрируя ODE назад, мы возвращаемся в исходную точку.
2. **Непересечение траекторий.** Через каждую точку пространства-времени проходит не более одной траектории, поэтому траектории разных семплов не могут пересечься или слиться в один и тот же момент времени.

Чтобы эти свойства гарантированно выполнялись для Neural ODE, нейросеть $\mathbf{f}_\theta$ должна удовлетворять условиям регулярности теоремы.
#### Когда условие Липшица нарушено
Если условие Липшица не выполнено, решение может быть неединственным. Рассмотрим уравнение

$$
\frac{dx}{dt} = \sqrt{x},
\qquad x(0) = 0.
$$

У функции $\sqrt{x}$ бесконечная производная в нуле. Поэтому из одной начальной точки выходят, например, два разных решения:

$$
x(t) = 0
$$
и
$$
x(t) = \frac{t^2}{4}.
$$
Более того, система может произвольное время оставаться в нуле, а затем начать двигаться. В такой ситуации траектория не определяется начальной точкой однозначно, поэтому поток нельзя однозначно обратить.
### Уравнение непрерывности
Если $\mathbf{f}$ равномерно липшицева по $\mathbf{x}$ и непрерывна по $t$, то плотность вдоль траектории удовлетворяет уравнению

$$
\frac{d}{dt}\log p_t(\mathbf{x}(t))
= -\operatorname{tr}\left(
\frac{\partial \mathbf{f}(\mathbf{x}(t), t)}{\partial \mathbf{x}(t)}
\right).
$$
Векторное поле показывает, как перемещаются точки. Дивергенция этого поля показывает, как локально сжимается или расширяется пространство, а значит, как меняется плотность вероятности.

Интегрируя уравнение вдоль траектории, получаем
$$
\log p_1(\mathbf{x}(1))
= \log p_0(\mathbf{x}(0))
- \int_0^1
\operatorname{tr}\left(
\frac{\partial \mathbf{f}(\mathbf{x}(t), t)}{\partial \mathbf{x}(t)}
\right)dt.
$$

> [!important]
> Это уравнение даёт плотность только вдоль конкретной траектории. Для выбранной $\mathbf{x}(0)$ мы получаем значение $p_1(\mathbf{x}(1))$, но не аналитическую функцию $p_t(\mathbf{x})$ во всём пространстве.

#### Частная и полная производные
В **эйлеровом описании** мы фиксируем точку пространства $\mathbf{x}$ и изучаем поле плотности $p(\mathbf{x}, t)$. Пространственная координата и время независимы, поэтому возникает PDE:

$$
\frac{\partial p(\mathbf{x}, t)}{\partial t} = \ldots
$$

Результат — функция, которая задаёт плотность для любой пары $(\mathbf{x}, t)$.

В **лагранжевом описании** мы движемся вместе с одной точкой: $\mathbf{x} = \mathbf{x}(t)$. Тогда $p(\mathbf{x}(t), t)$ становится функцией только времени, и возникает ODE:

$$
\frac{d}{dt}p(\mathbf{x}(t), t) = \ldots
$$

Результат — одно значение плотности в каждый момент времени вдоль выбранной траектории.

#### Continuous Normalizing Flows

Уравнение непрерывности лежит в основе **Continuous Normalizing Flows (CNF)**. Оно позволяет вычислять likelihood данных и обучать модель методом максимального правдоподобия.

Главная вычислительная трудность — след якобиана $\partial \mathbf{f}/\partial \mathbf{x}$. Полный якобиан дорог при большой размерности, поэтому на практике применяют **Hutchinson's trace estimator**. Для обучения с ограниченной памятью также используют **adjoint method**, который позволяет вычислять градиенты через решение ODE без хранения всех промежуточных состояний.

## Stochastic differential equation (SDE)

Рассмотрим стохастический процесс $\mathbf{x}(t)$ с начальным условием $\mathbf{x}(0) \sim p_0 = \pi$. Его динамика задаётся SDE:

$$
d\mathbf{x}
= \mathbf{f}(\mathbf{x}, t)\,dt
+ g(t)\,d\mathbf{w}.
$$

Здесь $\mathbf{f}(\mathbf{x}, t)$ — **drift**, $g(t)$ — скалярный коэффициент **diffusion**, а $\mathbf{w}(t)$ — винеровский процесс. Если $g(t) = 0$, SDE превращается в обычное ODE.

### Винеровский процесс

Винеровский процесс $\mathbf{w}(t)$ определяется тремя свойствами:

1. $\mathbf{w}(0) = \mathbf{0}$ почти наверное.
2. Его приращения независимы.
3. Для $t > s$ выполняется

$$
\mathbf{w}(t) - \mathbf{w}(s)
\sim \mathcal{N}\left(\mathbf{0}, (t-s)\mathbf{I}\right).
$$

Поэтому на малом интервале $dt$:

$$
d\mathbf{w}
= \mathbf{w}(t + dt) - \mathbf{w}(t)
\sim \mathcal{N}(\mathbf{0}, \mathbf{I}\,dt)
= \boldsymbol{\epsilon}\sqrt{dt},
\qquad
\boldsymbol{\epsilon} \sim \mathcal{N}(\mathbf{0}, \mathbf{I}).
$$

В ODE случайность возникает только при выборе начальной точки. В SDE новые случайные возмущения добавляются на всём протяжении процесса, поэтому даже фиксированное начальное условие $\mathbf{x}(0)$ не определяет траекторию однозначно.

### Уравнение Колмогорова — Фоккера — Планка

Probability path $p_t(\mathbf{x})$ для SDE подчиняется уравнению

$$
\frac{\partial p_t(\mathbf{x})}{\partial t}
= -\nabla_{\mathbf{x}} \cdot
\left(\mathbf{f}(\mathbf{x}, t)p_t(\mathbf{x})\right)
+ \frac{1}{2}g^2(t)\Delta_{\mathbf{x}}p_t(\mathbf{x}).
$$

Здесь дивергенция и лапласиан определены как

$$
\begin{aligned}
\nabla_{\mathbf{x}} \cdot \mathbf{v}(\mathbf{x})
&= \sum_{i=1}^m \frac{\partial v_i(\mathbf{x})}{\partial x_i}
= \operatorname{tr}\left(\frac{\partial \mathbf{v}}{\partial \mathbf{x}}\right), \\
\Delta_{\mathbf{x}}p_t(\mathbf{x})
&= \sum_{i=1}^m \frac{\partial^2 p_t(\mathbf{x})}{\partial x_i^2}.
\end{aligned}
$$

### Langevin SDE

Рассмотрим Langevin dynamics с целевой плотностью $p(\mathbf{x})$:

$$
d\mathbf{x}
= \frac{1}{2}\nabla_{\mathbf{x}}\log p(\mathbf{x})\,dt
+ d\mathbf{w}.
$$

Проверим, что $p(\mathbf{x})$ — стационарная плотность этого процесса. Подставим её вместе с drift и diffusion в уравнение Колмогорова — Фоккера — Планка:

$$
\begin{aligned}
\frac{\partial p(\mathbf{x})}{\partial t}
&= -\nabla_{\mathbf{x}} \cdot
\left(
p(\mathbf{x})\frac{1}{2}\nabla_{\mathbf{x}}\log p(\mathbf{x})
\right)
+ \frac{1}{2}\Delta_{\mathbf{x}}p(\mathbf{x}) \\
&= -\frac{1}{2}\Delta_{\mathbf{x}}p(\mathbf{x})
+ \frac{1}{2}\Delta_{\mathbf{x}}p(\mathbf{x}) \\
&= 0.
\end{aligned}
$$

Значит, $p(\mathbf{x})$ остаётся стационарным распределением этой динамики.

### Probability flow ODE

Для SDE

$$
d\mathbf{x}
= \mathbf{f}(\mathbf{x}, t)\,dt
+ g(t)\,d\mathbf{w}
$$

существует ODE с тем же probability path $p_t$:

$$
d\mathbf{x}
= \left(
\mathbf{f}(\mathbf{x}, t)
- \frac{1}{2}g^2(t)\nabla_{\mathbf{x}}\log p_t(\mathbf{x})
\right)dt.
$$

Это **probability flow ODE**. Равенство probability path можно проверить, подставив оба уравнения в уравнение Колмогорова — Фоккера — Планка.

Разность между исходным drift и drift соответствующего ODE определяется score-функцией

$$
\mathbf{s}(\mathbf{x}, t)
= \nabla_{\mathbf{x}}\log p_t(\mathbf{x}).
$$

Probability flow ODE задаёт более гладкие траектории, потому что в нём нет случайного шума.

![[wiki/gen-ai/figures/5_ode-sde/ode-sde-sde-vs-pf-ode.png]]

*SDE и соответствующее ODE задают одинаковые распределения $p_t$.*

### Reverse SDE

Обратить ODE просто. Для

$$
d\mathbf{x} = \mathbf{f}(\mathbf{x}, t)\,dt
$$

введём обратное время $\tau = 1-t$, так что $d\tau = -dt$. Тогда

$$
d\mathbf{x}
= -\mathbf{f}(\mathbf{x}, 1-\tau)\,d\tau.
$$

Интегрирование этого ODE возвращает нас по той же траектории. В SDE конкретную траекторию обратить нельзя: случайные возмущения неизвестны. Однако можно построить обратный процесс, который воспроизводит те же распределения $p_t$ в обратном порядке.

Для прямого SDE

$$
d\mathbf{x}
= \mathbf{f}(\mathbf{x}, t)\,dt
+ g(t)\,d\mathbf{w}
$$

обратный процесс имеет вид

$$
d\mathbf{x}
= \left(
\mathbf{f}(\mathbf{x}, t)
- g^2(t)\nabla_{\mathbf{x}}\log p_t(\mathbf{x})
\right)dt
+ g(t)\,d\bar{\mathbf{w}},
\qquad dt < 0,
$$

где $\bar{\mathbf{w}}$ — винеровский процесс в обратном времени.

Идею вывода можно представить как цепочку:

1. SDE $\to$ probability flow ODE.
2. Probability flow ODE $\to$ reverse ODE.
3. Reverse ODE $\to$ reverse SDE.

![[wiki/gen-ai/figures/5_ode-sde/ode-sde-reverse-sde-theorem.png]]

![[wiki/gen-ai/figures/5_ode-sde/ode-sde-reverse-sde-proof.png]]

![[wiki/gen-ai/figures/5_ode-sde/ode-sde-reverse-sde-proof-cont.png]]

И здесь снова возникает score-функция. Прямой SDE постепенно добавляет шум к данным, а reverse SDE удаляет его, используя $\nabla_{\mathbf{x}}\log p_t(\mathbf{x})$.

![[wiki/gen-ai/figures/5_ode-sde/ode-sde-forward-reverse-sde.png]]

*Прямой и обратный SDE.*

## Связь SDE и denoising score matching

> [!todo]
> Дописать связь SDE с denoising score matching.
