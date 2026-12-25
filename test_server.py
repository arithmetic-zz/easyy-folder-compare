import hashlib
import json
import zipfile
from unittest.mock import patch
import socket
import tempfile
import unittest
from pathlib import Path

from server import compare, Handler, HOST, EXCLUDES


class ComparisonTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.a, self.b = (Path(temp.name) / side for side in ('a', 'b'))
        for folder in self.a, self.b:
            (folder / 'sub').mkdir(parents=True)
            (folder / 'sub/same').write_bytes(b'abc')
            (folder / 'sub/change').write_bytes(folder.name.encode())
            (folder / folder.name).touch()
        (self.a / 'size').touch()
        (self.b / 'size').write_text('bigger')
        (self.a / 'sub/link').symlink_to(self.a)
        for name in ['.DS_Store', '._data', 'Icon\r']:
            (self.a / 'sub' / name).touch()
        self.data = dict(SRC=str(self.a), DST=str(self.b), exclude=EXCLUDES, hash=False)

    def results(self):
        progress = []
        rows = list(compare(self.data, lambda *args: progress.append(args)))
        self.assertEqual(progress[-1][1], progress[-1][2])
        return {row[0]:row[1] for row in rows}

    def test_sizes(self):
        self.assertEqual(self.results(), {'sub/same':'same', 'sub/change':'same',
                                          'size':'different', 'a':'missing', 'b':'extra'})

    def test_sha(self):
        self.data['hash'] = True
        result = self.results()
        self.assertEqual(result['sub/change'], 'different')
        self.assertEqual(result['sub/same'], 'same')

    def test_archive_hashed_as_raw_bytes(self):
        archive = self.a / 'sample.zip'
        with zipfile.ZipFile(archive, 'w') as z:
            z.writestr('inner.txt', 'test')
        content = archive.read_bytes()
        (self.b / archive.name).write_bytes(content)
        rows = list(compare(dict(self.data, hash=True), lambda *args: None))
        row = next(r for r in rows if r[0] == archive.name)
        self.assertEqual(row[4:6], [hashlib.sha256(content).hexdigest()] * 2)
        self.assertFalse((self.a / 'inner.txt').exists())

    def test_cloud_replacement_retried_with_current_metadata(self):
        target = self.b / 'sub/same'
        progress = []
        changed = False

        def report(name, done, total):
            nonlocal changed
            progress.append((done, total))
            if name == 'sub/same' and not changed:
                changed = True
                temp = self.b / 'new'
                temp.write_bytes(b'xyz')
                temp.replace(target)

        snapshot = {}
        with patch('server.time.sleep'):
            rows = list(compare(dict(self.data, hash=True), report, snapshot))
        row = next(r for r in rows if r[0] == 'sub/same')
        self.assertEqual(row[1], 'different')
        self.assertEqual(row[5], hashlib.sha256(b'xyz').hexdigest())
        self.assertEqual(snapshot['items']['sub/same'][1][1], target.stat().st_ino)
        self.assertTrue(all(done <= total for done, total in progress))
        self.assertEqual(progress[-1][0], progress[-1][1])

    def test_unstable_file_isolated_and_not_copyable(self):
        snapshot = {}
        changes = 0
        def report(name, done, total):
            nonlocal changes
            if name == 'sub/change' and changes < 10:
                temp = self.b / 'new'
                temp.write_bytes(b'z')
                temp.replace(self.b / name)
                changes += 1
        with patch('server.time.sleep'):
            rows = list(compare(dict(self.data, hash=True), report, snapshot))
        result = {r[0]:r[1] for r in rows}
        self.assertEqual(result['sub/change'], 'unchecked')
        self.assertEqual(result['sub/same'], 'same')
        self.assertNotIn('sub/change', snapshot['items'])

    def test_exclusions(self):
        self.data['exclude'] = ['._*']
        self.assertEqual(len(self.results()), 7)

    def test_metadata_and_office_files(self):
        folder = self.a / '00 ToDo'
        folder.mkdir()
        (folder / 'Kündigungsschreiben.docx').touch()
        (self.b / '.DS_Store 2.txt').touch()
        expected = self.results()
        self.assertIn('00 ToDo/Kündigungsschreiben.docx', expected)
        self.assertIn('.DS_Store 2.txt', expected)
        for path in (self.b / '.DS_Store 2', self.b / 'sub/.DS_Store 3',
                     self.a / '.localized', folder / '~$ndigungsschreiben.docx'):
            path.touch()
        self.assertEqual(self.results(), expected)
        self.data['exclude'] = ['._*', 'Icon\r']
        self.assertEqual(len(self.results()), len(expected) + 5)

    def test_trash_always_excluded(self):
        self.data.update(exclude=[], hash=True)
        expected = self.results()
        for folder in (self.a / '.Trash', self.b / 'sub/.Trash', self.b / '.Trashes'):
            (folder / '2019').mkdir(parents=True)
            (folder / '2019/old.txt').touch()
        self.assertEqual(self.results(), expected)

    def test_invalid_path(self):
        self.data['DST'] += '/missing'
        with self.assertRaises(ValueError):
            self.results()

    def test_http(self):
        body = json.dumps(self.data)
        client, server = socket.socketpair()
        with client, server:
            client.sendall((f'POST /compare HTTP/1.0\r\nHost: {HOST}\r\nOrigin: http://{HOST}\r\n'
                            f'Content-Type: application/json\r\nContent-Length: {len(body)}\r\n\r\n{body}').encode())
            Handler(server, ('127.0.0.1', 1234), None)
            server.shutdown(socket.SHUT_WR)
            result = json.loads(client.makefile('rb').read().splitlines()[-1])
            self.assertTrue(result['complete'])
            self.assertEqual(len(result['rows']), 5)


if __name__ == '__main__':
    unittest.main()
