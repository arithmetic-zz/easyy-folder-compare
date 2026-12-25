# Repository Guidelines

## Collaboration

Use subagents whenever feasible in this project. Split independent work by scope, assign separate files for concurrent edits, and verify the combined result before reporting back.

## Project Structure

Easyy Folder Compare is a local macOS web app. Source files live at the project root.

- `server.py` serves the UI, scans folders, and streams comparison results. Register new browser assets in its GET handler.
- `transfer.py` validates selections, copies files, and verifies destination contents with SHA-256.
- `index.html`, `style.css`, and `app.js` define the interface and interactions. `search.js` runs wildcard and regex searches in a Web Worker.
- `language.js`, `messages.py`, and `help.js` provide bilingual UI labels, server messages, and help. Update German and English together.
- `docs/ui/` contains screenshots and review notes.

## Local Development

Use a maintained Python 3.11+ release, preferably the latest stable Python 3.15 patch. No build step or package installation is required. Set `SRC` and `DST` in the ignored `.env.local` file. Keep personal paths out of commits and screenshots.

- `./Start.command` selects a local interpreter and opens `http://127.0.0.1:8765/`. Check the interpreter with `./Start.command --version`.
- Reload the browser after frontend edits. Restart the server after Python changes. Stop it with `Ctrl+C`.

## Coding Style

Use four spaces and `snake_case` for Python functions and variables. Use two spaces for JavaScript, HTML, and CSS, with `camelCase` JavaScript identifiers. Follow the existing Prettier formatting for browser files. Reuse CSS theme variables for light and dark modes.

## Testing

Run both suites from the project root.

- `python3.15 -B -S -m unittest` discovers `test_*.py` modules and `test_*` methods covering comparisons, HTTP handlers, and transfers.
- `node --test search.test.cjs` runs the search worker tests using a current Node.js LTS release and its built-in test runner.

Use temporary directories for filesystem tests. Keep comparisons read-only. Test explicit overwrite consent and post-copy verification when changing transfers. For UI changes, check both languages and themes at desktop and mobile widths.

## Commits and Pull Requests

No Git history was available to establish a commit convention. Use short, imperative subjects such as `Fix wildcard matching for nested folders`. Describe the change, link relevant issues, and report test results. Include screenshots with sample data for visual changes.
