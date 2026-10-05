import { Calendar, CalendarPlus, Check, CirclePlay, Filter, Link2, MoreVertical, Pencil, Plus, RotateCcw, Square, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { formatDate, getTaskStatusBadge, isOverdue } from '../utils/helpers'
import useClickOutside from '../hooks/useClickOutside'

const statuses = [
  ['todo', 'To Do'],
  ['in_progress', 'In Progress'],
  ['waiting', 'Waiting'],
  ['completed', 'Completed']
]

function TaskActions({ task, isRunning, onEdit, onLinkPage, onDelete, onAddToToday, onStartActivity, onStopActivity, showQuick = true, showMenu = true }) {
  const { ref, isOpen, setIsOpen } = useClickOutside()

  return (
    <div ref={ref} data-list-actions className={`relative flex flex-none items-center justify-end gap-1 ${showQuick ? 'ml-auto' : ''}`}>
      {showQuick && <div className="pointer-events-none flex items-center gap-1 opacity-0 transition-opacity duration-200 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
        {isRunning ? (
          <button type="button" onClick={onStopActivity} className="relative grid h-7 w-7 place-items-center rounded-md bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100" title="Stop time tracking" aria-label="Stop time tracking">
            <Square className="h-3.5 w-3.5" />
            <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
          </button>
        ) : (
          <button type="button" onClick={() => onStartActivity(task)} className="grid h-7 w-7 place-items-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900" title="Start time tracking" aria-label="Start time tracking">
            <CirclePlay className="h-4 w-4" />
          </button>
        )}
        <button type="button" onClick={() => onAddToToday(task)} className="grid h-7 w-7 place-items-center rounded-md text-slate-500 transition-colors hover:bg-sky-50 hover:text-sky-700" title="Add to today" aria-label="Add to today">
          <CalendarPlus className="h-4 w-4" />
        </button>
      </div>}
      {showMenu && <div className="relative">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`grid h-7 w-7 place-items-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 ${isOpen ? 'bg-slate-100 text-slate-700' : ''}`}
          title="More task actions"
          aria-label="More task actions"
          aria-expanded={isOpen}
        >
          <MoreVertical className="h-4 w-4" />
        </button>
        {isOpen && (
          <div className="absolute right-0 top-8 z-50 w-32 rounded-lg border border-slate-200 bg-white p-1 shadow-lg" onClick={() => setIsOpen(false)}>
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
          </div>
        )}
      </div>}
    </div>
  )
}

export function QuickAddRow({ onQuickAddTask, embedded = false }) {
  const [title, setTitle] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const submit = async () => {
    const nextTitle = title.trim()
    if (!nextTitle || saving) return
    setSaving(true)
    setError('')
    const response = await onQuickAddTask('todo', nextTitle, { priority: 'medium', focusAfterCreate: false })
    setSaving(false)
    if (response?.success) {
      setTitle('')
    } else {
      setError(response?.error || 'Could not add task')
    }
  }

  return (
    <div className={`relative z-20 w-full flex-none bg-white px-3 ${embedded ? '' : 'border-b border-slate-200 py-3'}`}>
      <div className="flex items-center gap-2">
        <span className="grid h-7 w-7 flex-none place-items-center rounded-full border border-slate-200 bg-white text-accent-text shadow-sm"><Plus className="h-4 w-4" /></span>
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
          className="min-w-0 flex-1 bg-white text-xs font-medium text-slate-800 outline-none placeholder:text-slate-400"
          disabled={saving}
          aria-label="New task title"
        />
        <button type="button" onClick={submit} disabled={!title.trim() || saving} className="h-8 flex-none rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-accent-text shadow-sm transition-colors hover:border-accent-border hover:bg-white disabled:opacity-40">{saving ? 'Adding…' : 'Add'}</button>
      </div>
      {error && <p className="mt-1 pl-9 text-xs font-medium text-red-600">{error}</p>}
    </div>
  )
}

