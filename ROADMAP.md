# Roadmap — Environment Editor Feature

## Overview

Add in-app environment variable management with secret masking, table/raw editing, and import/export.

## Phase 1 — Data model migration

Update the data model to support structured variables with secret flags. Must be backward-compatible.

1. Update Rust `EnvVariable` struct in `environment.rs` with `value: String` and `secret: bool`
2. Add auto-migration in `load()` — detect old `string` format, convert to `{ value, secret: false }`
3. Update TypeScript types in `store/types.ts`
4. Update `substituteVariables()` in `httpParser.ts` to unwrap `.value` from new format
5. Update `App.tsx` variable resolution to use new format
6. Verify existing environments.json files load correctly after migration

## Phase 2 — Environment editor modal (table view)

Build the core editing UI.

1. Create `EnvironmentEditor` modal component — full overlay with left/right split
2. Create `EnvList` sidebar — list environments, highlight selected, accent dot on active
3. Add environment CRUD — add new, rename (inline edit), delete (with confirmation)
4. Create `VariableTable` — rows with inline-editable key/value, Tab navigation, Enter to add row
5. Add variable CRUD — add row, delete row (Backspace on empty), edit in place
6. Wire to Zustand store — save on every change via `save_environments` IPC
7. Add Cmd+Shift+E global shortcut to open/close modal
8. Add "Edit environments..." option to `EnvironmentPicker` dropdown

## Phase 3 — Secret masking

Add secret detection and masking to the table view.

1. Implement `isSecret()` — convention-based pattern matching + explicit flag check
2. Add masked display in `VariableTable` — show `••••••••` for secret values
3. Add eye icon toggle to reveal (session-only state, resets on modal close)
4. Add secret toggle per variable — lock icon or checkbox to explicitly mark/unmark
5. Secret flag persists to `environments.json` via the `secret` field

## Phase 4 — Raw JSON editor

Add the raw editing mode as an alternative to the table.

1. Create `VariableRawEditor` — textarea/CodeMirror with JSON syntax highlighting
2. Add Table/Raw toggle button (top-right of editor area)
3. Parse and validate JSON on switch back to table — show inline error if invalid
4. Raw view always shows actual values (no masking)

## Phase 5 — Import/Export

Add file-based import and export.

1. Add `export_environments` Rust command — Tauri save dialog, write JSON
2. Add `import_environments` Rust command — Tauri open dialog, read and parse JSON
3. Create `ExportMenu` dropdown — "Current (JSON)", "All (JSON)", "Current (.env)"
4. Implement `.env` export — `KEY=value` format with header comment
5. Create `ImportDialog` — show conflicts, offer Replace/Skip/Rename per conflict
6. Wire import to merge logic — apply user decisions, save merged result
7. Add error handling — invalid file format, parse errors, write failures

## Phase 6 — Polish

1. Empty state for new environment — "No variables yet. Add one or import from file."
2. Keyboard hint in status bar — `⌘⇧E environments`
3. Focus management — auto-focus first field on open, return focus to editor on close
4. Transition animations — modal fade-in/out

## Non-goals

- Shared/team environment syncing
- Encrypted storage for secrets (local desktop app, filesystem security is sufficient)
- Environment inheritance/layering (e.g., base + override)
- .env file import (only JSON import for now; .env export is supported)
