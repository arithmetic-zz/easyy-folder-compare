import hashlib
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import server
import transfer


class TransferTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        base = Path(temp.name)
        self.src, self.dst = base / 'source', base / 'target'
        for root in (self.src, self.dst):
            (root / 'docs/sub').mkdir(parents=True)
            (root / 'docs/shared').write_bytes(b'same')
        (self.src / 'docs/sub/new').write_bytes(b'new')
        (self.src / 'docs/sub/change').write_bytes(b'abc')
        (self.dst / 'docs/sub/change').write_bytes(b'xyz')
        (self.dst / 'docs/extra').touch()
        (self.src / 'docs/.DS_Store').touch()
        self.options = dict(SRC=str(self.src), DST=str(self.dst),
                            exclude=server.EXCLUDES, hash=True)
        self.progress = []
        self.scan()

    def report(self, *args):
        self.progress.append(args)

    def scan(self):
        snapshot = {}
        self.rows = list(server.compare(self.options, self.report, snapshot))
        self.data = dict(snapshot=transfer.remember(**snapshot), path='docs/', confirm=True)

    def test_preview_and_copy_missing_only(self):
        plan = transfer.preview(self.data)
        self.assertEqual(len(plan['files']), 2)
        self.assertFalse((self.dst / 'docs/sub/new').exists())
        result = transfer.transfer(self.data, self.report)
        self.assertEqual(result, {'docs/sub/new': hashlib.sha256(b'new').hexdigest()})
        self.assertEqual((self.dst / 'docs/sub/change').read_bytes(), b'xyz')
        self.assertEqual(len(transfer.preview(self.data)['files']), 1)
        self.assertEqual(self.progress[-1][1], self.progress[-1][2])

    def test_preview_allows_skipping_read_only_target(self):
        target = self.dst / 'docs/sub/change'
        with patch('transfer.os.access', side_effect=lambda path, mode: path != target.resolve()):
            self.assertEqual(len(transfer.preview(self.data)['files']), 2)
            with self.assertRaises(PermissionError):
                transfer.transfer(dict(self.data, replace=True), self.report)
            self.assertFalse((self.dst / 'docs/sub/new').exists())
            self.assertEqual(list(transfer.transfer(self.data, self.report)), ['docs/sub/new'])
        self.assertEqual(target.read_bytes(), b'xyz')

    def test_source_replaced_while_reading_preserves_target(self):
        replacement = self.src / 'replacement'
        replacement.write_bytes(b'updated')

        def swap(*args):
            if replacement.exists():
                replacement.replace(self.src / 'docs/sub/change')

        with self.assertRaises(ValueError):
            transfer.transfer(dict(self.data, replace=True), swap)
        self.assertEqual((self.dst / 'docs/sub/change').read_bytes(), b'xyz')

    def test_disconnect_finishes_verification_before_stopping(self):
        def disconnect(*args):
            if (self.dst / 'docs/sub/change').read_bytes() == b'abc':
                raise BrokenPipeError()

        with self.assertRaises(BrokenPipeError):
            transfer.transfer(dict(self.data, replace=True), disconnect)
        self.assertFalse((self.dst / 'docs/sub/new').exists())
        self.assertEqual(transfer.preview(self.data)['files'], [['docs/sub/new', 3, False]])

    def test_disconnect_does_not_hide_verification_failure(self):
        target = self.dst / 'docs/sub/new'

        def corrupt_and_disconnect(*args):
            if target.exists():
                target.write_bytes(b'bad')
                raise ConnectionResetError()

        with self.assertRaisesRegex(ValueError, 'SHA-256'):
            transfer.transfer(self.data, corrupt_and_disconnect)

    def test_replace_and_verify_with_sha(self):
        result = transfer.transfer(dict(self.data, replace=True), self.report)
        self.assertEqual(len(result), 2)
        self.assertFalse((self.dst / 'docs/.DS_Store').exists())
        self.assertTrue((self.dst / 'docs/extra').exists())
        self.scan()
        self.assertEqual([r[1] for r in self.rows].count('same'), 3)

    def test_corruption_after_publish_is_detected(self):
        publish = transfer.publish_new
        def corrupt(*args):
            publish(*args)
            (self.dst / 'docs/sub/new').write_bytes(b'bad')
        with patch.object(transfer, 'publish_new', corrupt):
            with self.assertRaisesRegex(ValueError, 'SHA-256'):
                transfer.transfer(self.data, self.report)

    def test_file_and_new_directories(self):
        (self.src / 'a/b').mkdir(parents=True)
        (self.src / 'a/b/leer').touch()
        self.options['hash'] = False
        self.scan()
        verified = transfer.transfer(dict(self.data, path='a/b/leer'), self.report)
        self.assertEqual(verified['a/b/leer'], hashlib.sha256(b'').hexdigest())
        self.assertTrue((self.dst / 'a/b/leer').is_file())

    def test_ignore_directory_both_sides(self):
        self.options['ignored'] = ['docs/sub']
        self.scan()
        self.assertEqual({row[0] for row in self.rows}, {'docs/shared', 'docs/extra'})
        with self.assertRaises(ValueError):
            transfer.preview(self.data)

    def test_symlink_parent(self):
        (self.dst / 'docs/sub').rename(self.dst / 'real')
        (self.dst / 'docs/sub').symlink_to(self.dst / 'real')
        with self.assertRaises(ValueError):
            transfer.transfer(self.data, self.report)
        self.assertFalse((self.dst / 'real/new').exists())

    def test_changed_destination(self):
        target = self.dst / 'docs/sub/new'
        target.write_bytes(b'protected')
        with self.assertRaises(ValueError):
            transfer.transfer(dict(self.data, replace=True), self.report)
        self.assertEqual(target.read_bytes(), b'protected')

    def test_no_confirmation_or_invalid_path(self):
        for data in (dict(self.data, confirm=False), dict(self.data, path='../')):
            with self.assertRaises(ValueError):
                transfer.transfer(data, self.report)

    def test_no_permission(self):
        with patch('transfer.os.access', return_value=False):
            with self.assertRaises(PermissionError) as caught:
                transfer.preview(self.data)
        self.assertIn("Dateien und Ordner", server.error_text(caught.exception))

    def test_http_copy_and_hash(self):
        import json
        import socket

        def post(path, data):
            body = json.dumps(data)
            client, peer = socket.socketpair()
            with client, peer:
                client.sendall((f'POST /{path} HTTP/1.0\r\nHost: {server.HOST}\r\n'
                                f'Origin: http://{server.HOST}\r\nContent-Type: application/json\r\n'
                                f'Content-Length: {len(body)}\r\n\r\n{body}').encode())
                server.Handler(peer, ('127.0.0.1', 1234), None)
                peer.shutdown(socket.SHUT_WR)
                with client.makefile('rb') as stream:
                    return json.loads(stream.read().splitlines()[-1])

        result = post('compare', self.options)
        params = dict(path='docs/', snapshot=result['snapshot'])
        self.assertEqual(len(post('preview', params)['files']), 2)
        copied = post('copy', dict(params, replace=True, confirm=True))
        self.assertEqual(copied['verified']['docs/sub/change'], hashlib.sha256(b'abc').hexdigest())
        rows = post('compare', self.options)['rows']
        self.assertEqual(sum(r[1] == 'same' for r in rows), 3)

    def test_multiple_files_only_selected(self):
        (self.src / 'docs/sub/other').write_bytes(b'leave me')
        self.scan()
        names = ['docs/sub/new', 'docs/sub/change']
        params = dict(snapshot=self.data['snapshot'], paths=names, confirm=True, replace=True)
        self.assertEqual([f[0] for f in transfer.preview(params)['files']], names)
        verified = transfer.transfer(params, self.report)
        self.assertEqual(set(verified), set(names))
        for name in names:
            self.assertEqual((self.dst / name).read_bytes(), (self.src / name).read_bytes())
            self.assertEqual(verified[name], hashlib.sha256((self.src / name).read_bytes()).hexdigest())
        self.assertFalse((self.dst / 'docs/sub/other').exists())

    def test_multiple_files_no_implicit_overwrite(self):
        params = dict(snapshot=self.data['snapshot'], paths=['docs/sub/new','docs/sub/change'], confirm=True)
        self.assertEqual(list(transfer.transfer(params, self.report)), ['docs/sub/new'])
        self.assertEqual((self.dst / 'docs/sub/change').read_bytes(), b'xyz')

    def test_invalid_multiselect_fails_before_copy(self):
        for invalid in ['docs/', '../outside', 'docs/extra', 'docs/shared']:
            params = dict(snapshot=self.data['snapshot'], paths=['docs/sub/new', invalid], confirm=True)
            with self.assertRaises(ValueError):
                transfer.transfer(params, self.report)
            self.assertFalse((self.dst / 'docs/sub/new').exists())