function TaskListView({ tasks, projects, groupBy = 'none', onUpdateTask, onEdit, onLinkPage, onDelete, onAddToToday, onStartActivity, onStopActivity, runningActivity, hasActiveFilters = false, onClearFilters, onQuickAddTask }) {
  const [editingTaskId, setEditingTaskId] = useState(null)
  const [titleDraft, setTitleDraft] = useState('')

  const orderedTasks = tasks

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
        ['today', `Today · ${today.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`, 'text-teal-700'],
        ['tomorrow', `Tomorrow · ${tomorrow.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`, 'text-sky-700'],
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

  const beginTitleEdit = (task) => {
    setEditingTaskId(task.id)
    setTitleDraft(task.title || '')
  }

  const saveTitle = (task) => {
    const nextTitle = titleDraft.trim()
    setEditingTaskId(null)
    if (nextTitle && nextTitle !== task.title) updateField(task, 'title', nextTitle)
    setTitleDraft('')
  }

  const cancelTitleEdit = () => {
    setEditingTaskId(null)
    setTitleDraft('')
  }

  return (
    <div className="min-h-0 min-w-0 flex flex-1 overflow-x-auto overflow-y-hidden bg-white">
      <div className="flex h-full w-full min-w-[760px] flex-col overflow-hidden bg-white">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain no-scrollbar">
        {taskGroups.map(group => (
          <section key={group.key} className={group.label ? 'mb-3 pt-3 last:mb-0' : ''}>
            {group.label && (
              <div className="mb-1.5 flex items-center gap-2 px-3">
                <h3 className={`text-xs font-bold ${group.tone}`}>{group.label}</h3>
                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-500">{String(group.tasks.length).padStart(2, '0')}</span>
              </div>
            )}
            <div className="overflow-visible bg-white">
            {group.tasks.map(task => {
          const isRunning = runningActivity?.reference_id === task.id && runningActivity?.reference_type === 'task'
          const overdue = task.scheduled_date && isOverdue(task.scheduled_date) && task.status !== 'completed'
          return (
            <div
              key={task.id}
              onClick={event => {
                if (event.target.closest('[data-list-title], [data-list-actions]')) return
                onEdit?.(task)
              }}
              className="group flex min-h-10 cursor-pointer items-center gap-2 border-b border-slate-200 bg-white px-3 py-1.5 transition-colors duration-200 last:border-b-0 hover:bg-slate-50/80"
            >
              <span data-list-actions className="relative h-4 w-4 flex-none">
                <input
                  type="checkbox"
                  checked={task.status === 'completed'}
                  onChange={() => updateField(task, 'status', task.status === 'completed' ? 'todo' : 'completed')}
                  className={`peer absolute inset-0 h-4 w-4 cursor-pointer appearance-none rounded-full border-2 bg-white shadow-sm transition-all checked:border-slate-800 checked:bg-slate-800 hover:shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-1 ${task.priority === 'high' ? 'border-red-500 hover:border-red-600' : task.priority === 'low' ? 'border-emerald-500 hover:border-emerald-600' : 'border-amber-500 hover:border-amber-600'}`}
                  aria-label={task.status === 'completed' ? `Mark ${task.title} incomplete` : `Mark ${task.title} complete`}
                  title={`${task.priority || 'Medium'} priority`}
                />
                <Check className="pointer-events-none absolute left-[3px] top-[3px] hidden h-2.5 w-2.5 text-white peer-checked:block" strokeWidth={3} />
              </span>

              <div data-list-title className="flex min-w-[180px] flex-1 items-center">
                {editingTaskId === task.id ? (
                  <input
                    type="text"
                    value={titleDraft}
                    onChange={event => setTitleDraft(event.target.value)}
                    onBlur={() => saveTitle(task)}
                    onKeyDown={event => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        event.currentTarget.blur()
                      } else if (event.key === 'Escape') {
                        event.preventDefault()
                        cancelTitleEdit()
                      }
                    }}
                    className="min-w-0 w-full rounded-md border border-sky-300 bg-white px-1.5 py-0.5 text-xs font-semibold leading-5 text-slate-900 outline-none ring-2 ring-sky-100"
                    aria-label={`Edit title for ${task.title}`}
                    autoFocus
                  />
                ) : (
                  <button type="button" onClick={() => beginTitleEdit(task)} className={`min-w-0 w-full truncate px-0.5 text-left text-xs font-semibold ${task.status === 'completed' ? 'text-slate-400 line-through' : 'text-slate-800'}`} title={task.title}>
                    {task.title}
                  </button>
                )}
              </div>

              <TaskActions task={task} isRunning={isRunning} onEdit={onEdit} onLinkPage={onLinkPage} onDelete={onDelete} onAddToToday={onAddToToday} onStartActivity={onStartActivity} onStopActivity={onStopActivity} showMenu={false} />

              <div className="flex min-w-0 flex-none flex-nowrap items-center gap-2 overflow-hidden">
                <span className={`inline-flex h-5 flex-none items-center rounded-full border px-2 text-[10px] font-semibold leading-none ${getTaskStatusBadge(task.status)}`}>
                  {statuses.find(([value]) => value === task.status)?.[1] || task.status}
                </span>
                <span className={`inline-flex h-5 min-w-0 max-w-[150px] flex-none items-center gap-1 rounded-full border px-2 text-[10px] font-semibold ${overdue ? 'border-red-200 bg-red-50 text-red-700' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{task.scheduled_date ? formatDate(task.scheduled_date) : 'No date'}</span>
                </span>
                <div className="inline-flex h-5 min-w-0 max-w-[140px] flex-none items-center rounded-full border border-slate-200 bg-slate-50 px-2 text-slate-600">
                  <span className="max-w-[116px] truncate text-[10px] font-semibold leading-none">{projects?.find(project => String(project.id) === String(task.project_id))?.title || 'No project'}</span>
                </div>
                {(task.is_recurring === 1 || task.is_recurring === true) && (
                  <span className="inline-flex h-6 flex-none items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-600">
                    <RotateCcw className="h-3.5 w-3.5" />
                    {task.recurrence_type === 'daily' ? 'Daily' : task.recurrence_type === 'weekly' ? 'Weekly' : task.recurrence_type === 'bi_weekly' ? 'Bi-weekly' : task.recurrence_type === 'weekdays_only' ? 'Weekdays' : task.recurrence_type === 'monthly' ? 'Monthly' : 'Recurring'}
                  </span>
                )}
              </div>

              <TaskActions task={task} isRunning={isRunning} onEdit={onEdit} onLinkPage={onLinkPage} onDelete={onDelete} onAddToToday={onAddToToday} onStartActivity={onStartActivity} onStopActivity={onStopActivity} showQuick={false} />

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
    </div>
  )
}

export default TaskListView
