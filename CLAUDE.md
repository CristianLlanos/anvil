# Anvil - HTTP Client

## What is this?

Anvil is a modern HTTP client for developers — like the JetBrains HTTP Client, but as a standalone desktop app. Write `.http` files with multiple requests, environment variables, and run them with a single keystroke.

Part of the forge family (sibling of Kiln).

## Tech Stack

- **Tauri v2** (Rust backend + webview frontend)
- **Vite + React + TypeScript** (frontend)
- **Tailwind CSS v4** (styling)
- **Zustand** (state management)
- **CodeMirror 6** (editor with custom .http syntax highlighting)
- **reqwest** (Rust HTTP client)
- **pnpm** (package manager)

## Core Architecture

**Frontend (React):** Split-pane layout — `.http` editor on the left, response panel on the right. CodeMirror with custom decorations for HTTP syntax highlighting. Zustand for state.

**Backend (Rust/Tauri):** `reqwest`-based HTTP execution. Environment/variable management. Theme loading. Collection persistence as `.http` files.

## .http File Syntax

```http
### Request name
GET https://api.example.com/users
Authorization: Bearer {{token}}
Accept: application/json

### Create user
POST https://api.example.com/users
Content-Type: application/json

{
  "name": "{{username}}"
}
```

- `###` separates requests (optional name after)
- `{{variable}}` for environment variable substitution
- Headers follow the request line
- Blank line separates headers from body
- `//` or `#` for comments
- `# @name = foo` to name a request

## Key Commands

- `Cmd+Enter` — Run the request at cursor
- `Cmd+E` — Open request switcher (fuzzy search)
- `Cmd+Shift+E` — Open environment editor
- Draggable split pane divider

## Project Structure

```
anvil/
├── src/                    # React frontend
│   ├── App.tsx             # Main layout (split pane)
│   ├── components/
│   │   ├── Editor.tsx      # CodeMirror .http editor
│   │   ├── ResponsePanel.tsx # Response viewer (body/headers tabs)
│   │   ├── JsonView.tsx     # Collapsible JSON tree with path filtering
│   │   ├── RequestSwitcher.tsx # Cmd+E fuzzy request switcher
│   │   ├── EnvironmentPicker.tsx # Header dropdown for env switching
│   │   ├── EnvironmentEditor.tsx # Cmd+Shift+E env variable editor modal
│   │   └── ErrorBoundary.tsx
│   ├── store/
│   │   ├── index.ts        # Zustand store
│   │   └── types.ts
│   └── utils/
│       ├── httpParser.ts   # .http file parser
│       └── formatBytes.ts
├── src-tauri/              # Rust backend
│   ├── src/
│   │   ├── main.rs
│   │   ├── lib.rs          # Tauri builder
│   │   ├── commands.rs     # IPC command handlers
│   │   ├── http_client.rs  # reqwest wrapper
│   │   ├── environment.rs  # Environment/variable management
│   │   └── theme.rs        # Theme loading
│   └── themes/
│       └── anvil-dark.toml
└── CLAUDE.md
```

## Conventions

- All commands use `pnpm`
- Rust code lives in `src-tauri/`
- Frontend code lives in `src/`
- Config stored at `~/.config/anvil/`
- Collections stored as `.http` files in `~/.config/anvil/collections/`
- Environments stored as JSON at `~/.config/anvil/environments.json`
- License: MIT

## Design Priorities

1. Readability — responses are content worth designing for
2. Keyboard-first — run requests without touching the mouse
3. File-based — `.http` files are versionable, shareable plain text
4. Minimal chrome — editor + response, nothing else

## UI Conventions

- **Sans-serif** (`--font-sans`) for UI chrome: headers, tabs, buttons, labels
- **Monospace** (`--font-mono`) for code/data: editor, response body, raw views
- Chrome text sizes: 10-11px. Content text: 13px.
- Modal overlays for distinct tasks (environment editor, request switcher)
- Table/Raw hybrid pattern for structured data editing

## Key Documents

- `ROADMAP.md` — feature implementation plan and phases
- `docs/DECISIONS.md` — architectural decisions with rationale
- `docs/ARCHITECTURE.md` — environment editor system design

## Environment Variable Format

Variables use structured format with optional secret flag:

```json
{
  "base_url": { "value": "https://api.example.com" },
  "token": { "value": "sk-xxx", "secret": true }
}
```

Auto-migrates from legacy `"key": "value"` format on load. Secret masking uses convention (key contains `token`, `secret`, `key`, `password`, `auth`, `api_key`) + explicit `secret` flag.
