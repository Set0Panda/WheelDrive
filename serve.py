"""Tiny local server for WheelDrive. Only this PC can reach it.

    py serve.py            serve on http://127.0.0.1:8141
    py serve.py --open     ...and open it in the default browser
"""
import http.server
import os
import sys
import webbrowser

PORT = 8141
URL = f"http://127.0.0.1:{PORT}/"


class Handler(http.server.SimpleHTTPRequestHandler):
    # Windows' registry can map .js to text/plain, which stops ES modules loading.
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".css": "text/css",
        ".html": "text/html; charset=utf-8",
        ".svg": "image/svg+xml",
        ".webmanifest": "application/manifest+json",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=os.path.dirname(os.path.abspath(__file__)), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # the page asks for all its files at once; the default of 5 drops some of them
    allow_reuse_address = False  # on Windows, reuse would let two copies share the port


if __name__ == "__main__":
    want_open = "--open" in sys.argv
    try:
        server = Server(("127.0.0.1", PORT), Handler)
    except OSError:
        print(f"Port {PORT} is busy: WheelDrive is probably already running at {URL}")
        if want_open:
            webbrowser.open(URL)
        sys.exit(0)
    print(f"WheelDrive is running at {URL}\nLeave this window open while you play. Ctrl+C stops it.", flush=True)
    if want_open:
        webbrowser.open(URL)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
