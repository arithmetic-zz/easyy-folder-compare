import json
import socket
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

import server


class AnalysisTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.options = dict(exclude=server.EXCLUDES, ignored=["private"])

    def request(self, route, data=None, lang="de"):
        method = "GET" if data is None else "POST"
        body = json.dumps(data).encode() if data is not None else b""
        headers = (
            f"{method} {route} HTTP/1.0\r\nHost: {server.HOST}\r\n"
            f"Origin: http://{server.HOST}\r\nX-Language: {lang}\r\n"
            f"Content-Type: application/json\r\nContent-Length: {len(body)}\r\n\r\n"
        )
        client, peer = socket.socketpair()
        with client, peer, ThreadPoolExecutor(max_workers=1) as pool:
            peer.settimeout(3)
            client.settimeout(3)
            client.sendall(headers.encode() + body)
            response = pool.submit(self.read_response, client)
            server.Handler(peer, ("127.0.0.1", 1234), None)
            peer.shutdown(socket.SHUT_WR)
            status, content = response.result().split(b"\r\n\r\n", 1)
        self.assertIn(b"200 OK", status)
        return status, content

    @staticmethod
    def read_response(client):
        with client.makefile("rb") as stream:
            return stream.read()

    def analyze(self, data, lang="de"):
        status, content = self.request("/analyze", data, lang)
        self.assertIn(b"application/x-ndjson", status)
        return [json.loads(line) for line in content.splitlines()]

    def test_only_selected_folder_is_read(self):
        (self.folder / "empty").touch()
        (self.folder / "dir").mkdir()
        (self.folder / "dir/report.PDF").write_bytes(b"abc")
        for excluded in [".Trash", "private"]:
            (self.folder / excluded).mkdir()
            (self.folder / excluded / "skip").touch()
        (self.folder / ".DS_Store 2").touch()
        (self.folder / "link").symlink_to(self.folder / "dir")
        for side, key, index in [("source", "SRC", 2), ("destination", "DST", 3)]:
            with self.subTest(side=side):
                data = dict(self.options, side=side, hash=True)
                data[key] = str(self.folder)
                with patch("server.directory", wraps=server.directory) as resolve, \
                        patch("server.digest") as digest, patch("transfer.remember") as remember:
                    messages = self.analyze(data)
                resolve.assert_called_once_with(str(self.folder))
                digest.assert_not_called()
                remember.assert_not_called()
                self.assertTrue(messages[-1]["complete"])
                self.assertNotIn("snapshot", messages[-1])
                expected = [["dir/report.PDF", "inventory", None, None, None, None],
                            ["empty", "inventory", None, None, None, None]]
                expected[0][index], expected[1][index] = 3, 0
                self.assertEqual(messages[-1]["rows"], expected)

    def test_empty_folder(self):
        messages = self.analyze(dict(self.options, side="source", SRC=str(self.folder)))
        self.assertEqual(messages[-1], {"rows": [], "complete": True})

    def test_analysis_permission_error_only_requests_read_access(self):
        data = dict(self.options, side="destination", DST=str(self.folder))
        with patch("server.inventory", side_effect=PermissionError("Access denied")):
            error = self.analyze(data, "en")[-1]["error"]
        self.assertIn("read access", error)
        self.assertNotIn("write access", error)

    def test_multiple_batches(self):
        data = dict(self.options, side="source", SRC=str(self.folder))
        with patch("server.analyze", return_value=(
            [str(index), "inventory", index, None, None, None] for index in range(501)
        )):
            messages = self.analyze(data)
        self.assertEqual([len(message["rows"]) for message in messages], [500, 1])
        self.assertNotIn("complete", messages[0])
        self.assertTrue(messages[-1]["complete"])

    def test_invalid_side_is_rejected_before_access(self):
        with patch("server.directory") as resolve:
            for lang, word in [("de", "Quelle"), ("en", "source")]:
                result = self.analyze(dict(self.options, side="both"), lang)
                self.assertIn(word, result[-1]["error"])
            resolve.assert_not_called()

    def test_dashboard_assets(self):
        with patch.object(server, "ROOT", self.folder):
            for name in ["dashboard.js", "dashboard-data.js", "dashboard.css"]:
                (self.folder / name).write_text(name)
                headers, content = self.request("/" + name)
                self.assertIn(b"text/css" if name.endswith(".css") else b"text/javascript", headers)
                self.assertEqual(content, name.encode())
