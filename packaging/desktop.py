"""Entry points for the signed app. The source checkout uses server.py directly."""
import errno
from pathlib import Path

import server


class DesktopServer(server.ThreadingHTTPServer):
    # Wait for active transfers to finish on Quit.
    daemon_threads = False
    timeout = 0.25

    def get_request(self):
        client, address = super().get_request()
        client.settimeout(15)
        return client, address


def main(ready, stopping):
    settings = Path.home() / "Library/Application Support/Easyy Folder Compare"
    settings.mkdir(mode=0o700, parents=True, exist_ok=True)
    server.CONFIG_PATH = settings / ".env.local"
    try:
        with server.CONFIG_PATH.open("x", encoding="utf-8") as file:
            file.write('SRC=""\nDST=""\n')
    except FileExistsError:
        pass

    # A stable origin keeps browser preferences. Never open an occupied port.
    try:
        httpd = DesktopServer(("127.0.0.1", 8766), server.Handler)
    except OSError as err:
        if err.errno != errno.EADDRINUSE:
            raise
        httpd = DesktopServer(("127.0.0.1", 0), server.Handler)
    with httpd:
        server.HOST = f"127.0.0.1:{httpd.server_port}"
        ready(httpd.server_port)
        while not stopping():
            httpd.handle_request()


def smoke_test():
    import socket
    import sys
    import tempfile
    import threading

    assert sys.flags.isolated and sys.flags.no_site and sys.dont_write_bytecode
    assert all(Path(path).parent.samefile(server.ROOT.parent) for path in sys.path)
    assert not server.CONFIG_PATH.exists()
    for route, status in (("/", b"200"), ("/dashboard.js", b"200"), ("/.env.local", b"404")):
        client, connection = socket.socketpair()
        with client, connection:
            client.sendall(f"GET {route} HTTP/1.0\r\nHost: {server.HOST}\r\n\r\n".encode())
            client.settimeout(5)
            connection.settimeout(5)
            def serve():
                server.Handler(connection, ("127.0.0.1", 0), None)
                connection.shutdown(socket.SHUT_WR)
            worker = threading.Thread(target=serve)
            worker.start()
            with client.makefile("rb") as stream:
                response = stream.read()
            worker.join()
            assert response.split()[1] == status
    with tempfile.TemporaryDirectory() as temp:
        src, dst = Path(temp, "src"), Path(temp, "dst")
        for folder in src, dst:
            folder.mkdir()
            (folder / "test.txt").write_bytes(b"Easyy")
        data = dict(SRC=str(src), DST=str(dst), exclude=[], hash=True)
        rows = list(server.compare(data, lambda *_: None))
        assert rows[0][1] == "same" and rows[0][4] == rows[0][5]
        assert list(server.analyze(dict(data, side="source"), lambda *_: None))[0][2] == 5
    print("Bundled runtime smoke test passed")
