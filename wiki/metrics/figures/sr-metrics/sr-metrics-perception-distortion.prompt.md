# perception-distortion

**Тип:** data-viz

---

**Промпт для GPT (всё ниже копируй целиком и вставляй):**

---

> Scientific paper style figure, clean and academic. White or very light background, no decorative elements, no 3D, no shadows. Sharp axes with clear labels and units. Color bar with units where applicable. Log scale where appropriate (здесь log scale НЕ нужен, обе оси линейные). Font sans-serif, large enough to read. Match the visual quality of figures in Nature / NeurIPS / ICCV papers.
>
> If multiple panels: arrange as a clean grid (2x1, 2x2, etc.), each panel with its own title above. Consistent color scheme across panels. Add arrows or annotations pointing to key features (см. ниже какие именно).

**Содержимое:**

Один панель, заголовок сверху: "Perception-distortion tradeoff".

Оси (линейные, без чисел, это схематичная иллюстрация):
- Ось X: "Distortion (расстояние до GT)" — слева мало искажений (faithful to GT), вправо растёт. Стрелка подписи: "← ближе к GT".
- Ось Y: "Perceptual quality" — внизу плохо (мыло), вверх лучше (резко, реалистично). Стрелка подписи: "лучше выглядит ↑".

Главный элемент: монотонно НЕубывающая граничная кривола (frontier), идущая из нижнего-левого угла в верхний-правый. Смысл: чтобы поднять perceptual quality (вверх), приходится допустить больше distortion (вправо). Кривая гладкая, слегка вогнутая.

Заштрихуй мягким серым ОБЛАСТЬ ВЫШЕ-ЛЕВЕЕ кривой (между кривой и верхним-левым углом) и подпиши её "недостижимо: и точно, и красиво". Достижимая область это ниже-правее кривой.

Две точки прямо НА кривой с аккуратными выносками:
- Нижняя-левая точка: "PSNR-оптимальная модель (низкий distortion, мыло)".
- Верхняя-правая точка: "генеративный SR (высокий perceptual, дальше от GT)".

Тонкая стрелка вдоль кривой между двумя точками с подписью "движение по границе: резкость ценой точности". Никаких реальных чисел на осях, это концептуальная схема.
