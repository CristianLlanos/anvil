import { useState, useRef, useEffect } from 'react'
import { useStore } from '../store'

export function EnvironmentPicker({ onEditEnvironments }: { onEditEnvironments?: () => void }) {
  const environments = useStore((s) => s.environments)
  const setActiveEnvironment = useStore((s) => s.setActiveEnvironment)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  const active = environments.environments.find((e) => e.name === environments.active)

  return (
    <div ref={ref} className="relative font-sans">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 px-2.5 py-1 rounded border border-border bg-surface hover:bg-surface-raised text-[11px] font-medium text-text-primary transition-colors"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-success shrink-0" />
        {active?.name ?? 'No env'}
        <svg width="8" height="8" viewBox="0 0 8 8" className="text-text-secondary opacity-60 ml-0.5">
          <path d="M1.5 3L4 5.5L6.5 3" stroke="currentColor" strokeWidth="1.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1 min-w-[140px] bg-surface-raised border border-border rounded shadow-lg shadow-black/30 py-1 z-50">
          {environments.environments.map((env) => (
            <button
              key={env.name}
              onClick={() => {
                setActiveEnvironment(env.name)
                setOpen(false)
              }}
              className={`w-full text-left px-3 py-1.5 text-[11px] font-medium transition-colors flex items-center gap-2 ${
                env.name === environments.active
                  ? 'text-accent bg-accent/10'
                  : 'text-text-primary hover:bg-surface hover:text-text-primary'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                env.name === environments.active ? 'bg-accent' : 'bg-text-secondary opacity-30'
              }`} />
              {env.name}
            </button>
          ))}
          {onEditEnvironments && (
            <>
              <div className="border-t border-border my-1" />
              <button
                onClick={() => {
                  setOpen(false)
                  onEditEnvironments()
                }}
                className="w-full text-left px-3 py-1.5 text-[11px] font-medium text-text-secondary hover:text-text-primary hover:bg-surface transition-colors"
              >
                Edit environments...
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
