import json
from http.client import parse_headers
from io import BytesIO

from study_server import Desk


class MemoryDesk(Desk):
    def setup(self):
        self.rfile, self.wfile = self.request

    def finish(self):
        pass

    def log_message(self, format, *args):
        pass


def request(server, method, path, payload=None, **headers):
    body = b"" if payload is None else json.dumps(payload).encode()
    request_headers = {"Host": f"127.0.0.1:{server.server_port}", "X-Study-Request": "1", "Content-Type": "application/json",
                       "Content-Length": len(body), **headers}
    text = f"{method} {path} HTTP/1.1\r\n"
    text += "".join(f"{key}: {value}\r\n" for key, value in request_headers.items())
    response = BytesIO()
    MemoryDesk((BytesIO(text.encode() + b"\r\n" + body), response), ("127.0.0.1", 12345), server)
    response.seek(0)
    status = int(response.readline().split()[1])
    return status, parse_headers(response), response.read()
