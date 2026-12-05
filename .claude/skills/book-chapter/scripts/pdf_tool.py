# /// script
# requires-python = ">=3.10"
# dependencies = ["pymupdf>=1.24", "pillow>=10"]
# ///
"""Page images of a book scan and checks of a built chapter PDF.

  scan   render book pages of the scan to PNG (book page numbers, the offset is added)
  check  fonts, text layer and page previews of a built PDF, with contact sheets for review
"""

from __future__ import annotations

import argparse
import math
from pathlib import Path

import pymupdf
from PIL import Image


def parse_pages(spec: str) -> list[int]:
    pages: list[int] = []
    for part in spec.split(","):
        a, _, b = part.partition("-")
        pages.extend(range(int(a), int(b or a) + 1))
    return pages


def cmd_scan(args: argparse.Namespace) -> None:
    doc = pymupdf.open(args.pdf)
    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    for book_page in parse_pages(args.pages):
        index = book_page + args.offset - 1
        if not 0 <= index < doc.page_count:
            raise SystemExit(f"book page {book_page} -> PDF page {index + 1} is outside 1..{doc.page_count}")
        page = doc[index]
        clip = None
        if args.clip:
            # Fractions of the page: x0,y0,x1,y1 in 0..1, e.g. 0,0.5,1,1 for the lower half.
            x0, y0, x1, y1 = (float(v) for v in args.clip.split(","))
            r = page.rect
            clip = pymupdf.Rect(r.x0 + x0 * r.width, r.y0 + y0 * r.height, r.x0 + x1 * r.width, r.y0 + y1 * r.height)
        suffix = "-clip" if clip else ""
        path = out / f"p{book_page:03d}{suffix}.png"
        pix = page.get_pixmap(dpi=args.dpi, clip=clip, colorspace=pymupdf.csGRAY)
        pix.save(path)
        print(path, vision_note(pix.width, pix.height, args.dpi))


# Claude 4.7+ models see an image at most 2576 px on the long edge and 4784 visual tokens,
# one token per 28x28 px; a larger image is downscaled before the model reads it.
MAX_EDGE, MAX_TOKENS, TILE = 2576, 4784, 28


def vision_note(w: int, h: int, dpi: int) -> str:
    tokens = math.ceil(w / TILE) * math.ceil(h / TILE)
    scale = min(1.0, MAX_EDGE / max(w, h), math.sqrt(MAX_TOKENS / tokens))
    if scale >= 1.0:
        return f"{w}x{h}, ~{tokens} image tokens"
    return (f"{w}x{h}: the model downscales it to ~{int(w * scale)}x{int(h * scale)}, "
            f"effective {int(dpi * scale)} dpi, ~{MAX_TOKENS} tokens; crop a smaller part to keep the detail")


def contact_sheets(paths: list[Path], out: Path, per_sheet: int = 6, cols: int = 3) -> list[Path]:
    sheets = []
    for start in range(0, len(paths), per_sheet):
        imgs = [Image.open(p) for p in paths[start:start + per_sheet]]
        w = max(i.width for i in imgs)
        h = max(i.height for i in imgs)
        rows = (len(imgs) + cols - 1) // cols
        sheet = Image.new("RGB", (cols * w + (cols - 1) * 8, rows * h + (rows - 1) * 8), "#888")
        for k, img in enumerate(imgs):
            sheet.paste(img, ((k % cols) * (w + 8), (k // cols) * (h + 8)))
        path = out / f"sheet-{start // per_sheet + 1:02d}.png"
        sheet.save(path)
        sheets.append(path)
    return sheets


def cmd_check(args: argparse.Namespace) -> None:
    doc = pymupdf.open(args.pdf)
    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)

    fonts: dict[str, str] = {}
    empty_pages = []
    for i, page in enumerate(doc, start=1):
        for xref, ext, ftype, name, *_ in page.get_fonts(full=True):
            fonts[name] = "embedded" if ext and ext != "n/a" else f"NOT embedded ({ftype})"
        if len(page.get_text().strip()) < 20:
            empty_pages.append(i)

    print(f"pages: {doc.page_count}")
    print("fonts:")
    for name, state in sorted(fonts.items()):
        print(f"  {name}: {state}")
    print("text layer:", "OK on every page" if not empty_pages else f"little or no text on pages {empty_pages}")

    paths = []
    for i, page in enumerate(doc, start=1):
        path = out / f"page-{i:02d}.png"
        page.get_pixmap(dpi=args.dpi).save(path)
        paths.append(path)
    for sheet in contact_sheets(paths, out):
        print(sheet)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="cmd", required=True)

    scan = sub.add_parser("scan", help="render book pages of the scan")
    scan.add_argument("--pdf", required=True, help="the scanned book")
    scan.add_argument("--pages", required=True, help="book pages, e.g. 40-44 or 54,56")
    scan.add_argument("--offset", type=int, default=0, help="PDF page = book page + offset (see the book note)")
    scan.add_argument("--dpi", type=int, default=200)
    scan.add_argument("--clip", help="part of the page as fractions x0,y0,x1,y1, for reading small exponents")
    scan.add_argument("--out-dir", required=True)
    scan.set_defaults(func=cmd_scan)

    check = sub.add_parser("check", help="fonts, text layer and page previews of a built PDF")
    check.add_argument("--pdf", required=True)
    check.add_argument("--dpi", type=int, default=60)
    check.add_argument("--out-dir", required=True)
    check.set_defaults(func=cmd_check)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
