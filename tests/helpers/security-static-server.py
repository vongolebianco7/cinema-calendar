"""Local-only fixture serving the Cloudflare Pages header policy over TLS."""
import ssl
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

POLICY = []
for line in Path('_headers').read_text().splitlines():
    if line.startswith('  ') and ':' in line:
        key, value = line.strip().split(':', 1)
        POLICY.append((key.strip(), value.strip()))

class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        for key, value in POLICY:
            self.send_header(key, value)
        super().end_headers()

server = ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), Handler)
tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
tls.load_cert_chain(sys.argv[2], sys.argv[3])
server.socket = tls.wrap_socket(server.socket, server_side=True)
server.serve_forever()
