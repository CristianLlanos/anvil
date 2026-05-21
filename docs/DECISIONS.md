# Decisions

Architectural and design decisions for Anvil. Each entry records what was decided, why, and what was rejected.

---

## 001 — Environment variable data model

**Decision:** Use structured variables with explicit secret flag.

```typescript
interface EnvVariable {
  value: string
  secret?: boolean
}
// Environment.variables: Record<string, EnvVariable>
```

**Why:** Co-locates metadata with the value. Extensible for future fields (descriptions, types). Clean migration path from old `Record<string, string>` format.

**Rejected:**
- Separate `secrets: string[]` array — splits related data across two fields, easy to desync.
- Plain `Record<string, string>` — no way to flag secrets without convention-only detection.

---

## 002 — Secret masking strategy

**Decision:** Dual approach — convention-based auto-detection AND explicit user flag.

- Auto-mask if key matches (case-insensitive): `token`, `secret`, `key`, `password`, `auth`, `api_key`
- User can override: mark a conventionally-secret var as visible, or mark any var as secret
- Masked display: `••••••••` with eye icon to reveal temporarily (session-only, resets on modal close)
- Raw JSON view shows actual values (power-user mode)
- Export always includes actual values

**Why:** Convention catches most cases automatically. Explicit flag handles edge cases. Session-only reveal prevents accidental exposure.

**Rejected:**
- No masking — too risky for a tool that handles API keys daily.
- Convention-only — no way to mask vars with non-standard names, no way to unmask false positives.
- Explicit-only — too much friction, users forget to flag.

---

## 003 — Environment editor trigger and layout

**Decision:** Modal overlay triggered by Cmd+Shift+E or "Edit environments..." in the picker dropdown.

Layout: left sidebar (environment list with CRUD) + right panel (table/raw hybrid editor).

**Why:** Environment management is a distinct task from request editing. Modal keeps it separate without adding permanent UI chrome. Cmd+Shift+E follows the Cmd+E (switcher) pattern with Shift signaling "manage/edit".

**Rejected:**
- Inline in the request switcher — mixes two different concerns.
- Dedicated panel in the split layout — adds permanent chrome, violates "minimal" principle.

---

## 004 — Table/Raw hybrid editor

**Decision:** Table view by default with Raw JSON toggle. Same pattern as response body panel.

- Table: inline editable rows, Tab between key/value, Enter to add new row
- Raw: JSON text editor with syntax highlighting
- Toggle button top-right of the editor area

**Why:** Table is scannable and beginner-friendly. Raw is fast for bulk operations. Consistent with the existing response panel pattern.

**Rejected:**
- Table only — too slow for pasting many variables at once.
- Raw only — error-prone, no validation, bad UX for casual edits.

---

## 005 — Import/Export format

**Decision:** Use the native `environments.json` format for all imports and exports.

- **Export current environment:** single-environment JSON file
- **Export all environments:** full `environments.json` format
- **Export current as .env:** dotenv format (`KEY=value`) for single environment — useful outside Anvil (Docker, CI, etc.)
- **Import:** accepts `environments.json` format. If environment names conflict, show confirmation dialog: Replace / Skip / Rename.

**Why:** JSON round-trips perfectly, no data loss. `.env` export for single environments adds interop with the broader ecosystem without complicating the core format.

**Rejected:**
- Different export format (YAML, TOML) — unnecessary complexity, no ecosystem benefit over JSON.
- `.env` as primary format — can't represent multiple environments, loses metadata (secret flags).

---

## 006 — Font hierarchy (UI-wide)

**Decision:** Sans-serif (`-apple-system`, `Inter`, etc.) for UI chrome. Monospace for code/data content.

- Header, tabs, buttons, status bars, dropdowns: sans-serif at 10-11px
- Editor content, response body, raw views: monospace at 13px
- Status badges (HTTP codes): monospace with tabular-nums

**Why:** Creates clear visual separation between navigation/labels and data. Monospace for everything made the UI feel flat and undifferentiated.

---

## 007 — Request switcher instead of tab bar

**Decision:** Replace request tab bar with Cmd+E fuzzy switcher overlay. Show active request in a subtle clickable bar. Keyboard hints in the status bar.

**Why:** Tab bars don't scale — with 5+ requests they overflow and become hard to navigate. The switcher pattern (proven in Forge) handles any number of items with fuzzy search and keyboard navigation.

---

## 008 — Environment picker as custom dropdown

**Decision:** Replace native `<select>` with a custom dropdown component matching the app's dark theme.

**Why:** Native `<select>` has system chrome that clashes with the dark UI. Custom dropdown allows consistent styling, green status dot, and room for "Edit environments..." action.

---

## 009 — JSON response viewer

**Decision:** Interactive collapsible JSON tree with path filtering, replacing static highlighted text for JSON responses.

- Click brackets to collapse/expand
- `{ ... }` for collapsed nodes
- JSON path filter input (e.g., `.headers.Accept`)
- Collapse all / Expand all buttons
- Raw toggle for plain text view
- Large responses (>500KB) skip to raw automatically

**Why:** JSON is the most common API response format. Collapsing and filtering are essential for navigating large responses. The bracket-click pattern matches Chrome DevTools conventions.
