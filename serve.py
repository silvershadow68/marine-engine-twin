#!/usr/bin/env python3
"""Small read-only LAN viewer server for the marine-engine-twin project.

Run from the repository root:
    python3 serve.py --port 8788 --bind 0.0.0.0

Standard library only. The landing page is index.html; hidden files (.git,
.gitignore, ...), node_modules and directory listings are not served.
"""
from __future__ import annotations

import argparse
import socket
import urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent


class ViewerHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self) -> None:  # noqa: N802 (http.server API)
        parsed = urllib.parse.urlsplit(self.path)
        raw_path = urllib.parse.unquote(parsed.path)
        segments = [s for s in raw_path.split("/") if s]
        # Never expose dotfiles (.git, .gitignore, hidden directories).
        if any(s.startswith(".") for s in segments):
            self.send_error(404, "Not found")
            return
        # Do not serve node_modules or directory listings.
        if segments and segments[0] == "node_modules":
            self.send_error(404, "Not found")
            return
        if raw_path not in ("/", "/index.html") and (raw_path.endswith("/") or ".." in segments):
            self.send_error(404, "Not found")
            return
        return super().do_GET()

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store, max-age=0")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        # Keep the server log compact and readable.
        print(f"[viewer] {self.address_string()} {format % args}", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="LAN static viewer for marine-engine-twin")
    parser.add_argument("--port", type=int, default=8788, help="TCP port (default: 8788)")
    parser.add_argument("--bind", default="0.0.0.0", help="bind address (default: 0.0.0.0)")
    args = parser.parse_args()

    if not (ROOT / "index.html").exists():
        raise SystemExit("index.html not found next to serve.py")

    server = ThreadingHTTPServer((args.bind, args.port), ViewerHandler)
    server.daemon_threads = True
    try:
        ip = socket.gethostbyname(socket.gethostname())
    except OSError:
        ip = args.bind
    print(f"[viewer] root: {ROOT}")
    print(f"[viewer] listening on http://{args.bind}:{args.port}/")
    if args.bind in ("0.0.0.0", "::"):
        print(f"[viewer] LAN URL: http://{ip}:{args.port}/")
    print("[viewer] read-only; Ctrl+C to stop", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[viewer] stopping", flush=True)
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
