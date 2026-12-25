import json
import transfer
from transfer import signature
import os
import hashlib
from messages import language, tr
import errno
import re
import stat
import time
import webbrowser
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CONFIG_PATH = ROOT / ".env.local"
PORT = 8765
HOST = f"127.0.0.1:{PORT}"
EXCLUDES = [".DS_Store", "._*", "Icon\r", ".localized", "~$*"]

def defaults():
    paths = {}
    for line in CONFIG_PATH.read_text(encoding="utf-8").splitlines():
        key, _, value = line.partition("=")
        if key in ("SRC", "DST"):
            paths[key] = os.path.expandvars(value.strip().strip('"'))
    return paths


def directory(value):
    path = Path(value).expanduser()
    if not value or not path.is_absolute() or not path.is_dir():
        raise ValueError(tr(f"Ordner nicht gefunden oder nicht zugänglich: {value}", f"Folder not found or inaccessible: {value}"))
    return path.resolve(strict=True)


def inventory(root, rules, report, ignored=()):
    files = {}
    pending = [root]
    while pending:
        folder = pending.pop()
        report(str(folder), 0, 0)
        with os.scandir(folder) as entries:
            for entry in entries:
                if entry.name in (".Trash", ".Trashes"):
                    continue
                if entry.name in rules or ("._*" in rules and entry.name.startswith("._")):
                    continue
                if ".DS_Store" in rules and re.fullmatch(r"\.DS_Store [0-9]+", entry.name):
                    continue
                if ignored and os.path.relpath(entry.path, root) in ignored:
                    continue
                meta = entry.stat(follow_symlinks=False)
                if stat.S_ISDIR(meta.st_mode):
                    pending.append(Path(entry.path))
                elif stat.S_ISREG(meta.st_mode):
                    if "~$*" in rules and entry.name.startswith("~$"):
                        continue
                    files[os.path.relpath(entry.path, root)] = meta
                    if len(files) % 500 == 0:
                        report(entry.path, 0, 0)
    return files


def digest(path, meta, tick):
    sha = hashlib.sha256()
    with open(path, "rb", opener=lambda name, flags: os.open(name, flags | os.O_NOFOLLOW)) as f:
        def verify():
            if signature(os.fstat(f.fileno())) != signature(meta):
                raise ValueError(tr(f"Datei während des Vergleichs geändert: {path}", f"File changed during comparison: {path}"))
        verify()
        for block in iter(lambda: f.read(1024 * 1024), b""):
            sha.update(block)
            tick(len(block))
        verify()
        if f.tell() != meta.st_size:
            raise ValueError(tr(f"Datei nicht vollständig gelesen: {path}", f"File could not be read completely: {path}"))
    return sha.hexdigest()


def current_file(path):
    meta = path.lstat()
    if not stat.S_ISREG(meta.st_mode):
        raise ValueError(tr(f"Keine reguläre Datei mehr: {path}", f"No longer a regular file: {path}"))
    return meta


def compare_pair(source, target, a, b, tick):
    # A cloud provider may replace a placeholder when the file is opened.
    # Retry the whole pair, but credit its scan-time byte count only once.
    budget = 2 * a.st_size
    credited = 0

    def advance(amount):
        nonlocal credited
        amount = min(amount, budget - credited)
        credited += amount
        tick(amount)

    for attempt in range(3):
        try:
            if attempt:
                time.sleep(0.15 * attempt)
                a, b = current_file(source), current_file(target)
            ha = hb = None
            if a.st_size == b.st_size:
                ha = digest(source, a, advance)
                hb = digest(target, b, advance)
            for path, meta in ((source, a), (target, b)):
                if signature(current_file(path)) != signature(meta):
                    raise ValueError(tr(f"Datei während des Vergleichs geändert: {path}", f"File changed during comparison: {path}"))
            advance(budget - credited)
            return a, b, ha, hb
        except (BrokenPipeError, ConnectionResetError):
            raise
        except (OSError, ValueError) as err:
            transient = isinstance(err, ValueError) or err.errno in (
                errno.ENOENT, errno.ESTALE, errno.EBUSY, errno.EAGAIN, errno.EIO)
            if attempt == 2 or not transient:
                advance(budget - credited)
                raise


def scan_folder(root, data, report):
    rules = set(data["exclude"]).intersection(EXCLUDES)
    ignored = set(data.get("ignored", []))
    return inventory(root, rules, report, ignored)


def analyze(data, report):
    """Read metadata for one folder without comparing, hashing or enabling copies."""
    side = data.get("side")
    if side not in ("source", "destination"):
        raise ValueError(tr("Bitte Quelle oder Ziel auswählen.", "Choose source or destination."))
    key = "SRC" if side == "source" else "DST"
    root = directory(data.get(key, ""))
    files = scan_folder(root, data, report)
    for done, name in enumerate(sorted(files), 1):
        size = files[name].st_size
        report(name, done, len(files))
        left, right = (size, None) if side == "source" else (None, size)
        yield [name, "inventory", left, right, None, None]


