"""Раздача тренажёра «Вслепую»: index.html и /health. Только стандартная библиотека."""
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PAGE = (ROOT / 'index.html').read_bytes()
HEADERS = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
}


class Handler(BaseHTTPRequestHandler):
    server_version = 'vslepuyu'
    sys_version = ''

    def _send(self, code, body, ctype, cache='no-cache'):
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', cache)
        for k, v in HEADERS.items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def do_GET(self):
        path = self.path.split('?', 1)[0]
        if path == '/health':
            self._send(200, b'ok', 'text/plain; charset=utf-8')
        elif path in ('/', '/index.html'):
            self._send(200, PAGE, 'text/html; charset=utf-8')
        else:
            self._send(404, 'Не найдено'.encode(), 'text/plain; charset=utf-8')

    do_HEAD = do_GET

    def log_message(self, *args):
        pass


def main():
    port = int(os.environ.get('PORT', '8241'))
    for host in (os.environ.get('HOST', '172.17.0.1'), '127.0.0.1'):
        try:
            srv = ThreadingHTTPServer((host, port), Handler)
            break
        except OSError as e:
            print(f'не удалось занять {host}:{port}: {e}', flush=True)
    else:
        raise SystemExit(1)
    print(f'«Вслепую» слушает {srv.server_address[0]}:{port}', flush=True)
    srv.serve_forever()


if __name__ == '__main__':
    main()
