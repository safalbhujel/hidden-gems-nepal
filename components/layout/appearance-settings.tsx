'use client'

import { useId, useSyncExternalStore } from 'react'
import { Moon, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'

const themes = [
  { name: 'Light', value: 'light', icon: Sun, background: '#f5f1e9', surface: '#fffdf8', line: '#9e856b' },
  { name: 'Dark', value: 'dark', icon: Moon, background: '#1c1a17', surface: '#2a2620', line: '#978777' },
] as const

const subscribe = () => () => {}

export function AppearanceSettings() {
  const name = useId()
  const { theme, setTheme } = useTheme()
  const mounted = useSyncExternalStore(subscribe, () => true, () => false)
  const selected = mounted && theme === 'dark' ? 'dark' : 'light'

  return (
    <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <legend className="sr-only">Color theme</legend>
      {themes.map(({ name: label, value, icon: Icon, background, surface, line }) => (
        <label key={value} className="relative grid min-w-0 cursor-pointer gap-3 rounded-xl border border-border bg-card p-3 transition-[border-color,box-shadow] hover:border-primary-ink/45 has-checked:border-primary-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-primary-ink">
          <input type="radio" className="sr-only" name={name} value={value} checked={selected === value} onChange={() => setTheme(value)} />
          <span aria-hidden="true" className="grid aspect-[16/7] grid-cols-[25%_1fr] overflow-hidden rounded-lg border border-black/10" style={{ background }}>
            <span className="grid content-start gap-2 p-2 sm:p-3" style={{ background: surface }}>
              <span className="h-2 w-4 rounded-sm bg-primary" />
              <span className="h-1 w-4/5 rounded-full opacity-50" style={{ background: line }} />
              <span className="h-1 w-3/5 rounded-full opacity-35" style={{ background: line }} />
            </span>
            <span className="grid content-center gap-2 p-3">
              <span className="h-2 w-3/5 rounded-full" style={{ background: line }} />
              <span className="grid grid-cols-3 gap-1.5">
                <span className="h-6 rounded-md" style={{ background: surface }} />
                <span className="h-6 rounded-md" style={{ background: surface }} />
                <span className="h-6 rounded-md" style={{ background: surface }} />
              </span>
            </span>
          </span>
          <span className="flex items-center justify-between gap-3 text-sm font-semibold">
            <span className="flex items-center gap-2"><Icon aria-hidden="true" className="size-4 text-primary-ink" /> {label}</span>
            <span aria-hidden="true" className="grid size-4 place-items-center rounded-full border border-input">
              {selected === value && <span className="size-2 rounded-full bg-primary-ink" />}
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}
