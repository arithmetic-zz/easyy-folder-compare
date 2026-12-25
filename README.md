# Easyy Folder Compare

[![CI](https://github.com/arithmetic-zz/easyy-folder-compare/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/arithmetic-zz/easyy-folder-compare/actions/workflows/ci.yml)
[![CodeQL](https://github.com/arithmetic-zz/easyy-folder-compare/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/arithmetic-zz/easyy-folder-compare/actions/workflows/codeql.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-18794e)](LICENSE)
![macOS](https://img.shields.io/badge/platform-macOS-24292f)
![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-3261ed)

Compare two folders on macOS, inspect differences in a collapsible tree, and copy selected files from source to destination. The interface runs locally in your browser and supports English and German.

![Comparison tree showing file status and sizes in two sample folders](docs/screenshots/comparison.jpg)

## Quick start

Requires macOS and Python 3.11 or later. No third-party packages or build step are needed.

```sh
git clone https://github.com/arithmetic-zz/easyy-folder-compare.git
cd easyy-folder-compare
cp -n .env.example .env.local
./Start.command
```

Choose folders in the setup assistant or set `SRC` and `DST` in the ignored `.env.local` file. Keep the terminal open while using [the local app](http://127.0.0.1:8765/). Press **Ctrl+C** to stop it.

On Apple Silicon, you can also [build a standalone macOS app and DMG](packaging/README.md). The app bundles Python and opens from Finder. Version 1.0.0 ships as source code.

## What you can do

- **Compare** by relative path and size, or enable SHA-256 to detect changes in equal-sized files. Reading cloud files may trigger downloads.
- **Explore** missing, changed, extra and matching files. Filter by extension, wildcard or regular expression and export results as CSV.
- **Analyze** either folder independently or both together. The dashboard shows file types, folder sizes, depth and the largest files. The combined view counts both copies.
- **Copy** selected files or folders and verify the destination with SHA-256. Scans are read-only. Overwriting existing files requires confirmation.

Scans skip symbolic links, empty folders and trash directories. You can customize metadata exclusions and exclude individual folders from the tree.

| Setup assistant | File dashboard in dark mode |
| --- | --- |
| [![Choose two sample folders](docs/screenshots/setup.jpg)](docs/screenshots/setup.jpg) | [![File types, size distribution and largest files](docs/screenshots/dashboard.jpg)](docs/screenshots/dashboard.jpg) |

All screenshots use fictional data.

[Release notes](CHANGELOG.md) · [Report a vulnerability privately](SECURITY.md)

## Contributing

[Open an issue](https://github.com/arithmetic-zz/easyy-folder-compare/issues) with a reproducible example using fictional paths. Keep personal data and local configuration out of reports and screenshots.

Submit changes through a pull request against `main`. Run the Python and JavaScript tests first. The latter require a current Node.js LTS release.

```sh
python3 -B -S -m unittest
node --test *.test.cjs
```
