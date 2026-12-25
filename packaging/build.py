"""Build the Apple Silicon application using a standalone CPython installation."""
import argparse
import platform
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DIST = ROOT / "dist"
NAME = "Easyy Folder Compare"
BINARY = "EasyyFolderCompare"
ASSETS = (
    "app.js", "dashboard.js", "dashboard-data.js", "dashboard.css", "help.js",
    "language.js", "search.js", "style.css", "index.html", "server.py",
    "transfer.py", "messages.py",
)


def run(*command):
    subprocess.run(command, check=True)


def sign(path, identity):
    options = ["--options", "runtime", "--timestamp"] if identity != "-" else ["--timestamp=none"]
    run("codesign", "--force", "--sign", identity, *options, path)


def build_app(app, args):
    version = f"{sys.version_info.major}.{sys.version_info.minor}"
    prefix = Path(sys.base_prefix)
    library = prefix / "lib" / f"libpython{version}.dylib"
    python = prefix / "lib" / f"python{version}"
    required = {"_ctypes", "_hashlib", "zlib", "_socket"}
    if (platform.system() != "Darwin" or platform.machine() != "arm64"
            or not library.exists() or not required.issubset(sys.builtin_module_names)):
        raise SystemExit("Use uv-managed standalone CPython 3.15 on Apple Silicon.")

    contents = app / "Contents"
    resources = contents / "Resources"
    code = resources / "app"
    binary = contents / "MacOS" / BINARY
    dylib = contents / "Frameworks" / library.name
    for folder in code, binary.parent, dylib.parent:
        folder.mkdir(parents=True)
    plist = dict(
        CFBundleIdentifier="app.easyy.foldercompare", CFBundleName=NAME,
        CFBundleDisplayName=NAME, CFBundleExecutable=BINARY, CFBundlePackageType="APPL",
        CFBundleShortVersionString=args.version, CFBundleVersion=args.version,
        CFBundleIconFile="AppIcon.icns", LSMinimumSystemVersion="11.0",
        NSHighResolutionCapable=True, CFBundleDevelopmentRegion="en",
        CFBundleLocalizations=["en", "de"],
    )
    for key in ("DocumentsFolder", "DownloadsFolder", "DesktopFolder",
                "NetworkVolumes", "RemovableVolumes"):
        plist[f"NS{key}UsageDescription"] = (
            "Read selected folders to compare files and write only the copies you request."
        )
    (contents / "Info.plist").write_bytes(plistlib.dumps(plist))
    for name in ASSETS:
        shutil.copyfile(ROOT / name, code / name)
    shutil.copyfile(HERE / "desktop.py", code / "desktop.py")
    shutil.copyfile(HERE / "AppIcon.icns", resources / "AppIcon.icns")
    shutil.copyfile(ROOT / "LICENSE", resources / "LICENSE.txt")
    shutil.copyfile(python / "LICENSE.txt", resources / "Python-LICENSE.txt")

    skip = {"site-packages", "test", "tests", "ensurepip", "tkinter", "idlelib", "turtledemo"}
    with zipfile.ZipFile(resources / "stdlib.zip", "w", zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(python.rglob("*.py")):
            name = path.relative_to(python)
            if not skip.intersection(name.parts) and not path.name.startswith("_sysconfigdata_"):
                source = path.read_bytes()
                if b"/Users/" in source:
                    raise SystemExit(f"Personal path detected in {name}")
                archive.writestr(str(name), source)
    shutil.copyfile(library, dylib)
    run("install_name_tool", "-id", f"@executable_path/../Frameworks/{library.name}", dylib)
    sign(dylib, args.identity)
    run("xcrun", "clang", "-arch", "arm64", "-mmacosx-version-min=11.0",
        "-I", prefix / "include" / f"python{version}", "-fobjc-arc", "-framework", "Cocoa",
        HERE / "launcher.m", dylib, "-o", binary)
    sign(app, args.identity)
    run("codesign", "--verify", "--deep", "--strict", app)
    for path in app.rglob("*"):
        if path.is_file() and b"/Users/" in path.read_bytes():
            raise SystemExit(f"Personal path detected in {path.name}")
    run(binary, "--smoke-test")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", default="1.0.0")
    parser.add_argument("--identity", default="-", help="Developer ID Application signing identity")
    parser.add_argument("--notary-profile", help="Keychain profile for Apple notarytool")
    args = parser.parse_args()
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", args.version):
        parser.error("Use a numeric major.minor.patch version")
    if args.notary_profile and args.identity == "-":
        parser.error("Notarization requires --identity")

    DIST.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=DIST) as temp:
        stage = Path(temp) / "stage"
        app = stage / f"{NAME}.app"
        build_app(app, args)
        (stage / "Applications").symlink_to("/Applications")
        dmg = Path(temp) / f"Easyy-Folder-Compare-{args.version}-arm64.dmg"
        run("hdiutil", "create", "-volname", NAME, "-format", "UDZO", "-fs", "HFS+",
            "-srcfolder", stage, dmg)
        run("hdiutil", "verify", dmg)
        mount = Path(temp) / "volume"
        run("hdiutil", "attach", "-readonly", "-nobrowse", "-mountpoint", mount, dmg)
        try:
            run("codesign", "--verify", "--deep", "--strict", mount / app.name)
            run(mount / app.name / "Contents" / "MacOS" / BINARY, "--smoke-test")
        finally:
            run("hdiutil", "detach", mount)
        if args.identity != "-":
            sign(dmg, args.identity)
        if args.notary_profile:
            run("xcrun", "notarytool", "submit", dmg, "--keychain-profile", args.notary_profile, "--wait")
            run("xcrun", "stapler", "staple", dmg)
            run("xcrun", "stapler", "validate", dmg)

        target = DIST / app.name
        if target.exists():
            target.rename(Path(temp) / "old.app")
        app.rename(target)
        dmg.replace(DIST / dmg.name)
        print(target, DIST / dmg.name, sep="\n")


if __name__ == "__main__":
    main()
