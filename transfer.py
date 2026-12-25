"""Copy only files recorded by a completed comparison."""
import ctypes
import hashlib
from messages import tr
import os
import secrets
import stat
import sys
import threading
from contextlib import contextmanager
from pathlib import Path

_lock = threading.Lock()
_snapshots = {}
copy_lock = threading.Lock()


def signature(meta):
    return meta.st_dev, meta.st_ino, meta.st_size, meta.st_mtime_ns


def remember(src, dst, items):
    key = secrets.token_urlsafe(24)
    with _lock:
        if len(_snapshots) >= 4:
            _snapshots.pop(next(iter(_snapshots)))
        _snapshots[key] = (src, dst, items)
    return key


def selection(data):
    with _lock:
        snapshot = _snapshots.get(data.get("snapshot"))
    if not snapshot:
        raise ValueError(tr("Vergleich abgelaufen. Bitte erneut vergleichen.", "Comparison expired. Please compare again."))
    src, dst, items = snapshot
    if src == dst or src in dst.parents or dst in src.parents:
        raise ValueError(tr("Quelle und Ziel dürfen nicht ineinander liegen.", "Source and destination must be separate folders and cannot contain each other."))
    with _lock:
        if "paths" in data:
            paths = data["paths"]
            if ("path" in data or not isinstance(paths, list) or not paths
                    or any(not isinstance(name, str) or name not in items for name in paths)):
                raise ValueError(tr("Ungültige Dateiauswahl. Bitte erneut vergleichen.", "Invalid file selection. Please compare again."))
            selected = [(name, *items[name]) for name in dict.fromkeys(paths)]
        else:
            path = data["path"]
            selected = [(name, *info) for name, info in items.items()
                        if name == path or (path.endswith("/") and name.startswith(path))]
    if not selected:
        raise ValueError(tr("Keine passenden Dateien im Vergleich.", "No matching files in this comparison."))
    return src, dst, selected


def require_access(path, mode):
    if not os.access(path, mode):
        action = "Schreibzugriff" if mode & os.W_OK else "Lesezugriff"
        english = "write" if mode & os.W_OK else "read"
        raise PermissionError(tr(f"Kein {action} auf {path}", f"No {english} access to {path}"))


def validate(path, expected):
    try:
        meta = path.lstat()
    except FileNotFoundError:
        if expected is None:
            return
    else:
        if stat.S_ISREG(meta.st_mode) and signature(meta) == expected:
            return
    raise ValueError(tr(f"Pfad seit dem Vergleich geändert: {path}. Bitte neu vergleichen.", f"Path changed since the comparison: {path}. Please compare again."))


def preflight(src, dst, files, *, check_replace=True):
    checked = set()
    for name, source, target in files:
        for root in (src, dst):
            parent = root
            for part in Path(name).parts[:-1]:
                child = parent / part
                if child not in checked:
                    try:
                        meta = child.lstat()
                    except FileNotFoundError:
                        if root == src:
                            raise
                        break
                    if not stat.S_ISDIR(meta.st_mode):
                        raise ValueError(tr(f"Kein regulärer Ordner: {child}", f"Not a regular directory: {child}"))
                    checked.add(child)
                parent = child
            if root == dst and (target is None or check_replace):
                require_access(parent, os.W_OK | os.X_OK)
        validate(src / name, source)
        require_access(src / name, os.R_OK)
        validate(dst / name, target)
        if target is not None and check_replace:
            require_access(dst / name, os.W_OK)


@contextmanager
def parent_fd(root, path, create=False):
    flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
    fd = os.open(root, flags)
    try:
        for part in path.parts[:-1]:
            if create:
                try:
                    os.mkdir(part, dir_fd=fd)
                except FileExistsError:
                    pass
            child = os.open(part, flags, dir_fd=fd)
            os.close(fd)
            fd = child
        yield fd
    finally:
        os.close(fd)


def publish_new(fd, temp, name):
    # macOS atomic no-overwrite rename, including on volumes without hard links.
    if sys.platform == "darwin":
        libc = ctypes.CDLL(None, use_errno=True)
        if libc.renameatx_np(fd, os.fsencode(temp), fd, os.fsencode(name), 0x4):
            err = ctypes.get_errno()
            raise OSError(err, os.strerror(err), name)
    else:
        os.link(temp, name, src_dir_fd=fd, dst_dir_fd=fd)
        os.unlink(temp, dir_fd=fd)