def compare(data, report, snapshot=None):
    src, dst = directory(data["SRC"]), directory(data["DST"])
    left, right = (scan_folder(root, data, report) for root in (src, dst))
    if snapshot is not None:
        snapshot.update(src=src, dst=dst, items={})
    names = sorted(left.keys() | right.keys())
    total = len(names)
    if data["hash"]:
        total += sum(2 * left[k].st_size for k in left.keys() & right.keys()
                     if left[k].st_size == right[k].st_size)
    done = 0
    for name in names:
        def tick(amount):
            nonlocal done
            done += amount
            report(name, done, total)
        a, b = left.get(name), right.get(name)
        ha = hb = None
        if not a:
            kind = "extra"
        elif not b:
            kind = "missing"
        elif a.st_size != b.st_size:
            kind = "different"
        elif not data["hash"]:
            kind = "same"
        else:
            try:
                a, b, ha, hb = compare_pair(src / name, dst / name, a, b, tick)
                kind = "same" if ha and ha == hb else "different"
            except (BrokenPipeError, ConnectionResetError):
                raise
            except (OSError, ValueError) as err:
                tick(1)
                yield [name, "unchecked", a.st_size, b.st_size, None, None, error_text(err)]
                continue
        if snapshot is not None and kind in ("missing", "different"):
            snapshot["items"][name] = (signature(a), signature(b) if b else None)
        tick(1)
        yield [name, kind, a and a.st_size, b and b.st_size, ha, hb]


def error_text(err, *, read_only=False):
    if isinstance(err, PermissionError) or isinstance(err.__cause__, PermissionError):
        if read_only:
            return tr(
                f"{err} – Bitte unter Systemeinstellungen › Datenschutz & Sicherheit › Dateien und Ordner "
                "den Lesezugriff für die startende App (z. B. Terminal) prüfen.",
                f"{err} – Check the launching app’s read access under System Settings › Privacy & Security › "
                "Files and Folders.",
            )
        if language.get() == "en":
            return (f"{err} – Check the launching app’s access in System Settings › Privacy & Security › "
                    "Files and Folders, and verify write access to the destination.")
        return (f"{err} – Bitte unter Systemeinstellungen › Datenschutz & Sicherheit › "
                "Dateien und Ordner den Zugriff für die startende App (z. B. Terminal) "
                "sowie die Freigabe und Schreibrechte des Zielordners prüfen.")
    return str(err)


def choose():
    prompt = tr("Ordner für den Vergleich auswählen", "Choose a folder to compare")
    script = f'POSIX path of (choose folder with prompt "{prompt}")'
    run = subprocess.run(["/usr/bin/osascript", "-e", script], capture_output=True, text=True, timeout=120)
    if run.returncode and "-128" not in run.stderr:
        raise ValueError(run.stderr)
    return dict(path=run.stdout.rstrip("\n"))


class Handler(BaseHTTPRequestHandler):
    def send(self, body, mime="application/json", status=200):
        if not isinstance(body, bytes):
            body = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'; base-uri 'none'")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def stream(self, data):
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()

        def emit(**message):
            self.wfile.write((json.dumps(message) + "\n").encode())

        last = 0
        def report(name, done, total):
            nonlocal last
            now = time.monotonic()
            if now - last >= 0.12:
                emit(name=name, done=done, total=total)
                last = now

        try:
            if self.path == "/copy":
                verified = transfer.transfer(data, report)
                emit(complete=True, verified=verified)
                return
            snapshot = {} if self.path == "/compare" else None
            rows = compare(data, report, snapshot) if snapshot is not None else analyze(data, report)
            batch = []
            for row in rows:
                batch.append(row)
                if len(batch) == 500:
                    emit(rows=batch)
                    batch = []
            result = dict(rows=batch, complete=True)
            if snapshot is not None:
                result["snapshot"] = transfer.remember(**snapshot)
            emit(**result)
        except (BrokenPipeError, ConnectionResetError):
            return
        except (OSError, ValueError, KeyError, TypeError) as err:
            emit(error=error_text(err, read_only=self.path == "/analyze"))

    def do_GET(self):
        if self.headers.get("Host") != HOST:
            return self.send_error(403)
        assets = {
            "/": ("index.html", "text/html"),
            "/app.js": ("app.js", "text/javascript"),
            "/dashboard.js": ("dashboard.js", "text/javascript"),
            "/dashboard-data.js": ("dashboard-data.js", "text/javascript"),
            "/dashboard.css": ("dashboard.css", "text/css"),
            "/help.js": ("help.js", "text/javascript"),
            "/language.js": ("language.js", "text/javascript"),
            "/search.js": ("search.js", "text/javascript"),
            "/style.css": ("style.css", "text/css"),
        }
        if self.path in assets:
            name, mime = assets[self.path]
            return self.send((ROOT / name).read_bytes(), mime)
        self.send_error(404)

    def do_POST(self):
        if (self.headers.get("Host") != HOST or self.headers.get("Origin") != "http://" + HOST
                or self.headers.get("Content-Type") != "application/json"):
            return self.send_error(403)
        token = language.set("en" if self.headers.get("X-Language") == "en" else "de")
        try:
            length = int(self.headers["Content-Length"])
            if not 0 < length <= 32000000:
                return self.send_error(413)
            data = json.loads(self.rfile.read(length))
            if self.path in ("/compare", "/copy", "/analyze"):
                return self.stream(data)
            actions = {"/config": defaults, "/choose": choose, "/preview": lambda: transfer.preview(data)}
            if self.path not in actions:
                return self.send_error(404)
            self.send(actions[self.path]())
        except subprocess.TimeoutExpired:
            self.send(dict(error=tr("Zeitlimit erreicht. Bitte erneut versuchen.", "Timed out. Please try again.")), status=408)
        except (OSError, ValueError, KeyError, TypeError) as err:
            self.send(dict(error=error_text(err)), status=400)
        finally:
            language.reset(token)


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", PORT), Handler) as server:
        print("http://" + HOST, flush=True)
        webbrowser.open("http://" + HOST)
        server.serve_forever()
