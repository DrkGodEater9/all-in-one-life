import { describe, expect, it } from 'vitest'
import { createHistory, HISTORY_LIMIT, historyReducer } from './history'

describe('historial', () => {
  it('deshace y rehace', () => {
    let h = createHistory('a')
    h = historyReducer(h, { type: 'commit', value: 'b' })
    h = historyReducer(h, { type: 'commit', value: 'c' })
    h = historyReducer(h, { type: 'undo' })
    expect(h.present).toBe('b')
    h = historyReducer(h, { type: 'redo' })
    expect(h.present).toBe('c')
  })

  it('un cambio nuevo borra lo que se podía rehacer', () => {
    let h = createHistory(1)
    h = historyReducer(h, { type: 'commit', value: 2 })
    h = historyReducer(h, { type: 'undo' })
    h = historyReducer(h, { type: 'commit', value: 3 })
    expect(h.future).toEqual([])
    expect(historyReducer(h, { type: 'redo' })).toBe(h)
  })

  it('limita la cantidad de pasos guardados', () => {
    let h = createHistory(0)
    for (let i = 1; i <= HISTORY_LIMIT + 20; i++)
      h = historyReducer(h, { type: 'commit', value: i })
    expect(h.past).toHaveLength(HISTORY_LIMIT)
  })
})
