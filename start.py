"""本機預覽伺服器。需要 Python 3.8 以上，不需安裝其他套件。"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
import webbrowser

class Assets(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      '.mjs':'text/javascript', '.js':'text/javascript',
                      '.wasm':'application/wasm', '.task':'application/octet-stream'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

class Server(ThreadingHTTPServer):
    # Windows 預設允許兩個程式占用同一個連接埠，關掉才會改用別的埠
    allow_reuse_address = False

def main():
    root = Path(__file__).resolve().parent / 'site'
    if not (root / 'index.html').is_file():
        sys.exit('Missing site/index.html.')
    handler = partial(Assets, directory=str(root))
    port = int(sys.argv[sys.argv.index('--port') + 1]) if '--port' in sys.argv else 8010
    try:
        server = Server(('127.0.0.1', port), handler)
    except OSError:
        server = Server(('127.0.0.1', 0), handler)
    with server:
        url = 'http://127.0.0.1:%d/' % server.server_port
        print('Learning shape | ' + url + ' | Ctrl+C to stop', flush=True)
        if '--no-browser' not in sys.argv:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

if __name__ == '__main__':
    main()
