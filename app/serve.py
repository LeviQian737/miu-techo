"""Serve Miu 手帳 at http://localhost:8420 to this computer only.

    python3 app/serve.py            (port 8420; another port: python3 app/serve.py 8421)

Unlike `python3 -m http.server` it listens on 127.0.0.1 only, so nobody else on the network can open the page
(it holds js/secret.js), and it tells the browser not to keep old copies, so a change shows on the next reload.
Google sign-in only works at http://localhost:8420 — the address registered for this app.
"""
import functools, http.server, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8420

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.webmanifest': 'application/manifest+json'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def log_message(self, *args):
        pass

class Server(http.server.ThreadingHTTPServer):
    allow_reuse_address = True

if __name__ == '__main__':
    with Server(('127.0.0.1', PORT), functools.partial(Handler, directory=str(ROOT))) as httpd:
        print(f'Miu 手帳: http://localhost:{PORT}  (Ctrl+C to stop)', flush=True)
        try: httpd.serve_forever()
        except KeyboardInterrupt: pass
