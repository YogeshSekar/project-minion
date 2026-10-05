import React, { useState, useEffect, useMemo, useRef } from 'react'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { BarChart3, CalendarDays, CheckSquare, ChevronDown, Clock3, FileText, FolderKanban, Grid2X2, Home, Loader2, Minus, MoreVertical, Pause, Play, Plus, RotateCcw, Search, Settings, Square, Users, X, XCircle, ListTodo } from 'lucide-react'
import { getActivities } from '../services/api'

const pageTabs = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'meetings', label: 'Meetings', icon: Users },
  { id: 'notes', label: 'Pages', icon: FileText },
  { id: 'activities', label: 'Analytics', icon: BarChart3 },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'apps', label: 'Apps', icon: Grid2X2 },
]

const primaryPageTabs = pageTabs.slice(0, 4)
const overflowPageTabs = pageTabs.slice(4)

const UnifiedHeader = ({
  activePage,
  onPageSelect,
  searchQuery,
  setSearchQuery,
  isTimerOpen,
  setIsTimerOpen,
  elapsedTime,
  isTimerRunning,
  trackedTask,
  setTrackedTask,
  showTaskSelector,
  setShowTaskSelector,
  todayTasks,
  startTimer,
  pauseTimer,
  resetTimer,
  setElapsedTime,
  getCurrentDateTime,
  formatTime,
  onSettingsClick,
  searchTasks = [],
  searchPages = [],
  searchMeetings = [],
  projects = [],
  onOpenSearchTask,
  onOpenSearchPage,
  onOpenSearchProject,
  onOpenSearchMeeting,
  onCreateTask,
  onCreatePage
}) => {
  const [isSearchFocused, setIsSearchFocused] = useState(false)
  const [isPageMenuOpen, setIsPageMenuOpen] = useState(false)
  const headerRef = useRef(null)
  const [showTaskDropdown, setShowTaskDropdown] = useState(false)
  const [recentTaskIds, setRecentTaskIds] = useState([])
  const [timerBusy, setTimerBusy] = useState(false)
  const [timerError, setTimerError] = useState('')
  const [showCompletedSearchResults, setShowCompletedSearchResults] = useState(() => localStorage.getItem('search.showCompleted') === 'true')
  const searchInputRef = useRef(null)
  const searchContainerRef = useRef(null)
  const pageMenuRef = useRef(null)
  const normalizedSearchQuery = searchQuery.trim().toLowerCase()
  const taskSearchResults = useMemo(() => {
    if (!normalizedSearchQuery) return []
    return searchTasks
      .filter(task => {
        if (!showCompletedSearchResults && task.status === 'completed') return false
        const description = String(task.description || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ')
        return `${task.title || ''} ${description}`.toLowerCase().includes(normalizedSearchQuery)
      })
      .sort((left, right) => Number(left.status === 'completed') - Number(right.status === 'completed'))
      .slice(0, 8)
  }, [normalizedSearchQuery, searchTasks, showCompletedSearchResults])
  const pageSearchResults = useMemo(() => normalizedSearchQuery ? searchPages.filter(page => String(page.title || '').toLowerCase().includes(normalizedSearchQuery)).slice(0, 5) : [], [normalizedSearchQuery, searchPages])
  const projectSearchResults = useMemo(() => normalizedSearchQuery ? projects.filter(project => String(project.title || '').toLowerCase().includes(normalizedSearchQuery)).slice(0, 5) : [], [normalizedSearchQuery, projects])
  const meetingSearchResults = useMemo(() => normalizedSearchQuery ? searchMeetings.filter(meeting => String(meeting.title || '').toLowerCase().includes(normalizedSearchQuery)).slice(0, 5) : [], [normalizedSearchQuery, searchMeetings])
  const totalSearchResults = taskSearchResults.length + pageSearchResults.length + projectSearchResults.length + meetingSearchResults.length
  const recentTasks = useMemo(() => {
    const recent = recentTaskIds.map(id => searchTasks.find(task => String(task.id) === String(id))).filter(task => task && task.status !== 'completed')
    const fallback = todayTasks.filter(task => task.status !== 'completed' && !recent.some(item => String(item.id) === String(task.id)))
    return [...recent, ...fallback].slice(0, 6)
  }, [recentTaskIds, searchTasks, todayTasks])

  useEffect(() => {
    if (!isTimerOpen) return
    getActivities().then(response => {
      if (!response.success) return
      const ids = []
      for (const activity of response.data || []) {
        if (activity.reference_type !== 'task' || activity.reference_id == null || ids.some(id => String(id) === String(activity.reference_id))) continue
        ids.push(activity.reference_id)
        if (ids.length === 8) break
      }
      setRecentTaskIds(ids)
    }).catch(() => {})
  }, [isTimerOpen, isTimerRunning])

  const runTimerAction = async action => {
    if (timerBusy) return
    setTimerBusy(true)
    setTimerError('')
    const response = await action()
    if (response?.success === false) setTimerError(response.error || 'Could not update the timer.')
    setTimerBusy(false)
    return response
  }

  const startTask = task => runTimerAction(async () => {
    const response = await startTimer(task)
    if (response?.success) setShowTaskDropdown(false)
    return response
  })

  const toggleCompletedSearchResults = () => {
    setShowCompletedSearchResults(current => {
      const next = !current
      localStorage.setItem('search.showCompleted', String(next))
      return next
    })
  }

  const openTaskResult = task => {
    setIsSearchFocused(false)
    setSearchQuery('')
    searchInputRef.current?.blur()
    onOpenSearchTask?.(task)
  }

  const openSearchResult = (handler, item) => {
    setIsSearchFocused(false)
    setSearchQuery('')
    searchInputRef.current?.blur()
    handler?.(item)
  }

  useEffect(() => {
    if (!isSearchFocused) return undefined
    requestAnimationFrame(() => searchInputRef.current?.focus())
    const closeSearch = event => {
      if (!searchContainerRef.current?.contains(event.target)) setIsSearchFocused(false)
    }
    document.addEventListener('mousedown', closeSearch)
    return () => document.removeEventListener('mousedown', closeSearch)
  }, [isSearchFocused])

  useEffect(() => {
    if (!isPageMenuOpen) return undefined
    const closePageMenu = event => {
      if (!pageMenuRef.current?.contains(event.target)) setIsPageMenuOpen(false)
    }
    document.addEventListener('mousedown', closePageMenu)
    return () => document.removeEventListener('mousedown', closePageMenu)
  }, [isPageMenuOpen])

  const isDragSurface = event => !event.target.closest('[data-tauri-drag-region="false"], button, a, input, select, textarea, [role="button"]')
  const handleHeaderMouseDown = event => {
    if (event.button !== 0 || event.detail > 1 || !isDragSurface(event)) return
    getCurrentWindow().startDragging().catch(error => console.error('Failed to drag window:', error))
  }
  const handleHeaderDoubleClick = event => {
    if (!isDragSurface(event)) return
    getCurrentWindow().toggleMaximize().catch(error => console.error('Failed to toggle maximize:', error))
  }

  // Keyboard shortcut for search
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Focus search globally with Alt+F, including from other inputs.
      if (e.key.toLowerCase() === 'f' && e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault()
        setIsSearchFocused(true)
        searchInputRef.current?.focus()
      }
      // Close search on Escape without discarding the current query.
      if (e.key === 'Escape' && isSearchFocused) {
        setIsSearchFocused(false)
        searchInputRef.current?.blur()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isSearchFocused, setSearchQuery])

  // Window control functions
  const handleMinimize = async () => {
    try {
      await getCurrentWindow().minimize()
    } catch (error) {
      console.error('Failed to minimize:', error)
    }
  }

  const handleMaximize = async () => {
    try {
      await getCurrentWindow().toggleMaximize()
    } catch (error) {
      console.error('Failed to maximize:', error)
    }
  }

  const handleClose = async () => {
    try {
      await getCurrentWindow().close()
    } catch (error) {
      console.error('Failed to close:', error)
    }
  }

  const isOverflowPageActive = overflowPageTabs.some(tab => tab.id === activePage)
  const headerBackgroundClass = 'bg-accent-100 dark:bg-accent-950'

  return (
    <div className={`sticky top-0 z-50 ${headerBackgroundClass}`}>
      <div 
        ref={headerRef}
        className="flex h-12 items-end justify-between border-b border-accent-200/90 select-none dark:border-accent-800/80"
        onMouseDown={handleHeaderMouseDown}
        onDoubleClick={handleHeaderDoubleClick}
      >

        {/* Left - Page navigation */}
        <div className="flex h-full flex-none items-end" data-tauri-drag-region="false">
          <div className="group/create relative mb-1 ml-3 flex-none">
            <button type="button" className="grid h-9 w-9 place-items-center rounded-lg bg-accent-solid text-accent-foreground shadow-sm transition-colors hover:bg-accent-solid-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus focus-visible:ring-offset-1" title="Create" aria-label="Open create menu" aria-haspopup="menu">
              <Plus className="h-4 w-4 transition-transform duration-200 group-hover/create:rotate-45 group-focus-within/create:rotate-45" strokeWidth={2.5} />
            </button>
            <div className="invisible absolute left-0 top-full z-[110] w-40 pt-2 opacity-0 transition-[opacity,visibility] duration-150 group-hover/create:visible group-hover/create:opacity-100 group-focus-within/create:visible group-focus-within/create:opacity-100">
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-white p-1.5 shadow-xl" role="menu" aria-label="Create new">
                <button type="button" role="menuitem" onClick={onCreateTask} className="flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-accent-surface hover:text-accent-text focus:bg-accent-surface focus:text-accent-text focus:outline-none"><CheckSquare className="h-4 w-4" />New task</button>
                <button type="button" role="menuitem" onClick={onCreatePage} className="flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-accent-surface hover:text-accent-text focus:bg-accent-surface focus:text-accent-text focus:outline-none"><FileText className="h-4 w-4" />New page</button>
              </div>
            </div>
          </div>
          <nav className="relative ml-1 flex h-10 w-[400px] items-end gap-1 px-1 xl:w-[440px]" aria-label="Page navigation">
            {primaryPageTabs.map(tab => {
              const Icon = tab.icon
              const isActive = tab.id === activePage
              return <button key={tab.id} type="button" onClick={() => onPageSelect?.(tab.id)} className={`relative z-10 flex h-10 min-w-0 flex-1 items-center justify-center rounded-t-lg border px-2 text-[13px] font-semibold transition-all ${isActive ? 'border-slate-200 border-b-white bg-white text-accent-text shadow-[0_-2px_8px_rgba(15,23,42,0.04)] after:absolute after:-bottom-[2px] after:left-0 after:right-0 after:h-[3px] after:bg-white after:content-[\'\'] dark:border-slate-700 dark:border-b-slate-900 dark:bg-slate-900 dark:after:bg-slate-900' : 'border-transparent text-slate-500 hover:bg-white/50 hover:text-slate-800'}`} title={tab.label} aria-label={tab.label} aria-current={isActive ? 'page' : undefined}><span className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 pb-1 pt-0.5 ${isActive ? 'border-accent-solid' : 'border-transparent'}`}><Icon className="h-4 w-4 flex-none" />{tab.label}</span></button>
            })}
          </nav>
        </div>

        {/* Center - Compact global search */}
        <div className="flex h-full flex-1 items-end justify-end px-3 pb-1">
          <div ref={searchContainerRef} data-tauri-drag-region="false" className="relative w-9 flex-none">
            <button
              type="button"
              onClick={() => setIsSearchFocused(current => !current)}
              className={`grid h-9 w-9 place-items-center rounded-lg border bg-white transition-colors ${isSearchFocused ? 'border-accent-border text-accent-text' : 'border-slate-200 text-slate-600 hover:border-accent-border hover:bg-slate-50 hover:text-accent-text'}`}
              title="Search workspace (Alt+F)"
              aria-label="Search workspace"
              aria-expanded={isSearchFocused}
              aria-haspopup="dialog"
            >
              <Search className="h-4 w-4" />
            </button>
            {isSearchFocused && (
              <div role="dialog" aria-label="Workspace search" className="absolute right-0 z-[70] mt-2 w-[460px] max-w-[calc(100vw-32px)] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-[0_18px_50px_rgba(15,23,42,0.18)]">
                <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2.5">
                  <Search className="h-4 w-4 flex-none text-slate-400" />
                  <input ref={searchInputRef} type="search" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Search tasks, pages, projects, meetings…" className="h-8 min-w-0 flex-1 bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-400" autoFocus />
                  <kbd className="flex-none rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">Alt+F</kbd>
                </div>
                {!normalizedSearchQuery ? (
                  <div className="px-4 py-6 text-center">
                    <Search className="mx-auto h-5 w-5 text-slate-300" />
                    <p className="mt-2 text-xs font-medium text-slate-700">Start typing to search</p>
                    <p className="mt-1 text-[11px] text-slate-400">Search tasks, pages, projects, and saved meetings.</p>
                  </div>
                ) : (
                  <div className="max-h-[420px] overflow-y-auto p-1.5">
                    <div className="flex items-center justify-between gap-3 px-2 py-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Tasks</span>
                      <div className="flex items-center gap-2">
                        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-500">
                          <span>Completed</span>
                          <button type="button" role="switch" aria-checked={showCompletedSearchResults} onClick={toggleCompletedSearchResults} className={`relative inline-flex h-4 w-7 rounded-full transition-colors ${showCompletedSearchResults ? 'bg-accent-solid' : 'bg-slate-300'}`}>
                            <span className={`mt-0.5 h-3 w-3 rounded-full bg-white shadow-sm transition-transform ${showCompletedSearchResults ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
                          </button>
                        </label>
                        <span className="text-[11px] tabular-nums text-slate-400">{taskSearchResults.length} result{taskSearchResults.length === 1 ? '' : 's'}</span>
                      </div>
                    </div>
                    {taskSearchResults.map(task => {
                      const project = projects.find(item => String(item.id) === String(task.project_id))
                      const status = task.status === 'completed' ? 'Completed' : task.status === 'in_progress' ? 'In progress' : task.status === 'waiting' ? 'Waiting' : 'To do'
                            return <button key={task.id} type="button" onClick={() => openTaskResult(task)} className="group flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-accent-surface focus:bg-accent-surface focus:outline-none">
                              <span className={`grid h-7 w-7 flex-none place-items-center rounded-md ${task.status === 'completed' ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500 group-hover:bg-white group-hover:text-accent-text'}`}><ListTodo className="h-3.5 w-3.5" /></span>
                        <span className="min-w-0 flex-1"><span className={`block truncate text-xs font-semibold ${task.status === 'completed' ? 'text-slate-400 line-through' : 'text-slate-800'}`}>{task.title}</span><span className="mt-0.5 block truncate text-[10px] text-slate-400">{status}{project ? ` · ${project.title}` : ''}</span></span>
                        <span className="flex-none rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold capitalize text-slate-500">{task.priority || 'medium'}</span>
                      </button>
                    })}

                      {pageSearchResults.length > 0 && <div className="mt-1 border-t border-slate-100 pt-1"><div className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">Pages</div>{pageSearchResults.map(page => { const project = projects.find(item => String(item.id) === String(page.project_id)); return <button key={page.id} type="button" onClick={() => openSearchResult(onOpenSearchPage, page)} className="group flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent-surface"><span className="grid h-7 w-7 flex-none place-items-center rounded-md bg-violet-50 text-violet-600"><FileText className="h-3.5 w-3.5" /></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-slate-800">{page.title}</span><span className="mt-0.5 block truncate text-[10px] text-slate-400">Page{project ? ` · ${project.title}` : ' · No project'}</span></span></button>})}</div>}
                      {projectSearchResults.length > 0 && <div className="mt-1 border-t border-slate-100 pt-1"><div className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">Projects</div>{projectSearchResults.map(project => <button key={project.id} type="button" onClick={() => openSearchResult(onOpenSearchProject, project)} className="group flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent-surface"><span className="grid h-7 w-7 flex-none place-items-center rounded-md bg-sky-50 text-sky-600"><FolderKanban className="h-3.5 w-3.5" /></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-slate-800">{project.title}</span><span className="mt-0.5 block truncate text-[10px] capitalize text-slate-400">Project · {project.status || 'active'}</span></span></button>)}</div>}
                      {meetingSearchResults.length > 0 && <div className="mt-1 border-t border-slate-100 pt-1"><div className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">Saved meetings</div>{meetingSearchResults.map(meeting => <button key={meeting.id} type="button" onClick={() => openSearchResult(onOpenSearchMeeting, meeting)} className="group flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent-surface"><span className="grid h-7 w-7 flex-none place-items-center rounded-md bg-amber-50 text-amber-600"><CalendarDays className="h-3.5 w-3.5" /></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-slate-800">{meeting.title}</span><span className="mt-0.5 block truncate text-[10px] text-slate-400">{meeting.date}{meeting.start_time ? ` · ${meeting.start_time}` : ''}</span></span></button>)}</div>}
                    {totalSearchResults === 0 && <div className="px-4 py-6 text-center"><Search className="mx-auto h-5 w-5 text-slate-300" /><p className="mt-2 text-xs font-medium text-slate-700">No workspace matches</p><p className="mt-1 text-[11px] text-slate-400">Try a different title or task description.</p></div>}
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-4 py-2 text-[11px] text-slate-400">
                  <span><kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-semibold text-slate-500">Esc</kbd> close</span>
                    {searchQuery && <button type="button" onClick={() => { setSearchQuery(''); searchInputRef.current?.focus() }} className="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-accent-text"><XCircle className="h-3.5 w-3.5" />Clear query</button>}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right - Actions & Controls */}
        <div className="ml-auto flex h-full items-end gap-3 pb-1 pr-3" data-tauri-drag-region="false">

          {/* Task Timer */}
          <div className="relative" id="timer-dropdown">
            <div className={`flex h-9 items-center overflow-hidden rounded-lg border bg-white transition-colors ${isTimerRunning ? 'border-emerald-200 bg-emerald-50/70' : trackedTask ? 'border-accent-border' : 'border-slate-200'}`}>
              <button type="button" onClick={() => setIsTimerOpen(!isTimerOpen)} className="flex h-full min-w-0 items-center gap-2 px-3 text-left hover:bg-slate-50/80" title="Open task timer">
                <span className={`relative grid h-6 w-6 flex-none place-items-center rounded-full ${isTimerRunning ? 'bg-emerald-100 text-emerald-700' : 'bg-accent-surface text-accent-text'}`}><Clock3 className="h-3.5 w-3.5" />{isTimerRunning && <span className="absolute right-0 top-0 h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />}</span>
                {trackedTask && <span className="max-w-32 truncate text-xs font-semibold text-slate-700">{trackedTask.title}</span>}
                <span className={`text-xs font-semibold tabular-nums ${isTimerRunning ? 'text-emerald-700' : 'text-slate-500'}`}>{formatTime(elapsedTime)}</span>
                <ChevronDown className={`h-3.5 w-3.5 flex-none text-slate-400 transition-transform ${isTimerOpen ? 'rotate-180' : ''}`} />
              </button>
              <span className="h-5 w-px bg-slate-200" />
              <button type="button" onClick={() => runTimerAction(() => isTimerRunning ? pauseTimer() : startTimer())} disabled={timerBusy || (!isTimerRunning && !trackedTask)} className={`grid h-full w-9 flex-none place-items-center transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${isTimerRunning ? 'text-emerald-700 hover:bg-emerald-100' : 'text-accent-text hover:bg-accent-surface'}`} title={isTimerRunning ? 'Pause tracking' : trackedTask ? 'Resume tracking' : 'Choose a task to start'}>{timerBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : isTimerRunning ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}</button>
            </div>

            {isTimerOpen && (
              <div className="absolute right-0 z-[100] mt-2 w-[360px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_18px_50px_rgba(15,23,42,0.18)]">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3"><div><h3 className="text-sm font-semibold text-slate-800">Task timer</h3><p className="mt-0.5 text-[11px] text-slate-400">Track focused work against a task.</p></div><button type="button" onClick={() => setIsTimerOpen(false)} className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close timer"><X className="h-4 w-4" /></button></div>

                <div className="p-4">
                  <div className={`rounded-xl border p-3 ${isTimerRunning ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200 bg-slate-50/70'}`}>
                  <div className="flex items-center gap-3"><span className={`grid h-9 w-9 flex-none place-items-center rounded-lg ${isTimerRunning ? 'bg-emerald-100 text-emerald-700' : 'bg-accent-surface text-accent-text shadow-sm'}`}>{isTimerRunning ? <Pause className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-800">{trackedTask?.title || 'No task selected'}</p><p className={`mt-0.5 text-[11px] font-medium ${isTimerRunning ? 'text-emerald-700' : 'text-slate-500'}`}>{isTimerRunning ? 'Tracking now' : trackedTask ? 'Paused' : 'Choose a recent task below'}</p></div><span className="text-xl font-semibold tabular-nums text-slate-800">{formatTime(elapsedTime)}</span></div>
                  <div className="mt-3 flex gap-2"><button type="button" onClick={() => runTimerAction(() => isTimerRunning ? pauseTimer() : startTimer())} disabled={timerBusy || (!isTimerRunning && !trackedTask)} className={`inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${isTimerRunning ? 'bg-emerald-600 text-white hover:bg-emerald-700' : 'bg-accent-solid text-accent-foreground hover:bg-accent-solid-hover'}`}>{timerBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : isTimerRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}{isTimerRunning ? 'Pause' : trackedTask && elapsedTime > 0 ? 'Resume' : 'Start'}</button><button type="button" onClick={() => runTimerAction(resetTimer)} disabled={timerBusy || (!trackedTask && !isTimerRunning)} className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"><RotateCcw className="h-3.5 w-3.5" />Reset</button></div>
                  </div>

                  {timerError && <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{timerError}</p>}

                  <div className="mt-4 flex items-center justify-between"><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Recent tasks</p><button type="button" onClick={() => setShowTaskDropdown(!showTaskDropdown)} className="text-[11px] font-semibold text-accent-text hover:underline">{showTaskDropdown ? 'Hide all' : 'Choose another'}</button></div>
                  <div className="mt-1 divide-y divide-slate-100">
                    {(showTaskDropdown ? searchTasks.filter(task => task.status !== 'completed').slice(0, 10) : recentTasks).map(task => { const project = projects.find(item => String(item.id) === String(task.project_id)); const active = String(trackedTask?.id) === String(task.id); return <div key={task.id} className={`group flex min-h-12 items-center gap-3 rounded-lg px-2 py-2 ${active ? 'bg-accent-surface/70' : 'hover:bg-slate-50'}`}><span className={`grid h-7 w-7 flex-none place-items-center rounded-lg ${active ? 'bg-accent-muted text-accent-text' : 'bg-slate-100 text-slate-500'}`}><ListTodo className="h-3.5 w-3.5" /></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-800">{task.title}</span><span className="mt-0.5 block truncate text-[11px] text-slate-400">{project?.title || 'No project'}</span></span><button type="button" onClick={() => startTask(task)} disabled={timerBusy || (isTimerRunning && active)} className={`inline-flex h-7 flex-none items-center gap-1.5 rounded-md px-2 text-[11px] font-semibold transition-colors disabled:cursor-default ${isTimerRunning && active ? 'bg-emerald-100 text-emerald-700' : 'border border-slate-200 bg-white text-accent-text hover:border-accent-border hover:bg-accent-surface'}`}>{isTimerRunning && active ? 'Running' : <><Play className="h-3 w-3 fill-current" />Start</>}</button></div> })}
                    {!recentTasks.length && !showTaskDropdown && <p className="py-6 text-center text-xs text-slate-400">No recently tracked tasks yet.</p>}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div ref={pageMenuRef} className="relative">
            <button type="button" onClick={() => setIsPageMenuOpen(open => !open)} className={`grid h-9 w-9 place-items-center rounded-lg border transition-colors ${isOverflowPageActive || isPageMenuOpen ? 'border-accent-border bg-accent-surface text-accent-text' : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800'}`} title="More" aria-label="More" aria-haspopup="menu" aria-expanded={isPageMenuOpen}><MoreVertical className="h-4 w-4" /></button>
            {isPageMenuOpen && <div className="absolute right-0 top-11 z-[100] w-44 overflow-hidden rounded-lg border border-slate-200 bg-white p-1 shadow-xl" role="menu">{overflowPageTabs.map(tab => { const Icon = tab.icon; const isActive = tab.id === activePage; return <button key={tab.id} type="button" role="menuitem" onClick={() => { onPageSelect?.(tab.id); setIsPageMenuOpen(false) }} className={`flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-xs font-medium transition-colors ${isActive ? 'bg-accent-surface text-accent-text' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}><Icon className="h-3.5 w-3.5" />{tab.label}</button> })}<div className="my-1 border-t border-slate-100" /><button type="button" role="menuitem" onClick={() => { onSettingsClick?.(); setIsPageMenuOpen(false) }} className="flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"><Settings className="h-3.5 w-3.5" />Settings</button></div>}
          </div>

          {/* Window Controls */}
          <div className="ml-2 flex items-center gap-0.5 border-l border-slate-200 pl-2">
            <button
              onClick={handleMinimize}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              onClick={handleMaximize}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
            >
              <Square className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleClose}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default UnifiedHeader
