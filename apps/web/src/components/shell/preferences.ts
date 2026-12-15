import { createContext, useEffect, useState } from "react"

export type Preferences = {
  panel: "last" | "chat" | "properties" | "history"
  recent: 0 | 5 | 10 | 15
  autoTitle: boolean
  width: "standard" | "wide" | "full"
  size: "small" | "medium" | "large"
  sendOnEnter: boolean
}

export const defaults: Preferences = {
  panel: "last",
  recent: 5,
  autoTitle: true,
  width: "standard",
  size: "medium",
  sendOnEnter: true,
}

export const PreferencesContext = createContext(defaults)

export function readPreferences(key: string): Preferences {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "{}")
    return {
      panel: ["chat", "properties", "history"].includes(value.panel)
        ? value.panel
        : defaults.panel,
      recent: [0, 10, 15].includes(value.recent)
        ? value.recent
        : defaults.recent,
      autoTitle: value.autoTitle !== false,
      width: ["wide", "full"].includes(value.width)
        ? value.width
        : defaults.width,
      size: ["small", "large"].includes(value.size)
        ? value.size
        : defaults.size,
      sendOnEnter: value.sendOnEnter !== false,
    }
  } catch {
    return defaults
  }
}

export function usePreferences(userId: string | null | undefined) {
  const key = userId ? "noema.preferences." + userId : ""
  const [preferences, setPreferences] = useState(defaults)
  const [saveFailed, setSaveFailed] = useState(false)
  useEffect(() => {
    setSaveFailed(false)
    if (!key) {
      setPreferences(defaults)
      return
    }
    setPreferences(readPreferences(key))
    function sync(event: StorageEvent) {
      if (event.key === key || event.key === null)
        setPreferences(readPreferences(key))
    }
    window.addEventListener("storage", sync)
    return () => window.removeEventListener("storage", sync)
  }, [key])

  function update(change: Partial<Preferences>) {
    const next = { ...preferences, ...change }
    setPreferences(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
      setSaveFailed(false)
    } catch {
      setSaveFailed(true)
    }
  }
  return { preferences, update, saveFailed }
}