def copy_one(src, dst, item, tick):
    name, source, target = item
    path = Path(name)
    with parent_fd(src, path) as left, parent_fd(dst, path, True) as right:
        raw = os.open(path.name, os.O_RDONLY | os.O_NOFOLLOW, dir_fd=left)
        with os.fdopen(raw, "rb") as reader:
            meta = os.fstat(raw)
            if signature(meta) != source or not stat.S_ISREG(meta.st_mode):
                raise ValueError(tr(f"Quelle geändert: {name}", f"Source changed: {name}"))
            sha = hashlib.sha256()
            temp = ".foldercompare-" + secrets.token_hex(12)
            out = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600, dir_fd=right)
            try:
                with os.fdopen(out, "wb") as writer:
                    for chunk in iter(lambda: reader.read(1024 * 1024), b""):
                        sha.update(chunk)
                        writer.write(chunk)
                        tick(len(chunk))
                    writer.flush()
                    if writer.tell() != meta.st_size or signature(os.fstat(raw)) != source:
                        raise ValueError(tr(f"Quelle während des Kopierens geändert: {name}", f"Source changed during copy: {name}"))
                    os.fchmod(out, meta.st_mode & 0o777)
                    os.utime(out, ns=(meta.st_atime_ns, meta.st_mtime_ns))
                    os.fsync(out)
                validate(src / name, source)
                if target is None:
                    publish_new(right, temp, path.name)
                else:
                    current = os.stat(path.name, dir_fd=right, follow_symlinks=False)
                    if signature(current) != target or not stat.S_ISREG(current.st_mode):
                        raise ValueError(tr(f"Ziel geändert: {name}", f"Destination changed: {name}"))
                    os.rename(temp, path.name, src_dir_fd=right, dst_dir_fd=right)
                # Verify the published file by reopening its final path.
                verified = hashlib.sha256()
                tick(0, True)
                check = os.open(path.name, os.O_RDONLY | os.O_NOFOLLOW, dir_fd=right)
                with os.fdopen(check, "rb") as result:
                    before = os.fstat(check)
                    if not stat.S_ISREG(before.st_mode) or before.st_size != meta.st_size:
                        raise ValueError(tr(f"Zielgröße stimmt nicht überein: {name}", f"Destination size mismatch: {name}"))
                    for chunk in iter(lambda: result.read(1024 * 1024), b""):
                        verified.update(chunk)
                        tick(len(chunk), True)
                    if result.tell() != meta.st_size or verified.digest() != sha.digest():
                        raise ValueError(tr(f"SHA-256-Prüfung fehlgeschlagen: {name}", f"SHA-256 verification failed: {name}"))
                    validate(dst / name, signature(before))
                    validate(src / name, source)
                return sha.hexdigest()
            finally:
                try:
                    os.unlink(temp, dir_fd=right)
                except FileNotFoundError:
                    pass


def preview(data):
    src, dst, files = selection(data)
    preflight(src, dst, files, check_replace=False)
    return dict(src=str(src), dst=str(dst),
                files=[[name, source[2], target is not None] for name, source, target in files])


def transfer(data, report):
    if data.get("confirm") is not True:
        raise ValueError(tr("Bestätigung fehlt.", "Confirmation required."))
    src, dst, files = selection(data)
    if data.get("replace") is not True:
        files = [item for item in files if item[2] is None]
    if not files:
        raise ValueError(tr("Keine Dateien ausgewählt.", "No files selected."))
    if not copy_lock.acquire(blocking=False):
        raise ValueError(tr("Ein Kopiervorgang läuft bereits.", "A copy is already in progress."))
    try:
        preflight(src, dst, files)
        done = 0
        verified = {}
        total = sum(2 * item[1][2] + 1 for item in files)
        for index, item in enumerate(files):
            disconnect = None

            def tick(amount, checking=False):
                nonlocal done, disconnect
                done += amount
                if disconnect is not None:
                    return
                action = tr("SHA-256 prüfen · ", "Verifying SHA-256 · ") if checking else tr("Kopieren · ", "Copying · ")
                try:
                    report(action + item[0], done, total)
                except ConnectionError as err:
                    if not checking:
                        raise
                    # The destination is already published. Finish verifying it.
                    disconnect = err

            try:
                verified[item[0]] = copy_one(src, dst, item, tick)
                with _lock:
                    snapshot = _snapshots.get(data["snapshot"])
                    if snapshot:
                        snapshot[2].pop(item[0], None)
            except (OSError, ValueError) as err:
                raise ValueError(tr(f"{index} von {len(files)} kopiert. Fehler bei {item[0]}: {err}", f"Copied {index} of {len(files)}. Error copying {item[0]}: {err}")) from err
            if disconnect is not None:
                raise disconnect
            tick(1)
        return verified
    finally:
        copy_lock.release()
