import { Calendar, CalendarPlus, Check, ChevronDown, CirclePlay, Filter, Folder, Link2, MoreVertical, PanelRightOpen, Pencil, Plus, RotateCcw, Square, Trash2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { formatDate, getTaskStatusBadge, isOverdue } from '../utils/helpers'
import Select from './ui/Select'

const statuses = [
  ['todo', 'To Do'],
  ['in_progress', 'In Progress'],
  ['waiting', 'Waiting'],
  ['completed', 'Completed']
]

function TaskActions({ task, isRunning, onEdit, onLinkPage, onDelete, onAddToToday, onStartActivity, onStopActivity, showQuick = true, showMenu = true }) {
  const [isOpen, setIsOpen] = useState(false)
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 })
  const ref = useRef(null)
  const menuButtonRef = useRef(null)
  const menuRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return undefined
    const handleClickOutside = event => {
      if (!ref.current?.contains(event.target) && !menuRef.current?.contains(event.target)) setIsOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isOpen])

  useLayoutEffect(() => {
    if (!isOpen) return undefined
    const updateMenuPosition = () => {
      const buttonRect = menuButtonRef.current?.getBoundingClientRect()
      if (!buttonRect) return
      const menuWidth = menuRef.current?.offsetWidth || 128
      const menuHeight = menuRef.current?.offsetHeight || 104
      const viewportPadding = 8
      const gap = 4
      const roomBelow = window.innerHeight - buttonRect.bottom
      const top = roomBelow >= menuHeight + gap
        ? buttonRect.bottom + gap
        : Math.max(viewportPadding, buttonRect.top - menuHeight - gap)
      const left = Math.min(
        window.innerWidth - menuWidth - viewportPadding,
        Math.max(viewportPadding, buttonRect.right - menuWidth)
      )
      setMenuPosition({ top, left })
    }

    updateMenuPosition()
    window.addEventListener('resize', updateMenuPosition)
    window.addEventListener('scroll', updateMenuPosition, true)
    return () => {
      window.removeEventListener('resize', updateMenuPosition)
      window.removeEventListener('scroll', updateMenuPosition, true)
    }
  }, [isOpen])

  return (
    <div ref={ref} data-list-actions className={`relative flex flex-none items-center justify-end gap-1 ${showQuick ? 'ml-auto' : ''}`}>
      {showQuick && <div className="pointer-events-none flex items-center gap-1 opacity-0 transition-opacity duration-200 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
        {isRunning ? (
          <button type="button" onClick={onStopActivity} className="relative grid h-7 w-7 place-items-center rounded-xl bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100" title="Stop time tracking" aria-label="Stop time tracking">
            <Square className="h-3.5 w-3.5" />
            <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
          </button>
        ) : (
          <button type="button" onClick={() => onStartActivity(task)} className="grid h-7 w-7 place-items-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900" title="Start time tracking" aria-label="Start time tracking">
            <CirclePlay className="h-4 w-4" />
          </button>
        )}
        <button type="button" onClick={() => onAddToToday(task)} className="grid h-7 w-7 place-items-center rounded-xl text-slate-500 transition-colors hover:bg-sky-50 hover:text-sky-700" title="Add to today" aria-label="Add to today">
          <CalendarPlus className="h-4 w-4" />
        </button>
      </div>}
      {showMenu && <div className="relative">
        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`grid h-7 w-7 place-items-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 ${isOpen ? 'bg-slate-100 text-slate-700' : ''}`}
          title="More task actions"
          aria-label="More task actions"
          aria-expanded={isOpen}
        >
          <MoreVertical className="h-4 w-4" />
        </button>
        {isOpen && createPortal(
          <div ref={menuRef} data-list-actions className="fixed z-[100] w-32 rounded-lg border border-slate-200 bg-white p-1 shadow-lg" style={menuPosition} onClick={() => setIsOpen(false)}>
            <button type="button" onClick={() => onEdit(task)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100">
              <Pencil className="h-3.5 w-3.5" />
              Edit task
            </button>
            {onLinkPage && <button type="button" onClick={() => onLinkPage(task)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-accent-surface hover:text-accent-text">
              <Link2 className="h-3.5 w-3.5" />
              Link page
            </button>}
            <button type="button" onClick={() => onDelete(task.id)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs font-medium text-red-600 hover:bg-red-50">
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>,
          document.body
        )}
      </div>}
    </div>
  )
}

export function QuickAddRow({ onQuickAddTask, onOpenPanel, projects = [], embedded = false }) {
  const [title, setTitle] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [quickDate, setQuickDate] = useState('today')
  const [quickPriority, setQuickPriority] = useState('medium')
  const [quickProject, setQuickProject] = useState('')

  const scheduledDateFor = value => {
    const date = new Date()
    if (value === 'tomorrow') date.setDate(date.getDate() + 1)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  }

  const submit = async () => {
    const nextTitle = title.trim()
    if (!nextTitle || saving) return
    setSaving(true)
    setError('')
    try {
      const response = await onQuickAddTask('todo', nextTitle, embedded
        ? { priority: quickPriority, scheduled_date: scheduledDateFor(quickDate), project_id: quickProject ? Number(quickProject) : null, focusAfterCreate: false }
        : { priority: 'medium', focusAfterCreate: false })
      if (response?.success) setTitle('')
      else setError(response?.error || 'Could not add task')
    } catch (submitError) {
      setError(submitError?.message || 'Could not add task')
    } finally {
      setSaving(false)
    }
  }

  if (embedded) return (
    <div className="relative z-20 w-full flex-none bg-transparent">
      <div className="rounded-xl bg-white p-2.5 shadow-sm ring-1 ring-inset ring-slate-200/80 transition-shadow hover:shadow-md dark:bg-slate-900 dark:ring-slate-700">
        <div className="flex h-10 items-center gap-2">
          <input type="text" value={title} onChange={event => setTitle(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); submit() } }} placeholder="Add a new task…" className="min-w-0 flex-1 bg-transparent px-2.5 text-sm font-semibold text-slate-800 outline-none placeholder:font-medium placeholder:text-slate-400" disabled={saving} aria-label="New task title" />
          <span className="hidden text-[10px] font-medium text-slate-400 xl:inline">Enter to add</span>
          <button type="button" onClick={() => onOpenPanel?.({ title, status: 'todo', priority: quickPriority, scheduled_date: scheduledDateFor(quickDate), project_id: quickProject ? Number(quickProject) : null })} className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-white text-accent-text shadow-sm transition-colors hover:bg-accent-surface-hover" title="Open full task panel" aria-label="Open full task panel"><PanelRightOpen className="h-5 w-5" /></button>
        </div>
        <div className="mt-2 flex min-h-8 flex-wrap items-center gap-2">
          <div className="flex items-center gap-1" aria-label="Schedule date">
            {['today', 'tomorrow'].map(value => <button key={value} type="button" onClick={() => setQuickDate(value)} className={`h-7 rounded-xl px-2.5 text-[11px] font-semibold capitalize transition-colors ${quickDate === value ? 'bg-white text-accent-text shadow-sm ring-1 ring-inset ring-accent-border/60' : 'text-slate-500 hover:bg-white/60 hover:text-slate-700'}`}>{value}</button>)}
          </div>
          <span className="h-5 w-px bg-accent-border/70" />
          <div className="flex min-w-0 items-center gap-1" aria-label="Priority">
            {[['high', 'bg-rose-500'], ['medium', 'bg-amber-400'], ['low', 'bg-emerald-500']].map(([value, dot]) => <button key={value} type="button" onClick={() => setQuickPriority(value)} className={`inline-flex h-7 items-center gap-1.5 rounded-xl px-2 text-[11px] font-semibold capitalize transition-colors ${quickPriority === value ? 'bg-white text-slate-700 shadow-sm ring-1 ring-inset ring-accent-border/60' : 'text-slate-500 hover:bg-white/60'}`}><span className={`h-1.5 w-1.5 rounded-full ${dot}`} />{value}</button>)}
          </div>
          <span className="h-5 w-px bg-accent-border/70" />
          <div className="flex min-w-0 max-w-full flex-auto items-center gap-2">
            <Select
              value={quickProject}
              onChange={value => setQuickProject(String(value))}
              options={[{ value: '', label: 'No project' }, ...projects.map(project => ({ value: String(project.id), label: project.title }))]}
              ariaLabel="Project"
              leadingIcon={<Folder className="h-3.5 w-3.5 flex-none text-accent-text" aria-hidden="true" />}
              className="w-56 min-w-0"
              triggerClassName="!h-7 !rounded-xl border-accent-border/60 text-[11px] font-semibold shadow-sm hover:bg-accent-surface"
              menuClassName="w-full rounded-xl"
            />
            <button type="button" onClick={submit} disabled={!title.trim() || saving} className="ml-auto h-7 min-w-28 flex-none whitespace-nowrap rounded-xl bg-accent-solid px-4 text-[11px] font-semibold text-accent-foreground shadow-sm transition-colors hover:bg-accent-solid-hover disabled:opacity-40">
              {saving ? 'Adding…' : 'Add Task'}
            </button>
          </div>
        </div>
        {error && <p className="mt-1 text-[11px] font-medium text-red-600">{error}</p>}
      </div>
    </div>
  )

  return (
    <div className={`relative z-20 w-full flex-none px-3 ${embedded ? 'bg-transparent' : 'border-b border-slate-200 bg-white py-3'}`}>
      <div className={`flex items-center gap-2 ${embedded ? 'rounded-xl bg-accent-surface/45 p-2 shadow-sm ring-1 ring-inset ring-accent-border/60 transition-all hover:bg-accent-surface hover:shadow-md hover:ring-accent-border' : ''}`}>
        <span className={`grid h-7 w-7 flex-none place-items-center rounded-xl shadow-sm ${embedded ? 'bg-accent-solid text-accent-foreground' : 'border border-slate-200 bg-white text-accent-text'}`}><Plus className="h-4 w-4" /></span>
        <input
          type="text"
          value={title}
          onChange={event => setTitle(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault()
              submit()
            }
          }}
          placeholder="Add a new task…"
          className={`min-w-0 flex-1 text-xs font-medium text-slate-800 outline-none placeholder:text-slate-400 ${embedded ? 'bg-transparent' : 'bg-white'}`}
          disabled={saving}
          aria-label="New task title"
        />
        <button type="button" onClick={submit} disabled={!title.trim() || saving} className={`h-8 flex-none px-4 text-xs font-semibold shadow-sm transition-colors disabled:opacity-40 ${embedded ? 'rounded-xl bg-accent-solid text-accent-foreground hover:bg-accent-solid-hover' : 'rounded-full border border-slate-200 bg-white text-accent-text hover:border-accent-border'}`}>{saving ? 'Adding…' : 'Add'}</button>
      </div>
      {error && <p className="mt-1 pl-9 text-xs font-medium text-red-600">{error}</p>}
    </div>
  )
}

