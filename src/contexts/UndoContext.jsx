import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { RotateCcw, X } from 'lucide-react'

const UndoContext = createContext(null)
const UNDO_WINDOW_MS = 6500

export const notifyEntityChange = detail => window.dispatchEvent(new CustomEvent('entity-change', { detail }))

export function UndoProvider({ children }) {
  const [actions, setActions] = useState([])
  const timers = useRef(new Map())
  const pendingKeys = useRef(new Set())

  const dismiss = useCallback(id => {
    setActions(current => current.filter(action => action.id !== id))
  }, [])

  const offerUndo = useCallback(({ message, undo, commit, pendingKey, onCommitError }) => {
    const id = `${Date.now()}-${Math.random()}`
    if (pendingKey) pendingKeys.current.add(pendingKey)
    const finish = async () => {
      timers.current.delete(id)
      if (pendingKey) pendingKeys.current.delete(pendingKey)
      setActions(current => current.filter(action => action.id !== id))
      if (!commit) return
      try {
        const response = await commit()
        if (response?.success === false) throw new Error(response.error || 'Could not finish the action')
      } catch (error) {
        onCommitError?.(error)
      }
    }
    const timer = window.setTimeout(finish, UNDO_WINDOW_MS)
    timers.current.set(id, timer)
    setActions(current => [...current, { id, message, undo, pendingKey }])
    return id
  }, [])

  const undoAction = useCallback(async action => {
    const timer = timers.current.get(action.id)
    if (timer) window.clearTimeout(timer)
    timers.current.delete(action.id)
    if (action.pendingKey) pendingKeys.current.delete(action.pendingKey)
    setActions(current => current.filter(item => item.id !== action.id))
    await action.undo?.()
  }, [])

  useEffect(() => () => timers.current.forEach(timer => window.clearTimeout(timer)), [])

  return (
    <UndoContext.Provider value={{ offerUndo, isPending: key => pendingKeys.current.has(key) }}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[300] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2" aria-live="polite" aria-atomic="false">
        {actions.map(action => (
          <div key={action.id} role="status" className="pointer-events-auto flex min-h-14 items-center gap-3 rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3 text-white shadow-2xl dark:border-slate-600">
            <span className="min-w-0 flex-1 text-sm font-medium">{action.message}</span>
            <button type="button" onClick={() => undoAction(action)} className="inline-flex h-8 flex-none items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70">
              <RotateCcw className="h-3.5 w-3.5" /> Undo
            </button>
            <button type="button" onClick={() => dismiss(action.id)} className="grid h-8 w-8 flex-none place-items-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white" aria-label="Dismiss undo message"><X className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
    </UndoContext.Provider>
  )
}

export function useUndo() {
  const context = useContext(UndoContext)
  if (!context) throw new Error('useUndo must be used inside UndoProvider')
  return context
}
