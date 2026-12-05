---
name: latex-build
description: Как собрать главу в PDF — команда XeLaTeX, пакеты в ~/Library/texmf, русский babel без russian.ldf
type: howto
---

Собирать XeLaTeX дважды (номера формул и ссылки), служебные файлы — вне репозитория, PDF скопировать обратно:

```sh
cd books/demidovich-vtuz-1968
xelatex -interaction=nonstopmode -output-directory=<tmp> limits.tex
xelatex -interaction=nonstopmode -output-directory=<tmp> limits.tex
cp <tmp>/limits.pdf .
```

Собранный PDF коммитится: пользователь читает именно его.

* TeX Live — схема basic в `/usr/local/texlive/2026basic`, папка принадлежит root. Недостающие пакеты ставятся в пользовательское дерево без sudo: `tlmgr --usermode install <пакет>` (дерево уже создано `tlmgr init-usertree`). Уже установлены: `tcolorbox`, `pdfcol`, `tikzfill`, `needspace`, `environ`, `trimspaces`.
* `latexmk` нет, `enumitem` нет.
* `russian.ldf` нет, поэтому русский подключается через `\usepackage[provide=*]{babel}` и `\babelprovide[import,main]{russian}`.
* Шрифты системные: PT Serif, PT Sans, STIX Two Math.
