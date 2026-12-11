/** Historial inmutable para deshacer y rehacer. */
export interface History<T> {
  past: T[]
  present: T
  future: T[]
}

export const HISTORY_LIMIT = 100

export type HistoryAction<T> =
  { type: 'commit'; value: T } | { type: 'undo' } | { type: 'redo' } | { type: 'reset'; value: T }

export function createHistory<T>(value: T): History<T> {
  return { past: [], present: value, future: [] }
}

export function historyReducer<T>(
  h: History<T>,
  action: HistoryAction<T>,
  limit = HISTORY_LIMIT,
): History<T> {
  switch (action.type) {
    case 'commit': {
      if (Object.is(action.value, h.present)) return h
      const past = [...h.past, h.present].slice(-limit)
      return { past, present: action.value, future: [] }
    }
    case 'undo': {
      const prev = h.past.at(-1)
      if (prev === undefined) return h
      return { past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future] }
    }
    case 'redo': {
      const next = h.future.at(0)
      if (next === undefined) return h
      return { past: [...h.past, h.present], present: next, future: h.future.slice(1) }
    }
    case 'reset':
      return createHistory(action.value)
  }
}
