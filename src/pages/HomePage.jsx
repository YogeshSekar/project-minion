import React, { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, BriefcaseBusiness, Calendar, CalendarDays, Check, CheckCircle2, CirclePlay, Clock3, FileText, FolderKanban, Inbox, Pin, RefreshCw, Sparkles, Square, Sun, Target, X } from 'lucide-react'
import { startActivity, stopCurrentActivity } from '../services/activityService'
import { getActivities, getAllMeetings, getOutlookMeetings, getRunningActivity } from '../services/api'
import { cacheOutlookMeetings } from '../services/notificationService'
import useTasks from '../hooks/useTasks'
import useProjects from '../hooks/useProjects'
import usePages from '../hooks/usePages'
import { calculateProjectStats, calculateTimeStats, formatDate, isOverdue } from '../utils/helpers'

const localDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const dateOnly = value => value ? String(value).slice(0, 10) : ''
const timestampLocalDate = value => {
  if (!value) return ''
  const text = String(value)
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text) ? `${text.replace(' ', 'T')}Z` : text
  const date = new Date(normalized)
  return Number.isNaN(date.getTime()) ? dateOnly(text) : localDate(date)
}
const taskStatusLabel = { todo: 'To Do', in_progress: 'In Progress', waiting: 'Waiting', completed: 'Completed' }
const nextFocusStorageKey = 'home.nextFocusTaskId'

function SectionHeading({ icon: Icon, title, id, count, children }) {
  return (
    <div className="flex h-12 flex-none items-center justify-between gap-2 px-4">
      <div className="flex min-w-0 items-center gap-2">
        <Icon className="h-4 w-4 flex-none text-accent-text" aria-hidden="true" />
        <h2 id={id} className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</h2>
        {count !== undefined && (
          <span className="flex-none rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{count}</span>
        )}
      </div>
      {children && <div className="flex flex-none items-center gap-1">{children}</div>}
    </div>
  )
}

