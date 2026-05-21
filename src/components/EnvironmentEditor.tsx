import { useState, useEffect, useRef, useCallback } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { save as saveDialog, open as openDialog } from '@tauri-apps/plugin-dialog'
import { useStore } from '../store'
import type { EnvVariable, Environment, EnvironmentFile } from '../store/types'

const SECRET_PATTERNS = /token|secret|key|password|auth|api_key/i

function isSecret(key: string, variable: EnvVariable): boolean {
  if (variable.secret !== undefined) return variable.secret
  return SECRET_PATTERNS.test(key)
}

// --- EnvList sidebar ---

function EnvList({
  environments,
  selectedEnv,
  onSelect,
  onAdd,
  onRename,
  onDelete,
}: {
  environments: Environment[]
  selectedEnv: string | null
  onSelect: (name: string) => void
  onAdd: () => void
  onRename: (oldName: string, newName: string) => void
  onDelete: (name: string) => void
}) {
  const [editingName, setEditingName] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (editingName && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [editingName])

  const commitRename = () => {
    if (editingName && editValue.trim() && editValue.trim() !== editingName) {
      onRename(editingName, editValue.trim())
    }
    setEditingName(null)
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-3 py-2 border-b border-border">
        <span className="text-[10px] font-semibold text-text-secondary uppercase tracking-wider">Environments</span>
        <button
          onClick={onAdd}
          className="text-text-secondary hover:text-text-primary text-[16px] leading-none transition-colors"
          title="Add environment"
        >
          +
        </button>
      </div>
      <div className="flex-1 overflow-y-auto py-1">
        {environments.map((env) => (
          <div
            key={env.name}
            onClick={() => onSelect(env.name)}
            className={`group flex items-center gap-2 px-3 py-1.5 cursor-pointer text-[11px] font-medium transition-colors ${
              env.name === selectedEnv
                ? 'text-accent bg-accent/10'
                : 'text-text-primary hover:bg-surface'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              env.name === selectedEnv ? 'bg-accent' : 'bg-text-secondary opacity-30'
            }`} />
            {editingName === env.name ? (
              <input
                ref={inputRef}
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename()
                  if (e.key === 'Escape') setEditingName(null)
                }}
                className="flex-1 bg-transparent border-b border-accent text-[11px] text-text-primary outline-none font-medium"
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              <>
                <span
                  className="flex-1 truncate"
                  onDoubleClick={(e) => {
                    e.stopPropagation()
                    setEditingName(env.name)
                    setEditValue(env.name)
                  }}
                >
                  {env.name}
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    if (environments.length > 1) onDelete(env.name)
                  }}
                  className={`opacity-0 group-hover:opacity-100 text-text-secondary hover:text-error text-[10px] transition-opacity ${
                    environments.length <= 1 ? 'invisible' : ''
                  }`}
                  title="Delete environment"
                >
                  &times;
                </button>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

// --- VariableTable ---

function VariableTable({
  variables,
  onChange,
}: {
  variables: Record<string, EnvVariable>
  onChange: (vars: Record<string, EnvVariable>) => void
}) {
  const [revealedKeys, setRevealedKeys] = useState<Set<string>>(new Set())
  const [, setEditingRow] = useState<{ key: string; field: 'key' | 'value' } | null>(null)
  const newKeyRef = useRef<HTMLInputElement>(null)

  const entries = Object.entries(variables)

  const updateVariable = (oldKey: string, newKey: string, variable: EnvVariable) => {
    const updated = { ...variables }
    if (oldKey !== newKey) delete updated[oldKey]
    updated[newKey] = variable
    onChange(updated)
  }

  const deleteVariable = (key: string) => {
    const updated = { ...variables }
    delete updated[key]
    onChange(updated)
  }

  const addVariable = () => {
    let name = 'new_variable'
    let i = 1
    while (variables[name]) {
      name = `new_variable_${i++}`
    }
    onChange({ ...variables, [name]: { value: '' } })
    setTimeout(() => newKeyRef.current?.focus(), 50)
  }

  const toggleSecret = (key: string) => {
    const v = variables[key]
    if (!v) return
    const currentlySecret = isSecret(key, v)
    onChange({ ...variables, [key]: { ...v, secret: !currentlySecret } })
  }

  const toggleReveal = (key: string) => {
    setRevealedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto">
        <table className="w-full text-[11px]">
          <thead>
            <tr className="text-text-secondary text-[10px] uppercase tracking-wider">
              <th className="text-left px-3 py-2 font-semibold w-[200px]">Key</th>
              <th className="text-left px-3 py-2 font-semibold">Value</th>
              <th className="w-[60px] px-2 py-2 font-semibold text-center">Secret</th>
              <th className="w-[32px]"></th>
            </tr>
          </thead>
          <tbody>
            {entries.map(([key, variable], idx) => {
              const secret = isSecret(key, variable)
              const revealed = revealedKeys.has(key)
              const isLast = idx === entries.length - 1

              return (
                <tr key={key} className="group border-t border-border/50 hover:bg-surface/50 transition-colors">
                  <td className="px-3 py-1.5">
                    <input
                      ref={isLast ? newKeyRef : undefined}
                      defaultValue={key}
                      onBlur={(e) => {
                        const newKey = e.target.value.trim()
                        if (newKey && newKey !== key) {
                          updateVariable(key, newKey, variable)
                        }
                        setEditingRow(null)
                      }}
                      onFocus={() => setEditingRow({ key, field: 'key' })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                        if (e.key === 'Tab' && !e.shiftKey) {
                          e.preventDefault()
                          const row = (e.target as HTMLElement).closest('tr')
                          const valueInput = row?.querySelector<HTMLInputElement>('input[data-field="value"]')
                          valueInput?.focus()
                        }
                        if (e.key === 'Backspace' && (e.target as HTMLInputElement).value === '' && variable.value === '') {
                          e.preventDefault()
                          deleteVariable(key)
                        }
                      }}
                      className="w-full bg-transparent text-text-primary font-mono text-[11px] outline-none placeholder-text-secondary/40"
                      placeholder="key"
                    />
                  </td>
                  <td className="px-3 py-1.5">
                    <div className="flex items-center gap-1.5">
                      <input
                        data-field="value"
                        type={secret && !revealed ? 'password' : 'text'}
                        defaultValue={variable.value}
                        onBlur={(e) => {
                          if (e.target.value !== variable.value) {
                            updateVariable(key, key, { ...variable, value: e.target.value })
                          }
                          setEditingRow(null)
                        }}
                        onFocus={() => setEditingRow({ key, field: 'value' })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            ;(e.target as HTMLInputElement).blur()
                            if (idx === entries.length - 1) addVariable()
                          }
                          if (e.key === 'Tab' && e.shiftKey) {
                            e.preventDefault()
                            const row = (e.target as HTMLElement).closest('tr')
                            const keyInput = row?.querySelector<HTMLInputElement>('input:not([data-field])')
                            keyInput?.focus()
                          }
                        }}
                        className="flex-1 bg-transparent text-text-primary font-mono text-[11px] outline-none placeholder-text-secondary/40"
                        placeholder="value"
                      />
                      {secret && (
                        <button
                          onClick={() => toggleReveal(key)}
                          className="text-text-secondary hover:text-text-primary text-[10px] shrink-0 transition-colors"
                          title={revealed ? 'Hide' : 'Reveal'}
                        >
                          {revealed ? (
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                          ) : (
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                              <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                              <line x1="1" y1="1" x2="23" y2="23" />
                            </svg>
                          )}
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    <button
                      onClick={() => toggleSecret(key)}
                      className={`transition-colors ${secret ? 'text-warning' : 'text-text-secondary/30 hover:text-text-secondary'}`}
                      title={secret ? 'Marked as secret' : 'Mark as secret'}
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        {secret ? (
                          <>
                            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                          </>
                        ) : (
                          <>
                            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                            <path d="M7 11V7a5 5 0 0 1 9.9-1" />
                          </>
                        )}
                      </svg>
                    </button>
                  </td>
                  <td className="px-1 py-1.5">
                    <button
                      onClick={() => deleteVariable(key)}
                      className="opacity-0 group-hover:opacity-100 text-text-secondary hover:text-error text-[10px] transition-opacity"
                      title="Delete variable"
                    >
                      &times;
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="border-t border-border px-3 py-2">
        <button
          onClick={addVariable}
          className="text-[10px] text-text-secondary hover:text-accent font-medium transition-colors"
        >
          + Add variable
        </button>
      </div>
    </div>
  )
}

// --- VariableRawEditor ---

function VariableRawEditor({
  variables,
  onChange,
}: {
  variables: Record<string, EnvVariable>
  onChange: (vars: Record<string, EnvVariable>) => void
}) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setText(JSON.stringify(variables, null, 2))
    setError(null)
  }, [variables])

  const handleBlur = () => {
    try {
      const parsed = JSON.parse(text)
      // Validate structure
      const result: Record<string, EnvVariable> = {}
      for (const [key, val] of Object.entries(parsed)) {
        if (typeof val === 'string') {
          result[key] = { value: val }
        } else if (typeof val === 'object' && val !== null && 'value' in val) {
          result[key] = val as EnvVariable
        } else {
          throw new Error(`Invalid variable format for "${key}"`)
        }
      }
      setError(null)
      onChange(result)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid JSON')
    }
  }

  return (
    <div className="flex flex-col h-full">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={handleBlur}
        className="flex-1 w-full bg-transparent text-text-primary font-mono text-[12px] p-3 outline-none resize-none leading-relaxed"
        spellCheck={false}
      />
      {error && (
        <div className="px-3 py-2 text-[10px] text-error border-t border-border bg-error/5">
          {error}
        </div>
      )}
    </div>
  )
}

// --- ExportMenu ---

function ExportMenu({
  environments,
  currentEnvName,
}: {
  environments: EnvironmentFile
  currentEnvName: string | null
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  const exportJson = async (allEnvs: boolean) => {
    setOpen(false)
    const data = allEnvs
      ? environments
      : {
          environments: environments.environments.filter((e) => e.name === currentEnvName),
          active: currentEnvName,
        }
    const defaultName = allEnvs ? 'anvil-environments.json' : `${currentEnvName ?? 'environment'}.json`
    const path = await saveDialog({
      defaultPath: defaultName,
      filters: [{ name: 'JSON', extensions: ['json'] }],
    })
    if (path) {
      await invoke('export_environments', { path, data: JSON.stringify(data, null, 2) }).catch(() => {})
    }
  }

  const exportDotenv = async () => {
    setOpen(false)
    const env = environments.environments.find((e) => e.name === currentEnvName)
    if (!env) return
    const lines = [`# Exported from Anvil — ${env.name}`]
    for (const [key, variable] of Object.entries(env.variables)) {
      lines.push(`${key.toUpperCase()}=${variable.value}`)
    }
    const defaultName = `${env.name}.env`
    const path = await saveDialog({
      defaultPath: defaultName,
      filters: [{ name: 'Env file', extensions: ['env'] }],
    })
    if (path) {
      await invoke('export_environments', { path, data: lines.join('\n') + '\n' }).catch(() => {})
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="text-[10px] text-text-secondary hover:text-text-primary font-medium transition-colors"
      >
        Export
      </button>
      {open && (
        <div className="absolute bottom-full mb-1 left-0 min-w-[160px] bg-surface-raised border border-border rounded shadow-lg shadow-black/30 py-1 z-50">
          <button
            onClick={() => exportJson(false)}
            className="w-full text-left px-3 py-1.5 text-[10px] text-text-primary hover:bg-surface font-medium transition-colors"
          >
            Current (JSON)
          </button>
          <button
            onClick={() => exportJson(true)}
            className="w-full text-left px-3 py-1.5 text-[10px] text-text-primary hover:bg-surface font-medium transition-colors"
          >
            All (JSON)
          </button>
          <div className="border-t border-border my-1" />
          <button
            onClick={exportDotenv}
            className="w-full text-left px-3 py-1.5 text-[10px] text-text-primary hover:bg-surface font-medium transition-colors"
          >
            Current (.env)
          </button>
        </div>
      )}
    </div>
  )
}

// --- ImportDialog ---

function ImportDialog({
  conflicts,
  onResolve,
  onCancel,
}: {
  conflicts: { name: string; resolution: 'replace' | 'skip' | 'rename' }[]
  onResolve: (resolutions: { name: string; resolution: 'replace' | 'skip' | 'rename' }[]) => void
  onCancel: () => void
}) {
  const [resolutions, setResolutions] = useState(conflicts)

  const updateResolution = (name: string, resolution: 'replace' | 'skip' | 'rename') => {
    setResolutions((prev) => prev.map((r) => (r.name === name ? { ...r, resolution } : r)))
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40">
      <div className="w-[400px] bg-surface-raised border border-border rounded-lg shadow-2xl p-4 animate-scale-in">
        <h3 className="text-[12px] font-semibold text-text-primary mb-3 font-sans">Import Conflicts</h3>
        <p className="text-[10px] text-text-secondary mb-3">
          The following environments already exist. Choose how to handle each:
        </p>
        <div className="space-y-2 mb-4">
          {resolutions.map((r) => (
            <div key={r.name} className="flex items-center justify-between gap-2 px-2 py-1.5 bg-surface rounded border border-border/50">
              <span className="text-[11px] text-text-primary font-medium font-mono truncate">{r.name}</span>
              <div className="flex gap-1 shrink-0">
                {(['replace', 'skip', 'rename'] as const).map((opt) => (
                  <button
                    key={opt}
                    onClick={() => updateResolution(r.name, opt)}
                    className={`px-2 py-0.5 text-[9px] font-medium rounded transition-colors capitalize ${
                      r.resolution === opt
                        ? 'bg-accent/20 text-accent'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="px-3 py-1 text-[10px] text-text-secondary hover:text-text-primary font-medium transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => onResolve(resolutions)}
            className="px-3 py-1 text-[10px] bg-accent text-white rounded font-semibold hover:bg-accent/80 transition-colors"
          >
            Import
          </button>
        </div>
      </div>
    </div>
  )
}

// --- Main EnvironmentEditor ---

export function EnvironmentEditor({ onClose }: { onClose: () => void }) {
  const environments = useStore((s) => s.environments)
  const setEnvironments = useStore((s) => s.setEnvironments)
  const [selectedEnv, setSelectedEnv] = useState<string | null>(
    environments.active ?? environments.environments[0]?.name ?? null,
  )
  const [viewMode, setViewMode] = useState<'table' | 'raw'>('table')
  const [importConflicts, setImportConflicts] = useState<{ name: string; resolution: 'replace' | 'skip' | 'rename' }[] | null>(null)
  const [pendingImport, setPendingImport] = useState<EnvironmentFile | null>(null)
  const modalRef = useRef<HTMLDivElement>(null)

  // Reset revealed state on close by using viewMode reset
  useEffect(() => {
    setViewMode('table')
  }, [selectedEnv])

  const save = useCallback(
    async (updated: EnvironmentFile) => {
      setEnvironments(updated)
      await invoke('save_environments', { envFile: updated }).catch(() => {})
    },
    [setEnvironments],
  )

  const currentEnv = environments.environments.find((e) => e.name === selectedEnv)

  const handleVariablesChange = useCallback(
    (vars: Record<string, EnvVariable>) => {
      if (!selectedEnv) return
      const updated: EnvironmentFile = {
        ...environments,
        environments: environments.environments.map((e) =>
          e.name === selectedEnv ? { ...e, variables: vars } : e,
        ),
      }
      save(updated)
    },
    [environments, selectedEnv, save],
  )

  const handleAddEnv = useCallback(() => {
    let name = 'new environment'
    let i = 1
    while (environments.environments.some((e) => e.name === name)) {
      name = `new environment ${i++}`
    }
    const updated: EnvironmentFile = {
      ...environments,
      environments: [...environments.environments, { name, variables: {} }],
    }
    save(updated)
    setSelectedEnv(name)
  }, [environments, save])

  const handleRenameEnv = useCallback(
    (oldName: string, newName: string) => {
      if (environments.environments.some((e) => e.name === newName)) return
      const updated: EnvironmentFile = {
        ...environments,
        environments: environments.environments.map((e) =>
          e.name === oldName ? { ...e, name: newName } : e,
        ),
        active: environments.active === oldName ? newName : environments.active,
      }
      save(updated)
      if (selectedEnv === oldName) setSelectedEnv(newName)
    },
    [environments, selectedEnv, save],
  )

  const handleDeleteEnv = useCallback(
    (name: string) => {
      const filtered = environments.environments.filter((e) => e.name !== name)
      if (filtered.length === 0) return
      const updated: EnvironmentFile = {
        ...environments,
        environments: filtered,
        active: environments.active === name ? filtered[0].name : environments.active,
      }
      save(updated)
      if (selectedEnv === name) setSelectedEnv(filtered[0].name)
    },
    [environments, selectedEnv, save],
  )

  const handleImport = useCallback(async () => {
    const path = await openDialog({
      filters: [{ name: 'JSON', extensions: ['json'] }],
      multiple: false,
    })
    if (!path) return
    try {
      const imported = await invoke<EnvironmentFile>('import_environments', { path })
      const existingNames = new Set(environments.environments.map((e) => e.name))
      const conflicts = imported.environments
        .filter((e) => existingNames.has(e.name))
        .map((e) => ({ name: e.name, resolution: 'replace' as const }))

      if (conflicts.length > 0) {
        setImportConflicts(conflicts)
        setPendingImport(imported)
      } else {
        // No conflicts — merge directly
        const merged: EnvironmentFile = {
          ...environments,
          environments: [...environments.environments, ...imported.environments],
        }
        save(merged)
      }
    } catch {
      // Import failed silently
    }
  }, [environments, save])

  const handleImportResolve = useCallback(
    (resolutions: { name: string; resolution: 'replace' | 'skip' | 'rename' }[]) => {
      if (!pendingImport) return
      const existingNames = new Set(environments.environments.map((e) => e.name))
      let merged = [...environments.environments]

      for (const importedEnv of pendingImport.environments) {
        const conflict = resolutions.find((r) => r.name === importedEnv.name)
        if (!conflict) {
          // No conflict — add directly
          merged.push(importedEnv)
          continue
        }
        switch (conflict.resolution) {
          case 'replace':
            merged = merged.filter((e) => e.name !== importedEnv.name)
            merged.push(importedEnv)
            break
          case 'skip':
            break
          case 'rename': {
            let newName = `${importedEnv.name} (imported)`
            let i = 2
            while (existingNames.has(newName) || merged.some((e) => e.name === newName)) {
              newName = `${importedEnv.name} (imported ${i++})`
            }
            merged.push({ ...importedEnv, name: newName })
            break
          }
        }
      }

      save({ ...environments, environments: merged })
      setImportConflicts(null)
      setPendingImport(null)
    },
    [environments, pendingImport, save],
  )

  // Keyboard handling
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  // Click outside to close
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (modalRef.current && !modalRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [onClose])

  const envCount = environments.environments.length
  const varCount = currentEnv ? Object.keys(currentEnv.variables).length : 0

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fade-in">
      <div
        ref={modalRef}
        className="w-[740px] h-[70vh] bg-surface-raised border border-border rounded-lg shadow-2xl shadow-black/50 flex flex-col overflow-hidden animate-scale-in"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border font-sans">
          <div className="flex items-center gap-2">
            <h2 className="text-[12px] font-semibold text-text-primary">Environments</h2>
            <span className="text-[10px] text-text-secondary">
              {envCount} env{envCount !== 1 ? 's' : ''} &middot; {varCount} var{varCount !== 1 ? 's' : ''}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {/* Table/Raw toggle */}
            <div className="flex items-center bg-surface rounded border border-border overflow-hidden">
              <button
                onClick={() => setViewMode('table')}
                className={`px-2 py-0.5 text-[10px] font-medium transition-colors ${
                  viewMode === 'table' ? 'bg-accent/20 text-accent' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Table
              </button>
              <button
                onClick={() => setViewMode('raw')}
                className={`px-2 py-0.5 text-[10px] font-medium transition-colors ${
                  viewMode === 'raw' ? 'bg-accent/20 text-accent' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Raw
              </button>
            </div>
            <button
              onClick={onClose}
              className="text-text-secondary hover:text-text-primary text-[14px] leading-none transition-colors ml-1"
              title="Close (Esc)"
            >
              &times;
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex flex-1 overflow-hidden">
          {/* Sidebar */}
          <div className="w-[180px] border-r border-border bg-surface shrink-0 overflow-hidden">
            <EnvList
              environments={environments.environments}
              selectedEnv={selectedEnv}
              onSelect={setSelectedEnv}
              onAdd={handleAddEnv}
              onRename={handleRenameEnv}
              onDelete={handleDeleteEnv}
            />
          </div>

          {/* Editor area */}
          <div className="flex-1 overflow-hidden">
            {currentEnv ? (
              viewMode === 'table' ? (
                Object.keys(currentEnv.variables).length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-center p-6">
                    <p className="text-text-secondary text-[11px] mb-3">No variables yet.</p>
                    <button
                      onClick={() => handleVariablesChange({ new_variable: { value: '' } })}
                      className="text-[11px] text-accent hover:text-accent/80 font-medium transition-colors"
                    >
                      Add one
                    </button>
                    <p className="text-text-secondary/50 text-[10px] mt-2">or import from file</p>
                  </div>
                ) : (
                  <VariableTable variables={currentEnv.variables} onChange={handleVariablesChange} />
                )
              ) : (
                <VariableRawEditor variables={currentEnv.variables} onChange={handleVariablesChange} />
              )
            ) : (
              <div className="flex items-center justify-center h-full text-text-secondary text-[11px]">
                Select an environment
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-4 py-2 border-t border-border font-sans">
          <div className="flex items-center gap-3">
            <span className="text-[10px] text-text-secondary">
              <kbd className="px-1 py-0.5 bg-surface rounded border border-border text-[9px]">Esc</kbd> close
              &nbsp;&middot;&nbsp;
              <kbd className="px-1 py-0.5 bg-surface rounded border border-border text-[9px]">Tab</kbd> between fields
              &nbsp;&middot;&nbsp;
              <kbd className="px-1 py-0.5 bg-surface rounded border border-border text-[9px]">Enter</kbd> add row
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleImport}
              className="text-[10px] text-text-secondary hover:text-text-primary font-medium transition-colors"
            >
              Import
            </button>
            <ExportMenu environments={environments} currentEnvName={selectedEnv} />
            <span className="text-[10px] text-text-secondary/50">
              {viewMode === 'raw' ? 'Raw values shown' : 'Secrets auto-detected'}
            </span>
          </div>
        </div>
      </div>

      {/* Import conflict dialog */}
      {importConflicts && (
        <ImportDialog
          conflicts={importConflicts}
          onResolve={handleImportResolve}
          onCancel={() => {
            setImportConflicts(null)
            setPendingImport(null)
          }}
        />
      )}
    </div>
  )
}
