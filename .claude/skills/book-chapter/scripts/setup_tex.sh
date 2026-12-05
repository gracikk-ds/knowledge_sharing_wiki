#!/usr/bin/env bash
# Prepare a machine to build book chapters (XeLaTeX + the template's packages and fonts).
#
# Linux: installs TeX Live (scheme-basic) into ~/.local/texlive without sudo, adds the
# packages the template needs, registers the PT and STIX Two fonts with fontconfig and
# runs a smoke test. Safe to re-run: finished steps are skipped.
# macOS: only checks the existing setup (TeX Live basic + `tlmgr --usermode`, system fonts).
#
# Usage: bash setup_tex.sh
set -euo pipefail

TL="${TL_PREFIX:-$HOME/.local/texlive}"
# hyphen-russian is left out on purpose: the Mac build has no Russian hyphenation, and
# with it the two machines break lines differently (see SKILL.md, «Окружение»).
PKGS=(collection-xetex fontspec unicode-math lualatex-math geometry mathtools booktabs
      pgf xcolor tcolorbox pdfcol tikzfill needspace environ trimspaces etoolbox
      paratype stix2-otf)

smoke_test() {
  local dir
  dir="$(mktemp -d)"
  cat > "$dir/smoke.tex" <<'EOF'
\documentclass{article}
\usepackage{fontspec}
\usepackage[provide=*]{babel}
\babelprovide[import,main]{russian}
\babelfont{rm}{PT Serif}
\babelfont{sf}{PT Sans}
\usepackage{unicode-math}
\setmathfont{STIX Two Math}
\usepackage{tikz,tcolorbox,needspace,booktabs,mathtools,geometry}
\tcbuselibrary{skins,breakable}
\begin{document}
Проверка: $\int_0^1 x^2\,dx = \tfrac13$. \textsf{PT Sans}.
\end{document}
EOF
  if (cd "$dir" && xelatex -interaction=nonstopmode -halt-on-error smoke.tex >/dev/null 2>&1); then
    echo "smoke test: OK"
  else
    echo "smoke test: FAILED, log: $dir/smoke.log" >&2
    grep -E '^!|not found' "$dir/smoke.log" >&2 || true
    exit 1
  fi
}

if [[ "$(uname -s)" == "Darwin" ]]; then
  command -v xelatex >/dev/null || { echo "xelatex not found: install TeX Live basic (/usr/local/texlive/<year>basic) and add it to PATH" >&2; exit 1; }
  echo "macOS: missing packages go to the user tree with 'tlmgr --usermode install <pkg>' (after 'tlmgr init-usertree')."
  echo "Fonts PT Serif, PT Sans, STIX Two Math must be installed in the system."
  smoke_test
  exit 0
fi

BIN="$(ls -d "$TL"/bin/*-linux 2>/dev/null | head -n1 || true)"
if [[ -z "$BIN" || ! -x "$BIN/tlmgr" ]]; then
  echo "Installing TeX Live (scheme-basic) into $TL ..."
  work="$(mktemp -d)"
  curl -fsSL -o "$work/install-tl.tar.gz" https://mirror.ctan.org/systems/texlive/tlnet/install-tl-unx.tar.gz
  tar -xzf "$work/install-tl.tar.gz" -C "$work"
  cat > "$work/texlive.profile" <<EOF
selected_scheme scheme-basic
TEXDIR $TL
TEXMFLOCAL $TL/texmf-local
TEXMFSYSVAR $TL/texmf-var
TEXMFSYSCONFIG $TL/texmf-config
TEXMFVAR ~/.texlive/texmf-var
TEXMFCONFIG ~/.texlive/texmf-config
TEXMFHOME ~/texmf
binary_x86_64-linux 1
instopt_adjustpath 0
instopt_letter 0
tlpdbopt_install_docfiles 0
tlpdbopt_install_srcfiles 0
tlpdbopt_autobackup 0
EOF
  (cd "$work"/install-tl-*/ && perl ./install-tl --profile="$work/texlive.profile" --no-interaction >"$work/install.log" 2>&1) \
    || { echo "install-tl failed, log: $work/install.log" >&2; exit 1; }
  BIN="$(ls -d "$TL"/bin/*-linux | head -n1)"
fi
export PATH="$BIN:$PATH"
echo "TeX Live: $BIN"

missing=()
for p in "${PKGS[@]}"; do
  tlmgr info --only-installed "$p" >/dev/null 2>&1 || missing+=("$p")
done
if ((${#missing[@]})); then
  echo "Installing packages: ${missing[*]}"
  tlmgr install "${missing[@]}" >/dev/null
fi

# XeLaTeX finds fonts by family name through fontconfig, which does not look into the
# TeX tree by itself: point it at the two font folders the template uses.
dist="$(kpsewhich -var-value TEXMFDIST)"
conf="$HOME/.config/fontconfig/conf.d/09-texlive-book-fonts.conf"
mkdir -p "$(dirname "$conf")"
cat > "$conf" <<EOF
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<!-- Fonts of the user TeX Live tree for the book-chapter skill (XeLaTeX finds fonts through fontconfig). -->
<fontconfig>
  <dir>$dist/fonts/truetype/paratype</dir>
  <dir>$dist/fonts/opentype/public/stix2-otf</dir>
</fontconfig>
EOF

smoke_test
echo "Done. build.sh finds xelatex in $BIN by itself; for a shell: export PATH=\"$BIN:\$PATH\""
