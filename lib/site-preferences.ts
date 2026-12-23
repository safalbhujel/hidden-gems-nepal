'use client'

import { useCallback, useSyncExternalStore } from 'react'

const defaults = { photos: 'on', headline: 'on' } as const
type Preference = keyof typeof defaults
type PreferenceValue = 'on' | 'off'
const changeEvent = 'hgn:site-preferences'
const memory: Partial<Record<Preference, string>> = {}
const reducedMotionQuery = '(prefers-reduced-motion: reduce)'

function subscribe(callback: () => void) {
  window.addEventListener('storage', callback)
  window.addEventListener(changeEvent, callback)
  return () => {
    window.removeEventListener('storage', callback)
    window.removeEventListener(changeEvent, callback)
  }
}

function subscribeToMotion(callback: () => void) {
  const preference = window.matchMedia(reducedMotionQuery)
  preference.addEventListener('change', callback)
  return () => preference.removeEventListener('change', callback)
}

export function usePrefersReducedMotion() {
  return useSyncExternalStore(subscribeToMotion, () => window.matchMedia(reducedMotionQuery).matches, () => true)
}

export function useSitePreference(name: Preference) {
  const storageKey = `hgn:preference:${name}`
  const getSnapshot = useCallback(() => {
    let value = memory[name]
    if (value === undefined) {
      try { value = window.localStorage.getItem(storageKey) ?? undefined } catch {}
    }
    return value === 'off' ? value : defaults[name]
  }, [name, storageKey])
  const value = useSyncExternalStore(subscribe, getSnapshot, () => defaults[name])
  const setValue = (next: PreferenceValue) => {
    try {
      window.localStorage.setItem(storageKey, next)
      delete memory[name]
    } catch {
      memory[name] = next
    }
    window.dispatchEvent(new Event(changeEvent))
  }

  return [value, setValue] as const
}