function HomePage({ openTaskModal, taskRefreshTrigger = 0, onActivityStarted, onActivityStopped, runningActivity: propRunningActivity, onOpenPage, onOpenPages, onOpenTasks, onOpenMeetings }) {
  const { tasks, loading: tasksLoading, error: tasksError, updateTask, loadTasks } = useTasks()
  const { projects } = useProjects()
  const { pages, loading: pagesLoading, error: pagesError } = usePages()
  const [localRunningActivity, setLocalRunningActivity] = useState(null)
  const [focusActivities, setFocusActivities] = useState([])
  const runningActivity = propRunningActivity !== undefined ? propRunningActivity : localRunningActivity
  const [pinnedPageIds, setPinnedPageIds] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('home.pinnedPageIds') || 'null')
      if (Array.isArray(saved)) return [...new Set(saved.map(String))].slice(0, 5)
    } catch { /* Fall back to the previous single-page preference. */ }
    const previousPin = localStorage.getItem('home.pinnedPageId')
    return previousPin ? [previousPin] : []
  })
  const [meetings, setMeetings] = useState([])
  const [meetingsLoading, setMeetingsLoading] = useState(true)
  const [meetingsError, setMeetingsError] = useState('')
  const [meetingsReloadKey, setMeetingsReloadKey] = useState(0)
  const [now, setNow] = useState(() => new Date())
  const [homeTaskFilter, setHomeTaskFilter] = useState('today')
  const [nextFocusTaskId, setNextFocusTaskId] = useState(() => localStorage.getItem(nextFocusStorageKey))
  const nextFocusTask = tasks.find(task => String(task.id) === nextFocusTaskId && task.status !== 'completed')

  useEffect(() => { loadTasks() }, [loadTasks, taskRefreshTrigger])
  useEffect(() => {
    if (nextFocusTaskId === null) localStorage.removeItem(nextFocusStorageKey)
    else localStorage.setItem(nextFocusStorageKey, nextFocusTaskId)
  }, [nextFocusTaskId])
  useEffect(() => {
    if (nextFocusTaskId !== null && !nextFocusTask && !tasksLoading && !tasksError) {
      setNextFocusTaskId(null)
    }
  }, [nextFocusTaskId, nextFocusTask, tasksLoading, tasksError])
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => { localStorage.setItem('home.pinnedPageIds', JSON.stringify(pinnedPageIds)) }, [pinnedPageIds])
  useEffect(() => {
    if (pagesLoading) return
    setPinnedPageIds(current => {
      const valid = current.filter(id => pages.some(page => String(page.id) === id))
      return valid.length === current.length ? current : valid
    })
  }, [pages, pagesLoading])
  useEffect(() => {
    if (propRunningActivity !== undefined) return
    getRunningActivity().then(response => { if (response.success) setLocalRunningActivity(response.data || null) })
  }, [propRunningActivity])
  useEffect(() => {
    getActivities().then(response => { if (response.success) setFocusActivities(response.data || []) })
  }, [runningActivity?.id, runningActivity?.status, taskRefreshTrigger])
  useEffect(() => {
    let cancelled = false
    // Let the first frame paint before starting Outlook. The Rust command also
    // runs on a blocking worker, so Outlook/COM cannot stall Tauri's UI thread.
    const timer = window.setTimeout(async () => {
      setMeetingsLoading(true)
      setMeetingsError('')
      const today = localDate(new Date())
      try {
        const [outlook, saved] = await Promise.all([
          getOutlookMeetings(today),
          getAllMeetings().catch(() => null)
        ])
        if (cancelled) return
        const savedByOutlookId = new Map((saved?.data || [])
          .filter(meeting => meeting.outlook_id)
          .map(meeting => [meeting.outlook_id, meeting]))
        const rows = (Array.isArray(outlook) ? outlook : [])
          .filter(meeting => meeting.start && new Date(meeting.end || meeting.start).getTime() >= Date.now())
          .map(meeting => ({ ...meeting, project_id: savedByOutlookId.get(meeting.entry_id)?.project_id ?? null }))
          .sort((a, b) => new Date(a.start) - new Date(b.start))
        cacheOutlookMeetings(today, rows)
        setMeetings(rows)
      } catch (error) {
        if (!cancelled) setMeetingsError(error?.message || 'Could not load Outlook meetings')
      } finally {
        if (!cancelled) setMeetingsLoading(false)
      }
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [meetingsReloadKey])
  const today = localDate(now)
  const happeningNowMeeting = meetings.find(meeting => new Date(meeting.start) <= now && new Date(meeting.end || meeting.start) >= now) || null
  const nextMeeting = meetings.find(meeting => new Date(meeting.start) > now) || null
  const additionalMeetings = meetings.filter(meeting => meeting !== happeningNowMeeting && meeting !== nextMeeting).slice(0, 3)
  const overdueTasks = tasks.filter(task => task.status !== 'completed' && dateOnly(task.scheduled_date) && dateOnly(task.scheduled_date) < today).sort((a, b) => dateOnly(a.scheduled_date).localeCompare(dateOnly(b.scheduled_date)))
  const todayTasks = tasks.filter(task => task.status !== 'completed' && dateOnly(task.scheduled_date) === today)
  const defaultAttentionGroups = [
    ['Overdue', overdueTasks, 'text-rose-600'],
    ['High priority', todayTasks.filter(task => task.priority === 'high'), 'text-red-600'],
    ['Medium priority', todayTasks.filter(task => task.priority === 'medium' || !task.priority), 'text-amber-700'],
    ['Low priority', todayTasks.filter(task => task.priority === 'low'), 'text-emerald-700']
  ].map(([title, list, color]) => [title, list.filter(task => task !== nextFocusTask), color])
  const upcomingTasks = tasks.filter(task => task.status !== 'completed' && dateOnly(task.scheduled_date || task.due_date) > today)
  const unscheduledTasks = tasks.filter(task => task.status !== 'completed' && !dateOnly(task.scheduled_date || task.due_date))
  const completedTodayTasks = tasks.filter(task => task.status === 'completed' && timestampLocalDate(task.completed_at || task.updated_at) === today)
  const highPriorityTasks = tasks.filter(task => task.status !== 'completed' && task.priority === 'high')
  const selectedProjectId = homeTaskFilter.startsWith('project:') ? homeTaskFilter.slice(8) : null
  const selectedProject = selectedProjectId ? projects.find(project => String(project.id) === selectedProjectId) : null
  const filteredProjectTasks = selectedProjectId ? tasks.filter(task => task.status !== 'completed' && String(task.project_id) === selectedProjectId) : []
  const taskFilterMeta = {
    today: { label: 'Today’s tasks', groups: defaultAttentionGroups, count: defaultAttentionGroups.reduce((count, [, list]) => count + list.length, 0) },
    overdue: { label: 'Overdue', groups: [['Overdue', overdueTasks, 'text-rose-600']], count: overdueTasks.length },
    upcoming: { label: 'Upcoming', groups: [['Upcoming', upcomingTasks, 'text-accent-text']], count: upcomingTasks.length },
    unscheduled: { label: 'Unscheduled', groups: [['Unscheduled', unscheduledTasks, 'text-slate-600']], count: unscheduledTasks.length },
    completed: { label: 'Completed today', groups: [['Completed today', completedTodayTasks, 'text-emerald-700']], count: completedTodayTasks.length },
    important: { label: 'High priority', groups: [['High priority', highPriorityTasks, 'text-red-600']], count: highPriorityTasks.length }
  }
  const activeTaskFilter = selectedProject
    ? { label: selectedProject.title, groups: [[selectedProject.title, filteredProjectTasks, 'text-accent-text']], count: filteredProjectTasks.length }
    : taskFilterMeta[homeTaskFilter] || taskFilterMeta.today
  const attentionGroups = activeTaskFilter.groups.filter(([, list]) => list.length)
  const attentionTaskCount = activeTaskFilter.count
  const sidebarFilters = [
    ['today', 'Today', CalendarDays, todayTasks.length],
    ['overdue', 'Overdue', AlertTriangle, overdueTasks.length],
    ['upcoming', 'Upcoming', Calendar, upcomingTasks.length],
    ['unscheduled', 'Unscheduled', Inbox, unscheduledTasks.length],
    ['completed', 'Completed today', CheckCircle2, completedTodayTasks.length],
    ['important', 'High priority', Sparkles, highPriorityTasks.length]
  ]
  const recentPages = useMemo(() => [...pages].sort((a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at)), [pages])
  const pinnedPages = pinnedPageIds.map(id => pages.find(page => String(page.id) === id)).filter(Boolean)
  const pinLimitReached = pinnedPageIds.length >= 5
  const projectStats = calculateProjectStats(projects, tasks)
  const timeStats = calculateTimeStats(runningActivity, focusActivities, now)

  const handleToggleComplete = async task => { await updateTask({ ...task, status: task.status === 'completed' ? 'todo' : 'completed' }) }
  const handleStartTaskActivity = async task => {
    const response = await startActivity({ title: task.title, activity_type: 'focus_session', source: 'manual', reference_type: 'task', reference_id: task.id, project_id: task.project_id })
    if (response.success) {
      if (propRunningActivity === undefined) setLocalRunningActivity(response.data)
      onActivityStarted?.(response.data, task)
    }
  }
  const handleStopTaskActivity = async () => {
    const response = await stopCurrentActivity()
    if (response.success) {
      if (propRunningActivity === undefined) setLocalRunningActivity(null)
      onActivityStopped?.()
    }
  }
  const taskListRow = (task, isNextFocus = false) => {
    const project = projects.find(item => String(item.id) === String(task.project_id))
    const scheduledDate = task.scheduled_date || task.due_date
    const overdue = scheduledDate && isOverdue(scheduledDate) && task.status !== 'completed'
    const running = runningActivity?.reference_type === 'task' && String(runningActivity.reference_id) === String(task.id)
    const priorityColor = task.priority === 'high' ? 'bg-rose-500' : task.priority === 'low' ? 'bg-emerald-500' : 'bg-amber-400'

    return <div key={task.id} className={`group flex min-h-[58px] items-center gap-3 rounded-xl px-3 py-2 transition-all ${running ? 'bg-emerald-50/70 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-950/30 dark:ring-emerald-800' : 'hover:bg-accent-surface/45 hover:shadow-sm hover:ring-1 hover:ring-inset hover:ring-accent-border/60'}`}>
      <button type="button" onClick={() => handleToggleComplete(task)} className={`grid h-5 w-5 flex-none place-items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus ${task.status === 'completed' ? 'border-accent-solid bg-accent-solid text-accent-foreground' : 'border-slate-300 bg-white text-transparent hover:border-accent-solid hover:text-accent-text dark:border-slate-600 dark:bg-slate-900'}`} aria-label={task.status === 'completed' ? 'Mark task incomplete' : 'Mark task complete'}>
        <Check className="h-3 w-3" strokeWidth={3} />
      </button>

      <button type="button" onClick={() => openTaskModal?.(task, 'edit')} className="min-w-0 flex-1 text-left">
        <span className={`block truncate text-sm font-semibold ${task.status === 'completed' ? 'text-slate-400 line-through' : 'text-slate-800 dark:text-slate-100'}`}>{task.title}</span>
        <span className="mt-1 flex min-w-0 items-center gap-1.5 text-[11px] text-slate-400">
          <span className={`h-1.5 w-1.5 flex-none rounded-full ${priorityColor}`} title={`${task.priority || 'medium'} priority`} />
          {project && <span className="max-w-[180px] truncate rounded-full bg-accent-surface px-1.5 py-px text-[10px] font-medium text-accent-text">{project.title}</span>}
          {scheduledDate && <span className={`flex-none rounded-full px-1.5 py-px text-[10px] font-medium ${overdue ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}>{formatDate(scheduledDate)}</span>}
          {!project && !scheduledDate && <span className="capitalize">{taskStatusLabel[task.status] || 'To do'}</span>}
        </span>
      </button>

      <div className={`flex flex-none items-center gap-1.5 ${isNextFocus ? '' : 'opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100'}`}>
        {isNextFocus && (
          <button type="button" onClick={() => setNextFocusTaskId(null)} className="grid h-8 w-8 place-items-center rounded-xl text-slate-500 hover:bg-accent-surface hover:text-accent-text" title="Clear next focus" aria-label="Clear next focus">
            <X className="h-4 w-4" />
          </button>
        )}
        {!isNextFocus && homeTaskFilter === 'today' && (
          <button type="button" onClick={() => setNextFocusTaskId(String(task.id))} className="inline-flex h-8 items-center rounded-xl bg-accent-surface px-3 text-xs font-semibold text-accent-text ring-1 ring-inset ring-accent-border/60" aria-label={`Set ${task.title} as next focus`}>
            Set next focus
          </button>
        )}
        <button type="button" onClick={() => running ? handleStopTaskActivity() : handleStartTaskActivity(task)} disabled={task.status === 'completed'} className={`grid h-8 w-8 place-items-center rounded-xl transition-colors disabled:opacity-30 ${running ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' : 'bg-accent-solid text-accent-foreground hover:bg-accent-solid-hover'}`} title={running ? 'Stop time tracking' : 'Start time tracking'} aria-label={`${running ? 'Stop' : 'Start'} time tracking for ${task.title}`}>{running ? <Square className="h-3.5 w-3.5" /> : <CirclePlay className="h-4 w-4" />}</button>
      </div>
    </div>
  }
  const pinPage = id => {
    const pageId = String(id)
    setPinnedPageIds(current => current.includes(pageId)
      ? current.filter(item => item !== pageId)
      : current.length < 5 ? [...current, pageId] : current)
  }
  const pageProject = page => projects.find(project => String(project.id) === String(page.project_id))?.title || 'No project'

  return (
    <div className="h-full min-h-0 overflow-hidden bg-slate-200/70 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="flex h-full min-h-0 w-full flex-col bg-white">
        <div className="flex min-h-0 flex-1">
          <aside className="flex w-[264px] flex-none flex-col overflow-hidden border-r border-slate-200/80 bg-white dark:border-slate-700 dark:bg-slate-900">
            <SectionHeading icon={Sun} title="My day" />
            <div className="grid flex-none grid-cols-2 gap-2 px-3 pb-3">
              <button type="button" onClick={() => setHomeTaskFilter('today')} className="flex h-[58px] flex-col justify-between rounded-xl bg-sky-400 p-2.5 text-left text-white shadow-sm transition hover:bg-sky-500">
                <span className="flex items-center justify-between"><CalendarDays className="h-4 w-4" /><strong className="text-sm tabular-nums">{todayTasks.length}</strong></span>
                <span className="text-[11px] font-semibold">Today</span>
              </button>
              <button type="button" onClick={() => setHomeTaskFilter('completed')} className="flex h-[58px] flex-col justify-between rounded-xl bg-emerald-400 p-2.5 text-left text-white shadow-sm transition hover:bg-emerald-500">
                <span className="flex items-center justify-between"><CheckCircle2 className="h-4 w-4" /><strong className="text-sm tabular-nums">{completedTodayTasks.length}</strong></span>
                <span className="text-[11px] font-semibold">Completed</span>
              </button>
              <div className="flex h-[58px] flex-col justify-between rounded-xl bg-violet-400 p-2.5 text-left text-white shadow-sm">
                <span className="flex items-center justify-between"><Clock3 className="h-4 w-4" /><strong className="text-sm tabular-nums">{Math.floor((timeStats.totalFocusTime || 0) / 60)}h {Math.floor((timeStats.totalFocusTime || 0) % 60)}m</strong></span>
                <span className="text-[11px] font-semibold">Focus</span>
              </div>
              <div className="flex h-[58px] flex-col justify-between rounded-xl bg-amber-400 p-2.5 text-left text-white shadow-sm">
                <span className="flex items-center justify-between"><BriefcaseBusiness className="h-4 w-4" /><strong className="text-sm tabular-nums">{projectStats.activeProjects}</strong></span>
                <span className="text-[11px] font-semibold">Projects</span>
              </div>
            </div>
            <nav className="flex-none space-y-1 px-2 py-2" aria-label="Home task filters">
              {sidebarFilters.map(([value, label, Icon, count]) => {
                const active = homeTaskFilter === value
                return <button key={value} type="button" onClick={() => setHomeTaskFilter(value)} className={`flex h-9 w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs transition-colors ${active ? 'bg-accent-surface font-semibold text-accent-text shadow-sm ring-1 ring-inset ring-accent-border/60' : 'font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'}`}><Icon className="h-3.5 w-3.5 flex-none" /><span className="min-w-0 flex-1 truncate">{label}</span><span className={`min-w-5 text-right text-[10px] font-semibold tabular-nums ${active ? 'text-accent-text' : 'text-slate-400'}`}>{count}</span></button>
              })}
            </nav>
            <div className="border-t border-slate-100 dark:border-slate-800">
              <SectionHeading icon={FolderKanban} title="Projects" />
            </div>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-2 no-scrollbar">
              {projects.filter(project => project.status !== 'completed').map(project => {
                const value = `project:${project.id}`
                const active = homeTaskFilter === value
                const count = tasks.filter(task => task.status !== 'completed' && String(task.project_id) === String(project.id)).length
                return <button key={project.id} type="button" onClick={() => setHomeTaskFilter(value)} className={`flex h-9 w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs transition-colors ${active ? 'bg-accent-surface font-semibold text-accent-text shadow-sm ring-1 ring-inset ring-accent-border/60' : 'font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'}`}><span className={`h-2 w-2 flex-none rounded-full ${active ? 'bg-accent-solid' : 'bg-slate-300'}`} /><span className="min-w-0 flex-1 truncate">{project.title}</span><span className={`min-w-5 text-right text-[10px] font-semibold tabular-nums ${active ? 'text-accent-text' : 'text-slate-400'}`}>{count}</span></button>
              })}
              {!projects.length && <p className="px-3 py-5 text-center text-xs text-slate-400">No projects yet</p>}
            </div>
          </aside>

          <div className="grid min-h-0 min-w-0 flex-1 items-stretch gap-0 lg:grid-cols-[minmax(0,1.65fr)_minmax(340px,0.85fr)]">
          <div className="flex min-h-0 flex-col border-r border-slate-200">
            <section className="mx-3 mt-3 flex-none rounded-xl bg-accent-surface/45 shadow-sm ring-1 ring-inset ring-accent-border/60 dark:bg-slate-900" aria-labelledby="next-focus-heading">
              <SectionHeading icon={Target} title="Next focus" id="next-focus-heading" />
              {nextFocusTask ? <div className="px-2 pb-2">{taskListRow(nextFocusTask, true)}</div> : (
                <p className="px-4 pb-4 text-xs text-slate-500 dark:text-slate-400">
                  {nextFocusTaskId !== null && tasksLoading ? 'Loading task…' : 'Choose a task from Today’s tasks.'}
                </p>
              )}
            </section>
            <section className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white dark:bg-slate-900">
            <SectionHeading icon={CheckCircle2} title={activeTaskFilter.label} count={attentionTaskCount}>
              <button type="button" onClick={onOpenTasks} className="text-xs font-semibold text-accent-text hover:underline">View all</button>
            </SectionHeading>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-3 no-scrollbar">
              {tasksLoading ? <div className="space-y-2">{[1,2,3].map(item => <div key={item} className="h-14 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />)}</div> : attentionGroups.map(([title, list, color]) => <div key={title}>{(attentionGroups.length > 1 || title !== activeTaskFilter.label) && <div className="mb-1 flex items-center justify-between px-3"><h3 className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400"><span className={`h-1.5 w-1.5 flex-none rounded-full ${color}`} style={{ backgroundColor: 'currentColor' }} aria-hidden="true" />{title}</h3><span className="text-[11px] font-medium tabular-nums text-slate-400">{list.length}</span></div>}<div className="space-y-1">{list.map(task => taskListRow(task))}</div></div>)}
              {!tasksLoading && !attentionGroups.length && <div className="py-14 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950"><CheckCircle2 className="h-5 w-5" /></span><p className="mt-3 text-sm font-semibold">Nothing here</p><p className="mt-1 text-xs text-slate-500">No tasks match this view.</p><button onClick={() => openTaskModal?.()} className="mt-4 text-xs font-semibold text-accent-text hover:underline">Create a task</button></div>}
            </div>
          </section>
          </div>

          <aside className="flex min-h-0 flex-col gap-3 bg-slate-50 p-3 dark:bg-slate-950">
            <section className="flex-none overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-inset ring-slate-200/80 dark:bg-slate-900 dark:ring-slate-700">
              <SectionHeading icon={CalendarDays} title="Upcoming meetings">
                <button type="button" onClick={() => setMeetingsReloadKey(value => value + 1)} disabled={meetingsLoading} className="grid h-8 w-8 place-items-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-accent-text disabled:cursor-wait disabled:opacity-50 dark:hover:bg-slate-800" title="Refresh meetings from Outlook" aria-label="Refresh meetings from Outlook">
                  <RefreshCw className={`h-3.5 w-3.5 ${meetingsLoading ? 'animate-spin' : ''}`} />
                </button>
                <button type="button" onClick={onOpenMeetings} className="text-xs font-semibold text-accent-text hover:underline">Open calendar</button>
              </SectionHeading>
              <div className="px-3 pb-3">
                {meetingsLoading && <div className="h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />}
                {!meetingsLoading && happeningNowMeeting && <button type="button" onClick={() => onOpenMeetings?.(happeningNowMeeting)} className="mb-2 flex w-full items-center gap-2.5 rounded-xl bg-emerald-50/70 p-2.5 text-left ring-1 ring-inset ring-emerald-200 transition hover:bg-emerald-50 dark:bg-emerald-950/30 dark:ring-emerald-900"><span className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-white text-emerald-600 dark:bg-slate-900"><Clock3 className="h-4 w-4" /></span><span className="min-w-0 flex-1"><span className="block text-[10px] font-semibold text-emerald-700">Happening now</span><span className="block truncate text-xs font-semibold">{happeningNowMeeting.subject || 'Untitled meeting'}</span></span></button>}
                {!meetingsLoading && nextMeeting && <button type="button" onClick={() => onOpenMeetings?.(nextMeeting)} className="flex w-full items-center gap-2.5 rounded-xl bg-accent-surface/45 p-2.5 text-left ring-1 ring-inset ring-accent-border/60 transition hover:bg-accent-surface"><span className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-white text-accent-text dark:bg-slate-800"><CalendarDays className="h-4 w-4" /></span><span className="min-w-0 flex-1"><span className="block text-[10px] font-semibold text-accent-text">Next meeting</span><span className="block truncate text-xs font-semibold">{nextMeeting.subject || 'Untitled meeting'}</span><span className="block text-[10px] text-slate-500">{new Date(nextMeeting.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span></span></button>}
                {!meetingsLoading && additionalMeetings.length > 0 && <div className="mt-2 space-y-1">{additionalMeetings.map((meeting, index) => <button key={`${meeting.entry_id || meeting.subject}-${index}`} type="button" onClick={() => onOpenMeetings?.(meeting)} className="flex h-9 w-full items-center gap-2 rounded-xl px-3 text-left hover:bg-accent-surface/45"><span className="w-14 shrink-0 text-[11px] font-semibold text-accent-text">{new Date(meeting.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span><span className="min-w-0 flex-1 truncate text-xs font-medium">{meeting.subject || 'Untitled meeting'}</span></button>)}</div>}
                {!meetingsLoading && !meetings.length && !meetingsError && <div className="py-6 text-center"><CalendarDays className="mx-auto h-5 w-5 text-slate-300" /><p className="mt-2 text-sm font-medium">No upcoming meetings</p><p className="mt-1 text-xs text-slate-500">Your schedule is clear.</p></div>}
                {!meetingsLoading && meetingsError && <div className="py-5 text-center"><p className="text-xs text-slate-500">Couldn’t load Outlook.</p><button type="button" onClick={() => onOpenMeetings?.()} className="mt-2 text-xs font-semibold text-accent-text hover:underline">Open calendar to retry</button></div>}
              </div>
            </section>

            <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-inset ring-slate-200/80 dark:bg-slate-900 dark:ring-slate-700">
              <SectionHeading icon={FileText} title="Pages">
                <button type="button" onClick={onOpenPages} className="text-xs font-semibold text-accent-text hover:underline">View all</button>
              </SectionHeading>
              <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">{pagesLoading ? <div className="space-y-2">{[1,2,3].map(item => <div key={item} className="h-10 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />)}</div> : pagesError ? <p className="py-5 text-center text-sm text-slate-500">Couldn’t load pages.</p> : pages.length ? <>
                {pinnedPages.length > 0 && <div><div className="mb-2 flex items-center justify-between px-1"><h3 className="text-xs font-medium text-slate-500 dark:text-slate-400">Pinned</h3><span className="text-[10px] text-slate-400">{pinnedPages.length}/5</span></div><div className="grid gap-1">{pinnedPages.slice(0, 4).map(page => <div key={page.id} className="group flex min-w-0 items-center gap-2 rounded-xl bg-accent-surface/35 p-2 transition hover:bg-accent-surface hover:ring-1 hover:ring-inset hover:ring-accent-border/60"><span className="grid h-8 w-8 flex-none place-items-center rounded-xl bg-white text-accent-text shadow-sm dark:bg-slate-800"><FileText className="h-3.5 w-3.5" /></span><button onClick={() => onOpenPage?.(page)} className="min-w-0 flex-1 text-left"><span className="block truncate text-xs font-semibold">{page.title}</span><span className="mt-0.5 block truncate text-[10px] text-slate-400">{pageProject(page)}</span></button><button onClick={() => pinPage(page.id)} className="rounded-xl p-1 text-slate-300 opacity-0 group-hover:opacity-100" title="Unpin"><Pin className="h-3 w-3" /></button></div>)}</div></div>}
                <div className="mt-3"><h3 className="mb-1 px-1 text-xs font-medium text-slate-500 dark:text-slate-400">Recently updated</h3><div className="space-y-1">{recentPages.filter(page => !pinnedPageIds.includes(String(page.id))).slice(0, 4).map(page => <div key={page.id} className="flex h-10 items-center gap-2 rounded-xl px-3 transition-colors hover:bg-accent-surface/45 hover:ring-1 hover:ring-inset hover:ring-accent-border/60"><button onClick={() => onOpenPage?.(page)} className="min-w-0 flex-1 truncate text-left text-xs font-medium hover:text-accent-text">{page.title}</button><button onClick={() => pinPage(page.id)} disabled={pinLimitReached} className="rounded-xl p-1.5 text-slate-400 hover:bg-accent-surface hover:text-accent-text disabled:opacity-30" title="Pin to Home"><Pin className="h-3.5 w-3.5" /></button></div>)}</div></div>
              </> : <div className="py-7 text-center"><FileText className="mx-auto h-5 w-5 text-slate-300" /><p className="mt-2 text-sm text-slate-500">Your project pages will appear here.</p></div>}</div>
            </section>
          </aside>
        </div>
      </div>
    </div>
    </div>
  )
}

export default HomePage
