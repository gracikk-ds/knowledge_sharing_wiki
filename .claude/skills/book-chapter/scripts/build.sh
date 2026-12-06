#!/usr/bin/env bash
# Build one chapter: XeLaTeX twice (equation numbers and references), auxiliary files
# outside the repository, the PDF copied to the book folder, one level above tex/.
#
# Usage: bash build.sh wiki/math/books/<book>/tex/<chapter>.tex
# Exit codes: 0 clean build; 1 LaTeX error (no PDF copied); 3 PDF built but the log has
# Overfull boxes, missing glyphs, missing fonts or undefined references, which must be fixed.
set -euo pipefail

[[ $# -eq 1 && -f "$1" ]] || { echo "usage: build.sh <chapter.tex>" >&2; exit 2; }
tex="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
dir="$(dirname "$tex")"
name="$(basename "$tex" .tex)"
[[ "$(basename "$dir")" == tex ]] || { echo "chapter sources live in <book>/tex/, got: $dir" >&2; exit 2; }
book="$(dirname "$dir")"

if ! command -v xelatex >/dev/null; then
  bin="$(ls -d "$HOME"/.local/texlive/bin/*-linux 2>/dev/null | head -n1 || true)"
  [[ -n "$bin" ]] || { echo "xelatex not found: run setup_tex.sh first" >&2; exit 2; }
  export PATH="$bin:$PATH"
fi

out="$(mktemp -d "${TMPDIR:-/tmp}/book-build.XXXXXX")"
cd "$dir"
for pass in 1 2; do
  if ! xelatex -interaction=nonstopmode -halt-on-error -output-directory="$out" "$name.tex" >"$out/pass$pass.out" 2>&1; then
    echo "LaTeX error (pass $pass), log: $out/$name.log" >&2
    grep -n -A6 '^!' "$out/$name.log" | head -40 >&2
    exit 1
  fi
done

cp "$out/$name.pdf" "$book/$name.pdf"
echo "PDF: $book/$name.pdf ($(du -h "$book/$name.pdf" | cut -f1)), log: $out/$name.log"

problems="$(grep -E 'Overfull \\hbox|Overfull \\vbox|Missing character|not found|undefined' "$out/$name.log" || true)"
if [[ -n "$problems" ]]; then
  echo "Warnings to fix:" >&2
  echo "$problems" | sort | uniq -c >&2
  exit 3
fi
echo "Log is clean."
