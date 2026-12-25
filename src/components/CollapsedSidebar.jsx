import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { invoke } from '@tauri-apps/api/core'
import {
  BarChart3,
  CheckSquare,
  FileText,
  FolderKanban,
  Home,
  Plus,
  Settings,
  Zap,
  Users
} from 'lucide-react'

const sidebarItems = [
  { id: 'create', label: 'Create new', icon: Plus, type: 'create' },
  { id: 'home', label: 'Home', icon: Home },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'notes', label: 'Pages', icon: FileText },
  { id: 'meetings', label: 'Meetings', icon: Users },
  { id: 'divider', type: 'divider' },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'activities', label: 'Analytics', icon: BarChart3 }
]

const CollapsedSidebar = ({ activePage, onPageSelect, onSettingsClick, onProcrastinationClick, onCreateTask, onCreatePage }) => {
  const [userName, setUserName] = useState('User')
  const [createMenuOpen, setCreateMenuOpen] = useState(false)
  const createButtonRef = useRef(null)
  const createPopupRef = useRef(null)
  const createCloseTimerRef = useRef(null)

  const openCreateMenu = () => {
    if (createCloseTimerRef.current) window.clearTimeout(createCloseTimerRef.current)
    createCloseTimerRef.current = null
    setCreateMenuOpen(true)
  }

  const scheduleCreateMenuClose = () => {
    if (createCloseTimerRef.current) window.clearTimeout(createCloseTimerRef.current)
    createCloseTimerRef.current = window.setTimeout(() => setCreateMenuOpen(false), 180)
  }

  useEffect(() => {
    invoke('get_windows_username')
      .then(name => { if (typeof name === 'string' && name.trim()) setUserName(name.trim()) })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!createMenuOpen) return undefined
    const closeMenu = event => {
      if (!createButtonRef.current?.contains(event.target) && !createPopupRef.current?.contains(event.target)) setCreateMenuOpen(false)
    }
    document.addEventListener('mousedown', closeMenu)
    return () => document.removeEventListener('mousedown', closeMenu)
  }, [createMenuOpen])

  useEffect(() => () => {
    if (createCloseTimerRef.current) window.clearTimeout(createCloseTimerRef.current)
  }, [])

  return <aside className="relative z-[60] flex h-screen w-12 flex-none flex-col bg-accent-100 text-slate-500 dark:bg-accent-950 dark:text-slate-400" aria-label="Main navigation">
    <button type="button" onClick={() => onPageSelect?.('home')} className="absolute left-3 top-0 z-[70] flex h-12 items-center whitespace-nowrap text-sm font-medium text-slate-700 hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus dark:text-slate-200" aria-label="Open Minion home">
      Hello, {userName}
    </button>
    <nav className="flex min-h-0 flex-1 flex-col items-center gap-1.5 overflow-visible px-1 pb-2 pt-14">
      {sidebarItems.map(item => {
        if (item.type === 'divider') return <div key={item.id} className="my-1 h-px w-8 flex-none bg-accent-200/80 dark:bg-accent-800/80" aria-hidden="true" />
        if (item.type === 'create') return (
          <div key={item.id} ref={createButtonRef} onMouseEnter={openCreateMenu} onMouseLeave={scheduleCreateMenuClose} className="relative flex-none">
            <button type="button" onClick={() => setCreateMenuOpen(open => !open)} className="grid h-9 w-9 place-items-center rounded-xl bg-accent-solid text-accent-foreground shadow-sm transition-colors hover:bg-accent-solid-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus" title="Create new" aria-label="Create new" aria-haspopup="menu" aria-expanded={createMenuOpen}>
              <Plus className={`h-4 w-4 transition-transform duration-200 ${createMenuOpen ? 'rotate-45' : ''}`} strokeWidth={2.5} />
            </button>
            {createMenuOpen && createPortal(<div ref={createPopupRef} onMouseEnter={openCreateMenu} onMouseLeave={scheduleCreateMenuClose} className="fixed left-12 top-14 w-46 pl-2" style={{ zIndex: 9999 }}>
              <div className="w-44 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl" role="menu" aria-label="Create new">
                <button type="button" role="menuitem" onClick={() => { setCreateMenuOpen(false); onCreateTask?.() }} className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-accent-surface hover:text-accent-text"><CheckSquare className="h-4 w-4" /><span className="flex-1">New task</span><kbd className="text-[9px] font-semibold text-slate-400">Ctrl+T</kbd></button>
                <button type="button" role="menuitem" onClick={() => { setCreateMenuOpen(false); onCreatePage?.() }} className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-accent-surface hover:text-accent-text"><FileText className="h-4 w-4" /><span className="flex-1">New page</span><kbd className="text-[9px] font-semibold text-slate-400">Ctrl+N</kbd></button>
              </div>
            </div>, document.body)}
          </div>
        )
        const Icon = item.icon
        const isActive = activePage === item.id
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onPageSelect?.(item.id)}
            className={`group relative grid h-9 w-9 flex-none place-items-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus ${isActive ? 'bg-white text-accent-text shadow-sm dark:bg-accent-900 dark:text-accent-200' : 'text-slate-500 hover:bg-white/60 hover:text-accent-text dark:text-slate-400 dark:hover:bg-accent-900/70 dark:hover:text-accent-200'}`}
            title={item.label}
            aria-label={item.label}
            aria-current={isActive ? 'page' : undefined}
          >
            <Icon className="h-5 w-5" strokeWidth={isActive ? 2.25 : 1.8} />
            <span className="pointer-events-none absolute left-full z-[120] ml-3 hidden whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white shadow-xl group-hover:block group-focus-visible:block">
              {item.label}
            </span>
          </button>
        )
      })}
    </nav>

    <div className="flex flex-none flex-col items-center gap-1 p-1.5">
      <button
        type="button"
        onClick={onProcrastinationClick}
        className="group relative grid h-9 w-9 place-items-center rounded-xl text-slate-500 transition-colors hover:bg-white/60 hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus dark:text-slate-400 dark:hover:bg-accent-900/70 dark:hover:text-accent-200"
        title="Help me get started"
        aria-label="Open procrastination buster"
      >
        <Zap className="h-4 w-4 transition-transform group-hover:scale-110 group-hover:rotate-6" />
        <span className="pointer-events-none absolute left-full z-[120] ml-3 hidden whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white shadow-xl group-hover:block group-focus-visible:block">
          Help me get started
        </span>
      </button>
      <div className="flex w-full justify-center border-t border-accent-200/70 pt-1 dark:border-accent-800/70">
        <button
          type="button"
          onClick={onSettingsClick}
          className="group relative grid h-9 w-9 place-items-center rounded-xl text-slate-500 transition-colors hover:bg-white/60 hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus dark:text-slate-400 dark:hover:bg-accent-900/70 dark:hover:text-accent-200"
          title="Settings"
          aria-label="Settings"
        >
          <Settings className="h-5 w-5" />
          <span className="pointer-events-none absolute left-full z-[120] ml-3 hidden whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white shadow-xl group-hover:block group-focus-visible:block">
            Settings
          </span>
        </button>
      </div>
    </div>
  </aside>
}

export default CollapsedSidebar
