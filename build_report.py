#!/usr/bin/env python3
"""Build the X72-1.2 technical report HTML from REPORT_X72_1_2.md."""
from __future__ import annotations

import markdown
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MD = ROOT / "REPORT_X72_1_2.md"
OUT = ROOT / "X72_1_2_Report.html"

CSS = r"""
@page{size:A4;margin:18mm 17mm 17mm 17mm;}
*{box-sizing:border-box}
html{background:#e9e5dc}
body{margin:0;color:#202a31;background:#fff;font-family:"DejaVu Serif",Georgia,"Times New Roman",serif;
  font-size:10.2pt;line-height:1.48;-webkit-font-smoothing:antialiased}
main{max-width:860px;margin:0 auto;padding:42px 44px 56px;background:#fff}
h1{font-size:26pt;line-height:1.12;margin:0 0 8px;color:#16323c;letter-spacing:-.01em;border-bottom:2px solid #0e6679;padding-bottom:12px}
h2{font-size:14.5pt;line-height:1.2;margin:28px 0 9px;color:#0e6679;border-bottom:1px solid #c9d8da;padding-bottom:5px}
h3{font-size:11.5pt;margin:18px 0 6px;color:#2c4d56}
p{margin:8px 0}
strong{color:#142b33}
em{color:#394c55}
ul,ol{margin:8px 0 10px;padding-left:20px}
li{margin:3px 0}
blockquote{margin:12px 0 16px;padding:10px 14px;background:#f3f7f7;border-left:3px solid #0e6679;color:#34474f;font-size:9.6pt}
blockquote p{margin:0}
code{font-family:"DejaVu Sans Mono",Menlo,Consolas,monospace;font-size:8.4pt;background:#f0f4f4;
  color:#1d4f5c;border:1px solid #dce7e8;border-radius:3px;padding:1px 3px}
pre{background:#10242c;color:#d9eef2;border-radius:6px;padding:12px 14px;overflow:x;font-size:8.5pt;line-height:1.45}
pre code{background:transparent;border:0;color:inherit;padding:0}
table{border-collapse:collapse;width:100%;margin:10px 0 14px;font-size:8.9pt;line-height:1.35}
th{background:#eef4f5;color:#1d3c45;text-align:left;font-weight:650;border:1px solid #cfdcdf;padding:6px 8px;vertical-align:bottom}
td{border:1px solid #d8e3e5;padding:5px 8px;vertical-align:top}
td:last-child,th:last-child{text-align:right}
td:first-child,th:first-child{text-align:left}
img{display:block;max-width:100%;height:auto;margin:12px auto 16px;border:1px solid #d8e3e5;border-radius:4px}
h2{page-break-after:avoid}
table,figure,img{page-break-inside:avoid}
a{color:#0b6172;text-decoration:none;border-bottom:1px dotted #8bb6bf}
@media(max-width:680px){main{padding:26px 20px 40px}h1{font-size:21pt}}
@media print{html{background:#fff}main{max-width:none;padding:0;margin:0}body{font-size:10pt}}
"""


def main() -> None:
    md = MD.read_text(encoding="utf-8")
    body = markdown.markdown(md, extensions=["tables", "sane_lists"])
    html = f"""<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Maxwell · X72-1.2 — Report tecnico</title>
<style>{CSS}</style>
</head>
<body>
<main>
{body}
</main>
</body>
</html>
"""
    OUT.write_text(html, encoding="utf-8")
    print(f"wrote {OUT}")
    print(f"size {OUT.stat().st_size} bytes")


if __name__ == "__main__":
    main()
