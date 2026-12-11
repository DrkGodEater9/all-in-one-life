import { useEffect, useState } from 'react'
import { readPref, writePref } from '../persistence/prefs'

type ThemeChoice = 'auto' | 'light' | 'dark'

const OPTIONS: { id: ThemeChoice; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Oscuro' },
]

function initialChoice(): ThemeChoice {
  const saved = readPref('theme')
  return saved === 'light' || saved === 'dark' ? saved : 'auto'
}

/**
 * Selector de tema. "Auto" sigue `prefers-color-scheme`; claro u oscuro fijan
 * `data-theme` en <html>, que es lo que leen los tokens de styles.css.
 */
export function ThemeSwitch() {
  const [choice, setChoice] = useState<ThemeChoice>(initialChoice)

  useEffect(() => {
    const root = document.documentElement
    if (choice === 'auto') root.removeAttribute('data-theme')
    else root.dataset.theme = choice
    writePref('theme', choice)
  }, [choice])

  return (
    <div className="theme-switch" role="group" aria-label="Tema de color">
      {OPTIONS.map((o) => (
        <button
          key={o.id}
          type="button"
          className="btn btn-small"
          aria-pressed={choice === o.id}
          onClick={() => {
            setChoice(o.id)
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
