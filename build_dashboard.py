#!/usr/bin/env python3
"""Build the standalone X72-1.2 torsional dynamics dashboard.

Reads the source dashboard template and JS, plus the compact UI dataset
(20 KB) and full results JSON produced by dynamics/x72_dynamics.py.
Writes X72_1_2_Dashboard.html next to the digital twin.
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def main() -> None:
    root = Path(__file__).resolve().parent
    template = (root / "src" / "dashboard_template.html").read_text(encoding="utf-8")
    js = (root / "src" / "dashboard.js").read_text(encoding="utf-8")
    ui = json.loads((root / "dynamics" / "x72_dynamics_ui.json").read_text(encoding="utf-8"))
    res = json.loads((root / "dynamics" / "x72_dynamics_results.json").read_text(encoding="utf-8"))

    ui_js = json.dumps(ui, ensure_ascii=False, separators=(",", ":"))
    res_js = json.dumps(res, ensure_ascii=False, separators=(",", ":"))
    html = (
        template
        .replace("/*__DASH_UI__*/", "window.X72_UI = " + ui_js + ";")
        .replace("/*__DASH_RESULTS__*/", "window.X72_RESULTS = " + res_js + ";")
        .replace("/*__DASH_JS__*/", js)
    )
    out = root / "X72_1_2_Dashboard.html"
    out.write_text(html, encoding="utf-8")
    print(f"wrote {out}")
    print(f"size {out.stat().st_size} bytes")


if __name__ == "__main__":
    main()
