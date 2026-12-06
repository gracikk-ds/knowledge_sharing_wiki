# /// script
# requires-python = ">=3.10"
# ///
"""Compare a chapter .tex with its reference version in git.

  problems  every \\pr{N} and \\gp{N}{...} of the current file must match the reference
            character for character (whitespace aside); numbers absent from the reference
            are reported as invented
  formulas  multisets of formulas of the two versions; use after a layout-only change

Usage:
  python compare_tex.py problems --ref <commit> wiki/math/books/<book>/tex/<chapter>.tex
  python compare_tex.py formulas --ref <commit> wiki/math/books/<book>/tex/<chapter>.tex
The file is looked up at the path it had in <commit>, following renames.
Exit code 1 when differences are found.
"""

from __future__ import annotations

import argparse
import difflib
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path


def git(root: Path, *args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(["git", *args], cwd=root, capture_output=True, text=True)


def path_at(root: Path, rel: str, ref: str) -> str:
    """Path of the file in ``ref``: the name it had in the newest commit of its
    history (renames followed) that is an ancestor of ``ref``."""
    log = git(root, "log", "--follow", "--name-only", "--format=%x00%H", "--", rel).stdout
    for entry in log.split("\0")[1:]:
        commit, *names = entry.split()
        if names and not git(root, "merge-base", "--is-ancestor", commit, ref).returncode:
            return names[0]
    return rel


def read_ref(path: Path, ref: str) -> str:
    root = Path(git(path.parent, "rev-parse", "--show-toplevel").stdout.strip())
    old = path_at(root, path.relative_to(root).as_posix(), ref)
    result = git(root, "show", f"{ref}:{old}")
    if result.returncode:
        raise SystemExit(f"git show {ref}:{old} failed: {result.stderr.strip()}")
    return result.stdout


def strip_comments(text: str) -> str:
    return re.sub(r"(?<!\\)%.*", "", text)


def norm(text: str) -> str:
    return " ".join(text.split())


def braced(text: str, start: int) -> tuple[str, int]:
    """Content of the brace group opening at text[start] == '{' and the index after it."""
    depth = 0
    for i in range(start, len(text)):
        if text[i] == "\\":
            continue
        if text[i] == "{" and text[i - 1] != "\\":
            depth += 1
        elif text[i] == "}" and text[i - 1] != "\\":
            depth -= 1
            if depth == 0:
                return text[start + 1:i], i + 1
    raise ValueError(f"unbalanced braces from offset {start}")


def problems(text: str) -> dict[str, str]:
    text = strip_comments(text)
    found: dict[str, str] = {}
    for m in re.finditer(r"\\gp\{([^}]*)\}", text):
        body, _ = braced(text, m.end())
        found[m.group(1)] = norm(body)
    # A \pr problem runs to the next \pr or to the end of its problemlist.
    for m in re.finditer(r"\\pr\{([^}]*)\}", text):
        rest = text[m.end():]
        stop = re.search(r"\\pr\{|\\end\{problemlist\}", rest)
        found[m.group(1)] = norm(rest[: stop.start() if stop else len(rest)])
    return found


def cmd_problems(path: Path, ref: str) -> int:
    old, new = problems(read_ref(path, ref)), problems(path.read_text())
    bad = 0
    for num, body in new.items():
        if num not in old:
            print(f"[{num}] not in the reference: invented or renumbered problem")
            bad += 1
        elif body != old[num]:
            bad += 1
            print(f"[{num}] differs from the reference:")
            for line in difflib.ndiff([old[num]], [body]):
                print("   ", line)
    print(f"{len(new)} problems checked against {ref}, {bad} with differences")
    return 1 if bad else 0


FORMULA = re.compile(
    r"\\begin\{(equation|align|gather|multline)\*?\}.*?\\end\{\1\*?\}"
    r"|\\\[.*?\\\]|\$\$.*?\$\$|\$[^$]+\$",
    re.S,
)


def cmd_formulas(path: Path, ref: str) -> int:
    old = Counter(norm(m.group(0)) for m in FORMULA.finditer(strip_comments(read_ref(path, ref))))
    new = Counter(norm(m.group(0)) for m in FORMULA.finditer(strip_comments(path.read_text())))
    lost, added = old - new, new - old
    for f, n in lost.items():
        print(f"- ({n}) {f}")
    for f, n in added.items():
        print(f"+ ({n}) {f}")
    print(f"formulas: {sum(old.values())} in {ref}, {sum(new.values())} now; "
          f"{sum(lost.values())} lost, {sum(added.values())} added")
    return 1 if lost or added else 0


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("mode", choices=["problems", "formulas"])
    parser.add_argument("--ref", required=True, help="commit with the reference version")
    parser.add_argument("tex", type=Path)
    args = parser.parse_args()
    path = args.tex.resolve()
    sys.exit(cmd_problems(path, args.ref) if args.mode == "problems" else cmd_formulas(path, args.ref))


if __name__ == "__main__":
    main()
