# Build the macOS app

Use an Apple Silicon Mac with Xcode command line tools and a standalone arm64 CPython 3.15 installation from uv. The build expects a relocatable shared Python library with built-in extension modules. Apple framework Python and Homebrew Python have different layouts.

```sh
python3.15 -B -S packaging/build.py --version 1.0.0
```

The build produces `dist/Easyy Folder Compare.app` and `dist/Easyy-Folder-Compare-1.0.0-arm64.dmg`. It signs the local app ad hoc, verifies its signature and runs the isolated Python smoke test. It then builds a compressed HFS+ disk image, mounts it read-only and repeats verification from the image. Disk image creation requires access to macOS disk services. Ad hoc builds are intended for local use. Gatekeeper can block downloaded copies.

The app embeds the local Python runtime and standard library. Rebuild with an updated interpreter to deliver Python security fixes. The bundle includes project and CPython license files. Review any additional notices required by your runtime distribution before publishing.

## Developer ID release

Use a Developer ID Application certificate with its private key in Keychain. Configure a notarytool Keychain profile separately. Supply both options for a signed and notarized disk image.

```sh
python3.15 -B -S packaging/build.py --version 1.0.0 \
  --identity "Developer ID Application: Example (TEAMID)" \
  --notary-profile "easyy-notary"
```

Signing enables hardened runtime and contacts Apple's timestamp service. The optional profile sends the DMG to Apple for notarization and staples the ticket to the DMG. The script does not publish releases.

## Launch and verify

Drag the app into Applications and open it. The default browser connects to `127.0.0.1:8766`. If occupied, a new loopback port is assigned and browser preferences may differ. Click the Dock icon to reopen the interface. Quit from the Dock or app menu to stop serving after active requests finish. Closing a tab leaves the server running.

The first launch creates an empty configuration at `~/Library/Application Support/Easyy Folder Compare/.env.local`. Optionally set `SRC` and `DST` there and reload the browser. The repository's personal configuration stays out of the bundle.

For a local test without a browser, server port or personal configuration, run the embedded smoke test.

```sh
"dist/Easyy Folder Compare.app/Contents/MacOS/EasyyFolderCompare" --smoke-test
```
