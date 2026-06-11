# Anvil

A modern, **keyboard-first HTTP client** for developers — like the JetBrains HTTP Client, but as a standalone desktop app. Write `.http` files with multiple requests and environment variables, and run them with a single keystroke.

## Features

- **`.http` files** — versionable, shareable plain text. Multiple requests per file, separated by `###`.
- **Environment variables** — `{{variable}}` substitution, with secret masking and a table/raw editor.
- **Keyboard-first** — run the request at the cursor with `Cmd+Enter`; jump between requests with a fuzzy switcher (`Cmd+E`).
- **Interactive JSON viewer** — collapsible response tree with JSON-path filtering.
- **Request history**, **import/export**, and custom `.http` **syntax highlighting** (CodeMirror 6).
- **Minimal chrome** — just the editor and the response. Designed for readability.

## Tech stack

- **Tauri v2** (Rust backend + webview frontend)
- **Vite + React + TypeScript**
- **Tailwind CSS v4**, **Zustand**, **CodeMirror 6**
- **reqwest** (Rust HTTP client), **pnpm**

## Getting started

Prerequisites: **Node + pnpm**, and the **Rust toolchain** (for Tauri — see the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)).

```bash
pnpm install
pnpm tauri dev      # run the desktop app in development
pnpm tauri build    # production build
```

Frontend-only dev (no native shell): `pnpm dev`.

Config lives at `~/.config/anvil/` — collections as `.http` files, environments as `environments.json`.

## `.http` syntax

```http
### Get users
GET https://api.example.com/users
Authorization: Bearer {{token}}
Accept: application/json

### Create user
POST https://api.example.com/users
Content-Type: application/json

{ "name": "{{username}}" }
```

- `###` separates requests (optional name after it)
- `{{variable}}` for environment-variable substitution
- Headers follow the request line; a blank line separates headers from the body
- `#` or `//` for comments

## Keyboard shortcuts

| Shortcut | Action |
|----------|--------|
| `Cmd+Enter` | Run the request at the cursor |
| `Cmd+E` | Fuzzy request switcher |
| `Cmd+Shift+E` | Environment editor |

## Documentation

- [`ROADMAP.md`](ROADMAP.md) — feature plan and phases
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — architectural decisions with rationale
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — system design

## License

MIT © Cris Llanos — see [LICENSE](LICENSE).