function TaskListView({ tasks, projects, groupBy = 'none', onUpdateTask, onEdit, onLinkPage, onDelete, onAddToToday, onStartActivity, onStopActivity, runningActivity, hasActiveFilters = false, onClearFilters, onQuickAddTask, onOpenTaskPanel }) {
  const taskScrollRef = useRef(null)
  const taskContentRef = useRef(null)
  const [canScrollDown, setCanScrollDown] = useState(false)
  const orderedTasks = tasks

  useLayoutEffect(() => {
    const scroller = taskScrollRef.current
    const update = () => setCanScrollDown(scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop > 2)
    const observer = new ResizeObserver(update)
    observer.observe(scroller)
    observer.observe(taskContentRef.current)
    scroller.addEventListener('scroll', update, { passive: true })
    update()
    return () => {
      observer.disconnect()
      scroller.removeEventListener('scroll', update)
    }
  }, [])

  const scrollToMoreTasks = () => {
    const scroller = taskScrollRef.current
    scroller.scrollBy({
      top: scroller.clientHeight * 0.8,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    })
  }

  const toLocalDateKey = (date = new Date()) => {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  const today = new Date()
  const tomorrow = new Date(today)
  tomorrow.setDate(today.getDate() + 1)
  const todayKey = toLocalDateKey(today)
  const tomorrowKey = toLocalDateKey(tomorrow)
  const groupDefinitions = groupBy === 'date'
    ? [
        ['overdue', 'Overdue', 'text-red-600'],
        ['today', 'Today', 'text-teal-700'],
        ['tomorrow', 'Tomorrow', 'text-sky-700'],
        ['upcoming', 'Upcoming', 'text-slate-800'],
        ['no_date', 'No date', 'text-slate-700']
      ]
    : groupBy === 'priority'
    ? [['high', 'High priority', 'text-red-600'], ['medium', 'Medium priority', 'text-amber-700'], ['low', 'Low priority', 'text-emerald-700'], ['none', 'No priority', 'text-slate-600']]
    : groupBy === 'status'
    ? [['todo', 'To Do', 'text-blue-700'], ['in_progress', 'In Progress', 'text-amber-700'], ['waiting', 'Waiting', 'text-violet-700'], ['completed', 'Completed', 'text-emerald-700']]
    : groupBy === 'project'
    ? [...(projects || []).map(project => [String(project.id), project.title, 'text-slate-800']), ['none', 'No project', 'text-slate-600']]
    : []

  const getGroupKey = task => {
    if (groupBy === 'date') {
      const dateKey = task.scheduled_date ? String(task.scheduled_date).slice(0, 10) : ''
      if (!dateKey) return 'no_date'
      if (dateKey < todayKey) return 'overdue'
      if (dateKey === todayKey) return 'today'
      if (dateKey === tomorrowKey) return 'tomorrow'
      return 'upcoming'
    }
    if (groupBy === 'priority') return task.priority || 'none'
    if (groupBy === 'status') return task.status || 'todo'
    if (groupBy === 'project') return task.project_id == null ? 'none' : String(task.project_id)
    return 'all'
  }

  const taskGroups = groupBy === 'none'
    ? [{ key: 'all', label: null, tone: '', tasks: orderedTasks }]
    : groupDefinitions
        .map(([key, label, tone]) => ({ key, label, tone, tasks: orderedTasks.filter(task => getGroupKey(task) === key) }))
        .filter(group => group.tasks.length > 0)

  const updateField = (task, field, value) => {
    if (value !== task[field]) onUpdateTask({ ...task, [field]: value })
  }

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden bg-slate-50 p-3 dark:bg-slate-950">
      {orderedTasks.length > 0 && (
        <div className="relative z-30 min-w-0 flex-none">
          <QuickAddRow onQuickAddTask={onQuickAddTask} onOpenPanel={onOpenTaskPanel} projects={projects} embedded />
        </div>
      )}
      <div ref={taskScrollRef} role="region" aria-label="Task list" tabIndex={0} className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-y-contain no-scrollbar focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-focus">
        <div ref={taskContentRef} className="flex min-w-0 flex-col gap-3">
          {orderedTasks.length > 0 && taskGroups.map(group => (
            <section key={group.key} className="flex-none overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-700/70 dark:bg-slate-900/90">
              {group.label && <div className="flex h-11 items-center gap-2 px-4"><h3 className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-slate-500"><span className={`h-1.5 w-1.5 flex-none rounded-full ${group.tone}`} style={{ backgroundColor: 'currentColor' }} /><span className="truncate">{group.label}</span></h3><span className="text-[11px] font-medium tabular-nums text-slate-400">{group.tasks.length}</span></div>}
              <div className={`space-y-1 overflow-visible px-2 pb-2 ${group.label ? '' : 'pt-2'}`}>
                {group.tasks.map(task => {
                  const isRunning = runningActivity?.reference_id === task.id && runningActivity?.reference_type === 'task'
                  const overdue = task.scheduled_date && isOverdue(task.scheduled_date) && task.status !== 'completed'
                  const projectTitle = projects?.find(project => String(project.id) === String(task.project_id))?.title || 'No project'
                  return (
                    <div
                      key={task.id}
                      onClick={event => { if (!event.target.closest('[data-list-actions]')) onEdit?.(task) }}
                      className={`group flex min-h-11 min-w-0 cursor-pointer items-center gap-3 rounded-xl px-3 py-1 transition-colors ${isRunning ? 'bg-emerald-50/70 ring-1 ring-inset ring-emerald-200' : 'hover:bg-accent-surface/45 hover:ring-1 hover:ring-inset hover:ring-accent-border/60'}`}
                    >
                      <span data-list-actions className="relative h-4 w-4 flex-none">
                        <input type="checkbox" checked={task.status === 'completed'} onChange={() => updateField(task, 'status', task.status === 'completed' ? 'todo' : 'completed')} className="peer absolute inset-0 h-4 w-4 cursor-pointer appearance-none rounded-full border border-slate-300 bg-white transition-colors checked:border-accent-solid checked:bg-accent-solid focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus" aria-label={task.status === 'completed' ? `Mark ${task.title} incomplete` : `Mark ${task.title} complete`} />
                        <Check className="pointer-events-none absolute left-0.5 top-0.5 hidden h-3 w-3 text-white peer-checked:block" strokeWidth={3} />
                      </span>

                      <button type="button" onClick={event => { event.stopPropagation(); onEdit?.(task) }} className={`min-w-0 flex-1 truncate text-left text-sm font-semibold hover:text-accent-text ${task.status === 'completed' ? 'text-slate-400 line-through' : 'text-slate-800 dark:text-slate-100'}`} title={task.title}>
                        {task.title}
                      </button>

                      <div className="flex min-w-0 max-w-[65%] items-center">
                        <div className="flex min-w-0 items-center gap-1.5 whitespace-nowrap">
                          <span className={`h-1.5 w-1.5 flex-none rounded-full ${task.priority === 'high' ? 'bg-rose-500' : task.priority === 'low' ? 'bg-emerald-500' : 'bg-amber-400'}`} title={`${task.priority || 'Medium'} priority`} />
                          {groupBy !== 'status' && (
                            <span className={`min-w-0 truncate rounded-full px-1.5 py-px text-[10px] font-semibold ${getTaskStatusBadge(task.status)}`}>
                              {statuses.find(([value]) => value === task.status)?.[1] || task.status}
                            </span>
                          )}
                          {groupBy !== 'project' && (
                            <span className="min-w-0 max-w-[180px] truncate rounded-full bg-accent-surface px-1.5 py-px text-[10px] font-medium text-accent-text" title={projectTitle}>
                              {projectTitle}
                            </span>
                          )}
                          <span className={`inline-flex min-w-0 items-center gap-1 rounded-full px-1.5 py-px text-[10px] font-medium ${overdue ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300'}`}>
                            <Calendar className="h-3 w-3 flex-none" />
                            <span className="truncate">{task.scheduled_date ? formatDate(task.scheduled_date) : 'No date'}</span>
                          </span>
                          {(task.is_recurring === 1 || task.is_recurring === true) && (
                            <span className="inline-flex min-w-0 items-center gap-1 rounded-full bg-slate-100 px-1.5 py-px text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                              <RotateCcw className="h-3 w-3 flex-none" />
                              <span className="truncate">{task.recurrence_type === 'daily' ? 'Daily' : task.recurrence_type === 'weekly' ? 'Weekly' : task.recurrence_type === 'bi_weekly' ? 'Bi-weekly' : task.recurrence_type === 'weekdays_only' ? 'Weekdays' : task.recurrence_type === 'monthly' ? 'Monthly' : 'Recurring'}</span>
                            </span>
                          )}
                        </div>

                        <div data-list-actions className="w-max max-w-0 flex-none overflow-hidden transition-[max-width] duration-300 ease-in-out group-hover:max-w-28 group-focus-within:max-w-28 motion-reduce:transition-none">
                            <div className="flex w-max translate-x-1.5 items-center gap-1 py-1 pl-3 pr-1 opacity-0 transition-[transform,opacity] duration-200 ease-out group-hover:translate-x-0 group-hover:opacity-100 group-hover:delay-75 group-focus-within:translate-x-0 group-focus-within:opacity-100 motion-reduce:transform-none motion-reduce:transition-none">
                              <button type="button" onClick={() => onAddToToday?.(task)} className="grid h-7 w-7 place-items-center rounded-xl bg-slate-100 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-800" title="Add to today" aria-label={`Add ${task.title} to today`}><CalendarPlus className="h-4 w-4" /></button>
                              <button type="button" onClick={() => isRunning ? onStopActivity?.() : onStartActivity?.(task)} className={`grid h-7 w-7 place-items-center rounded-xl transition-colors ${isRunning ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' : 'bg-accent-solid text-accent-foreground hover:bg-accent-solid-hover'}`} title={isRunning ? 'Stop time tracking' : 'Start time tracking'} aria-label={`${isRunning ? 'Stop' : 'Start'} time tracking for ${task.title}`}>{isRunning ? <Square className="h-3.5 w-3.5" /> : <CirclePlay className="h-4 w-4" />}</button>
                              <TaskActions task={task} isRunning={isRunning} onEdit={onEdit} onLinkPage={onLinkPage} onDelete={onDelete} onAddToToday={onAddToToday} onStartActivity={onStartActivity} onStopActivity={onStopActivity} showQuick={false} />
                            </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
      {orderedTasks.length === 0 && (
        <div className="flex min-h-40 items-center justify-center px-4 py-8 text-center">
          <div>
            <div className="mx-auto grid h-9 w-9 place-items-center rounded-full border border-slate-200 bg-white text-slate-400 shadow-sm">
              <Filter className="h-4 w-4" />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-700">
              {hasActiveFilters ? 'No tasks match these filters' : 'No tasks to show'}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {hasActiveFilters ? 'Try changing or clearing the active filters.' : 'Completed tasks may be hidden.'}
            </p>
            {hasActiveFilters && onClearFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="mt-3 inline-flex h-8 items-center rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      )}
        </div>
      </div>
      {canScrollDown && (
        <button type="button" onClick={scrollToMoreTasks} title="Scroll down" aria-label="Scroll to more tasks" className="absolute bottom-5 left-1/2 z-20 grid h-7 w-7 -translate-x-1/2 place-items-center rounded-full bg-accent-surface text-accent-text shadow-md ring-1 ring-inset ring-accent-border transition-colors hover:bg-accent-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-focus">
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

export default TaskListView
