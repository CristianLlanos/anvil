# Architecture — Environment Editor

## System overview

```
┌─────────────────────────────────────────────────────────────────┐
│  Frontend (React)                                               │
│                                                                 │
│  EnvironmentPicker ──► "Edit environments..." ──┐               │
│  Cmd+Shift+E ───────────────────────────────────┤               │
│                                                 ▼               │
│  ┌─ EnvironmentEditor (modal) ────────────────────────────┐     │
│  │  ┌──────────┬─────────────────────────────────────────┐│     │
│  │  │ EnvList  │  VariableTable / VariableRawEditor      ││     │
│  │  │          │  SecretMask                             ││     │
│  │  └──────────┴─────────────────────────────────────────┘│     │
│  │  ImportDialog (conflict resolution)                    │     │
│  │  ExportMenu (current JSON / all JSON / current .env)   │     │
│  └────────────────────────────────────────────────────────┘     │
│                           │                                     │
│                    Zustand store                                 │
│                    (environments)                                │
│                           │                                     │
│                     invoke IPC                                   │
└───────────────────────────┼─────────────────────────────────────┘
                            │
┌───────────────────────────┼─────────────────────────────────────┐
│  Backend (Rust/Tauri)     │                                     │
│                           ▼                                     │
│  commands.rs ─── save_environments()                            │
│              ─── load_environments()                             │
│              ─── export_environments()  ──► File save dialog     │
│              ─── import_environments()  ──► File open dialog     │
│                           │                                     │
│  environment.rs ── load() with auto-migration                   │
│                ── save()                                         │
│                ── migrate_legacy_format()                        │
└─────────────────────────────────────────────────────────────────┘
```

## Data model

### Current (legacy)

```rust
// environment.rs
pub struct Environment {
    pub name: String,
    pub variables: HashMap<String, String>,
}
```

### New

```rust
// environment.rs
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnvVariable {
    pub value: String,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub secret: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Environment {
    pub name: String,
    pub variables: HashMap<String, EnvVariable>,
}
```

```typescript
// store/types.ts
export interface EnvVariable {
  value: string
  secret?: boolean
}

export interface Environment {
  name: string
  variables: Record<string, EnvVariable>
}
```

### Auto-migration

On `load()`, if a variable value is a plain JSON string instead of an object, convert it:

```rust
fn migrate_variable(val: &serde_json::Value) -> EnvVariable {
    match val {
        serde_json::Value::String(s) => EnvVariable {
            value: s.clone(),
            secret: false,
        },
        serde_json::Value::Object(_) => serde_json::from_value(val.clone()).unwrap_or(/*...*/),
        _ => /* default */
    }
}
```

This handles old `"token": "abc"` format and new `"token": { "value": "abc", "secret": true }` format transparently.

### Variable substitution update

`httpParser.ts` / `substituteVariables()` currently expects `Record<string, string>`. Update to unwrap:

```typescript
function resolveVariables(vars: Record<string, EnvVariable>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(vars).map(([k, v]) => [k, v.value])
  )
}
```

## Component responsibilities

| Component | Responsibility |
|-----------|---------------|
| `EnvironmentEditor` | Modal container, layout, keyboard shortcut handler |
| `EnvList` | Left sidebar — list environments, add/rename/delete, select |
| `VariableTable` | Table view — inline edit key/value rows, secret toggle, add/delete |
| `VariableRawEditor` | Raw JSON textarea with syntax highlighting |
| `SecretMask` | Display logic — mask by convention + explicit flag, reveal toggle |
| `ImportDialog` | Conflict resolution UI when importing environments with name collisions |
| `ExportMenu` | Dropdown: export current (JSON), export all (JSON), export current (.env) |
| `EnvironmentPicker` | Header dropdown — add "Edit environments..." option at bottom |

## Secret detection

```typescript
const SECRET_PATTERNS = /token|secret|key|password|auth|api_key/i

function isSecret(key: string, variable: EnvVariable): boolean {
  if (variable.secret !== undefined) return variable.secret
  return SECRET_PATTERNS.test(key)
}
```

Explicit `secret: true/false` overrides convention. If `secret` is `undefined`, fall back to pattern matching.

## Import flow

```
User clicks Import
       │
       ▼
  File picker dialog
  (accept .json)
       │
       ▼
  Parse file ──► invalid? ──► Show error toast
       │
       ▼
  Check for name conflicts
       │
  ┌────┴────┐
  │ No      │ Yes
  │ conflicts│ conflicts
  │         │
  ▼         ▼
  Merge &   Show ImportDialog
  save      per conflict:
            [Replace] [Skip] [Rename]
            │
            ▼
            Apply decisions,
            merge & save
```

## Export formats

**JSON (single environment):**
```json
{
  "environments": [
    {
      "name": "production",
      "variables": {
        "base_url": { "value": "https://api.prod.com" },
        "token": { "value": "sk-live-xxx", "secret": true }
      }
    }
  ],
  "active": "production"
}
```

**JSON (all environments):** same format, multiple entries in the array.

**.env (single environment):**
```
# Exported from Anvil — production
BASE_URL=https://api.prod.com
TOKEN=sk-live-xxx
```

## Keyboard shortcuts

| Shortcut | Action |
|----------|--------|
| Cmd+Shift+E | Open/close environment editor |
| Escape | Close modal |
| Tab | Move between key/value fields in table |
| Enter | Confirm edit / add new row |
| Backspace on empty row | Delete row |

## File locations

- Config: `~/.config/anvil/environments.json`
- Exports: user-chosen via system save dialog (suggest `anvil-environments.json` or `envname.env`)
- Imports: user-chosen via system open dialog
