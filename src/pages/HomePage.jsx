import React, { useEffect, useMemo, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { AlertTriangle, ArrowRight, BriefcaseBusiness, Calendar, CalendarDays, Check, CheckCircle2, CirclePlay, Clock3, FileText, FolderKanban, Inbox, Pin, Sparkles, Square, Target, X } from 'lucide-react'
import { startActivity, stopCurrentActivity } from '../services/activityService'
import { getRunningActivity } from '../services/api'
import useTasks from '../hooks/useTasks'
import useProjects from '../hooks/useProjects'
import usePages from '../hooks/usePages'
import { calculateProjectStats, calculateTimeStats, formatDate, getTaskStatusBadge, isOverdue } from '../utils/helpers'

const localDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const dateOnly = value => value ? String(value).slice(0, 10) : ''
const taskStatusLabel = { todo: 'To Do', in_progress: 'In Progress', waiting: 'Waiting', completed: 'Completed' }

function HomePage({ openTaskModal, taskRefreshTrigger = 0, onActivityStarted, onActivityStopped, onSetFocusTask, trackedTask, runningActivity: propRunningActivity, onOpenPage, onOpenPages, onOpenTasks, onOpenMeetings }) {
  const { tasks, loading: tasksLoading, updateTask, loadTasks } = useTasks()
  const { projects } = useProjects()
  const { pages, loading: pagesLoading, error: pagesError } = usePages()
  const [localRunningActivity, setLocalRunningActivity] = useState(null)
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
  const [meetingsError, setMeetingsError] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const [suppressAutoFocus, setSuppressAutoFocus] = useState(false)
  const [homeTaskFilter, setHomeTaskFilter] = useState('today')

  useEffect(() => { loadTasks() }, [loadTasks, taskRefreshTrigger])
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
    let cancelled = false
    const load = async () => {
      const today = new Date()
      const [results, savedMeetingsResult] = await Promise.all([
        Promise.allSettled([localDate(today)].map(date => invoke('get_outlook_meetings', { date }))),
        invoke('get_all_meetings').catch(() => null)
      ])
      if (cancelled) return
      const savedByOutlookId = new Map((savedMeetingsResult?.data || [])
        .filter(meeting => meeting.outlook_id)
        .map(meeting => [meeting.outlook_id, meeting]))
      setMeetingsError(results.every(result => result.status === 'rejected'))
      setMeetings(results.flatMap(result => result.status === 'fulfilled' && Array.isArray(result.value) ? result.value : [])
        .filter(meeting => meeting.start && new Date(meeting.end || meeting.start).getTime() >= Date.now())
        .map(meeting => ({ ...meeting, project_id: savedByOutlookId.get(meeting.entry_id)?.project_id ?? null }))
        .sort((a, b) => new Date(a.start) - new Date(b.start)))
      setMeetingsLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [])

  const today = localDate(now)
  const meetingGroups = [
    ['Today', meetings.filter(meeting => localDate(new Date(meeting.start)) === today), 'text-accent-text']
  ].filter(([, items]) => items.length)
  const activeTrackedTask = runningActivity?.reference_type === 'task' ? tasks.find(task => task.id === runningActivity.reference_id) : null
  const rawOverdueTasks = tasks.filter(task => task.status !== 'completed' && dateOnly(task.scheduled_date) && dateOnly(task.scheduled_date) < today).sort((a, b) => dateOnly(a.scheduled_date).localeCompare(dateOnly(b.scheduled_date)))
  const rawTodayTasks = tasks.filter(task => task.status !== 'completed' && dateOnly(task.scheduled_date) === today)
  const explicitlyFocusedTask = tasks.find(task => task.status !== 'completed' && String(task.id) === String(trackedTask?.id))
  const automaticFocusTask = rawOverdueTasks[0] || rawTodayTasks.find(task => task.priority === 'high') || rawTodayTasks[0] || null
  const focusTask = activeTrackedTask || explicitlyFocusedTask || (!suppressAutoFocus ? automaticFocusTask : null)
  const isFocusTask = task => String(focusTask?.id) === String(task.id)
  const overdueTasks = rawOverdueTasks.filter(task => !isFocusTask(task))
  const todayTasks = rawTodayTasks.filter(task => !isFocusTask(task))
  const defaultAttentionGroups = [
    ['Overdue', overdueTasks, 'text-rose-600'],
    ['High priority', todayTasks.filter(task => task.priority === 'high'), 'text-red-600'],
    ['Medium priority', todayTasks.filter(task => task.priority === 'medium' || !task.priority), 'text-amber-700'],
    ['Low priority', todayTasks.filter(task => task.priority === 'low'), 'text-emerald-700']
  ].filter(([, list]) => list.length)
  const upcomingTasks = tasks.filter(task => task.status !== 'completed' && dateOnly(task.scheduled_date || task.due_date) > today && !isFocusTask(task))
  const unscheduledTasks = tasks.filter(task => task.status !== 'completed' && !dateOnly(task.scheduled_date || task.due_date) && !isFocusTask(task))
  const completedTasks = tasks.filter(task => task.status === 'completed')
  const highPriorityTasks = tasks.filter(task => task.status !== 'completed' && task.priority === 'high' && !isFocusTask(task))
  const selectedProjectId = homeTaskFilter.startsWith('project:') ? homeTaskFilter.slice(8) : null
  const selectedProject = selectedProjectId ? projects.find(project => String(project.id) === selectedProjectId) : null
  const filteredProjectTasks = selectedProjectId ? tasks.filter(task => task.status !== 'completed' && String(task.project_id) === selectedProjectId && !isFocusTask(task)) : []
  const taskFilterMeta = {
    today: { label: 'Today’s tasks', groups: defaultAttentionGroups, count: overdueTasks.length + todayTasks.length },
    overdue: { label: 'Overdue', groups: [['Overdue', overdueTasks, 'text-rose-600']], count: overdueTasks.length },
    upcoming: { label: 'Upcoming', groups: [['Upcoming', upcomingTasks, 'text-accent-text']], count: upcomingTasks.length },
    unscheduled: { label: 'Unscheduled', groups: [['Unscheduled', unscheduledTasks, 'text-slate-600']], count: unscheduledTasks.length },
    completed: { label: 'Completed', groups: [['Completed', completedTasks, 'text-emerald-700']], count: completedTasks.length },
    important: { label: 'High priority', groups: [['High priority', highPriorityTasks, 'text-red-600']], count: highPriorityTasks.length }
  }
  const activeTaskFilter = selectedProject
    ? { label: selectedProject.title, groups: [[selectedProject.title, filteredProjectTasks, 'text-accent-text']], count: filteredProjectTasks.length }
    : taskFilterMeta[homeTaskFilter] || taskFilterMeta.today
  const attentionGroups = activeTaskFilter.groups.filter(([, list]) => list.length)
  const attentionTaskCount = activeTaskFilter.count
  const sidebarFilters = [
    ['today', 'Today', CalendarDays, rawTodayTasks.filter(task => task.status !== 'completed').length],
    ['overdue', 'Overdue', AlertTriangle, rawOverdueTasks.length],
    ['upcoming', 'Upcoming', Calendar, upcomingTasks.length],
    ['unscheduled', 'Unscheduled', Inbox, unscheduledTasks.length],
    ['completed', 'Completed', CheckCircle2, completedTasks.length],
    ['important', 'High priority', Sparkles, highPriorityTasks.length]
  ]
  const recentPages = useMemo(() => [...pages].sort((a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at)), [pages])
  const pinnedPages = pinnedPageIds.map(id => pages.find(page => String(page.id) === id)).filter(Boolean)
  const pinLimitReached = pinnedPageIds.length >= 5
  const tasksScheduledToday = tasks.filter(task => dateOnly(task.scheduled_date) === today)
  const dailyStats = { completedToday: tasksScheduledToday.filter(task => task.status === 'completed').length, totalToday: tasksScheduledToday.length }
  const projectStats = calculateProjectStats(projects, tasks)
  const timeStats = calculateTimeStats(runningActivity)
  const focusTaskProject = projects.find(project => String(project.id) === String(focusTask?.project_id))

  const handleToggleComplete = async task => { await updateTask({ ...task, status: task.status === 'completed' ? 'todo' : 'completed' }) }
  const handleSetNextFocus = task => {
    setSuppressAutoFocus(false)
    onSetFocusTask?.(task)
  }
  const handleRemoveNextFocus = () => {
    setSuppressAutoFocus(true)
    onSetFocusTask?.(null)
  }
  const handleStartTaskActivity = async task => {
    setSuppressAutoFocus(false)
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
  const taskListRow = task => {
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

      <div className="flex flex-none items-center gap-1.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
        <button type="button" onClick={() => handleSetNextFocus(task)} disabled={task.status === 'completed'} className="inline-flex h-9 items-center rounded-xl bg-accent-surface px-3 text-xs font-semibold text-accent-text shadow-sm ring-1 ring-inset ring-accent-border/60 transition-colors hover:bg-accent-surface disabled:opacity-30" aria-label={`Set ${task.title} as next focus`}>Next focus</button>
        <button type="button" onClick={() => running ? handleStopTaskActivity() : handleStartTaskActivity(task)} disabled={task.status === 'completed'} className={`inline-flex h-9 items-center rounded-xl px-3 text-xs font-semibold transition-colors disabled:opacity-30 ${running ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-accent-solid text-accent-foreground hover:bg-accent-solid-hover'}`} aria-label={`${running ? 'Stop' : 'Start'} focus for ${task.title}`}>{running ? 'Stop' : 'Start'}</button>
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
  const meetingProject = meeting => projects.find(project => String(project.id) === String(meeting.project_id))?.title
  const happeningNowMeeting = meetings.find(meeting => new Date(meeting.start) <= now && new Date(meeting.end || meeting.start) >= now) || null
  const nextMeeting = meetings.find(meeting => new Date(meeting.start) > now) || null
  const nextMeetingCountdown = (() => {
    if (!nextMeeting) return ''
    const minutes = Math.ceil((new Date(nextMeeting.start).getTime() - now.getTime()) / 60000)
    if (minutes <= 0) return 'Happening now'
    if (minutes < 60) return `In ${minutes} min`
    const hours = Math.floor(minutes / 60)
    const remainder = minutes % 60
    if (hours < 24) return remainder ? `In ${hours}h ${remainder}m` : `In ${hours}h`
    return `In ${Math.ceil(hours / 24)} days`
  })()

  const focusCard = (
    <section className="mx-3 mt-3 min-h-[132px] overflow-hidden rounded-xl bg-accent-surface/45 shadow-sm ring-1 ring-inset ring-accent-border/60 transition-all hover:bg-accent-surface hover:shadow-md hover:ring-accent-border dark:bg-slate-900 dark:hover:bg-slate-800">
      {focusTask ? <div className="grid min-h-[132px] min-w-0 lg:grid-cols-[minmax(0,1fr)_160px]">
        <div className="grid min-w-0 grid-rows-[40px_48px_44px]">
          <div className="flex min-w-0 items-center px-5">
            <div className="flex min-w-0 items-center gap-2"><p className="truncate text-left text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">{activeTrackedTask ? 'In focus now' : 'Recommended next focus'}</p>{activeTrackedTask && <span className="h-1.5 w-1.5 flex-none animate-pulse rounded-full bg-emerald-500" />}</div>
          </div>
          <div className="flex min-w-0 items-center gap-3 px-5">
            <button type="button" onClick={() => handleToggleComplete(focusTask)} className={`grid h-5 w-5 flex-none place-items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus ${focusTask.status === 'completed' ? 'border-accent-solid bg-accent-solid text-accent-foreground' : 'border-accent-border bg-white text-transparent hover:border-accent-solid hover:text-accent-text dark:bg-slate-900'}`} aria-label={focusTask.status === 'completed' ? 'Mark task incomplete' : 'Mark task complete'}><Check className="h-3 w-3" strokeWidth={3} /></button>
            <button type="button" onClick={() => openTaskModal?.(focusTask, 'edit')} className="min-w-0 flex-1 truncate text-left text-sm font-semibold text-slate-900 hover:text-accent-text dark:text-white">{focusTask.title}</button>
            {!activeTrackedTask && <button type="button" onClick={handleRemoveNextFocus} className="grid h-7 w-7 flex-none place-items-center rounded-md text-slate-400 hover:bg-white/70 hover:text-slate-700 dark:hover:bg-slate-800" title="Remove next focus" aria-label={`Remove ${focusTask.title} from next focus`}><X className="h-3.5 w-3.5" /></button>}
          </div>
          <div className="flex min-w-0 items-center gap-1.5 px-5 text-[11px] text-slate-500"><span className={`rounded-full border px-2 py-0.5 font-semibold ${getTaskStatusBadge(focusTask.status)}`}>{taskStatusLabel[focusTask.status] || focusTask.status}</span>{focusTaskProject && <span className="max-w-[180px] truncate rounded-full bg-accent-surface px-2 py-0.5 font-medium text-accent-text">{focusTaskProject.title}</span>}{focusTask.scheduled_date && <span className={`flex-none rounded-full px-2 py-0.5 font-medium ${isOverdue(focusTask.scheduled_date) ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}>{formatDate(focusTask.scheduled_date)}</span>}</div>
        </div>
        <div className="flex min-h-[132px] items-center justify-center bg-white/35 px-4 py-3 dark:bg-slate-950/20"><button type="button" onClick={() => activeTrackedTask ? handleStopTaskActivity() : handleStartTaskActivity(focusTask)} className={`inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold ${activeTrackedTask ? 'bg-white text-emerald-700 shadow-sm hover:bg-emerald-50 dark:bg-slate-900' : 'bg-accent-solid text-accent-foreground hover:bg-accent-solid-hover'}`}>{activeTrackedTask ? <Square className="h-3.5 w-3.5" /> : <CirclePlay className="h-3.5 w-3.5" />}{activeTrackedTask ? 'Stop focus' : 'Start focus'}</button></div>
      </div> : <div className="grid min-h-[132px] grid-rows-[40px_48px_44px]"><p className="flex items-center px-5 text-left text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Recommended next focus</p><div className="flex items-center gap-3 px-5"><span className="grid h-8 w-8 place-items-center rounded-lg bg-accent-surface text-accent-text dark:bg-slate-800"><Target className="h-3.5 w-3.5" /></span><p className="text-sm font-semibold text-slate-800 dark:text-slate-200">No next focus selected</p></div><p className="flex items-center px-5 text-xs text-slate-500">Choose “Next focus” from any task below.</p></div>}
    </section>
  )

  return (
    <div className="h-full min-h-0 overflow-hidden bg-slate-200/70 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="flex h-full min-h-0 w-full flex-col bg-white">
        <div className="flex min-h-0 flex-1">
          <aside className="flex w-[264px] flex-none flex-col overflow-hidden border-r border-slate-200/80 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="flex h-10 flex-none items-center px-4"><span className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">My day</span></div>
            <div className="grid flex-none grid-cols-2 gap-2 px-3 pb-3">
              <button type="button" onClick={() => setHomeTaskFilter('today')} className="flex h-[58px] flex-col justify-between rounded-xl bg-sky-400 p-2.5 text-left text-white shadow-sm transition hover:bg-sky-500">
                <span className="flex items-center justify-between"><CalendarDays className="h-4 w-4" /><strong className="text-sm tabular-nums">{rawTodayTasks.filter(task => task.status !== 'completed').length}</strong></span>
                <span className="text-[11px] font-semibold">Today</span>
              </button>
              <button type="button" onClick={() => setHomeTaskFilter('completed')} className="flex h-[58px] flex-col justify-between rounded-xl bg-emerald-400 p-2.5 text-left text-white shadow-sm transition hover:bg-emerald-500">
                <span className="flex items-center justify-between"><CheckCircle2 className="h-4 w-4" /><strong className="text-sm tabular-nums">{dailyStats.completedToday}</strong></span>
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
            <div className="mx-3 mt-1 flex h-9 flex-none items-center justify-between border-t border-slate-100 pt-1 dark:border-slate-800"><span className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Projects</span><FolderKanban className="h-3.5 w-3.5 text-slate-400" /></div>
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

          <div className="grid min-h-0 min-w-0 flex-1 items-stretch gap-0 xl:grid-cols-[minmax(0,1.65fr)_minmax(340px,0.85fr)]">
          <div className="flex min-h-0 flex-col border-r border-slate-200">
            {focusCard}
            <section className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white dark:bg-slate-900">
            <div className="flex h-12 items-center justify-between px-4"><div className="flex min-w-0 items-center gap-2"><CheckCircle2 className="h-4 w-4 flex-none text-accent-text" /><h2 className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{activeTaskFilter.label}</h2><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{attentionTaskCount}</span></div><button onClick={onOpenTasks} className="text-xs font-semibold text-accent-text hover:underline">View all</button></div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-3">
              {tasksLoading ? <div className="space-y-2">{[1,2,3].map(item => <div key={item} className="h-14 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />)}</div> : attentionGroups.map(([title, list, color]) => <div key={title}>{(attentionGroups.length > 1 || title !== activeTaskFilter.label) && <div className="mb-1 flex items-center justify-between px-3"><h3 className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400"><span className={`h-1.5 w-1.5 flex-none rounded-full ${color}`} style={{ backgroundColor: 'currentColor' }} aria-hidden="true" />{title}</h3><span className="text-[11px] font-medium tabular-nums text-slate-400">{list.length}</span></div>}<div className="space-y-1">{list.map(task => taskListRow(task))}</div></div>)}
              {!tasksLoading && !attentionGroups.length && <div className="py-14 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950"><CheckCircle2 className="h-5 w-5" /></span><p className="mt-3 text-sm font-semibold">Nothing here</p><p className="mt-1 text-xs text-slate-500">No tasks match this view.</p><button onClick={() => openTaskModal?.()} className="mt-4 text-xs font-semibold text-accent-text hover:underline">Create a task</button></div>}
            </div>
          </section>
          </div>

          <aside className="flex min-h-0 flex-col gap-3 bg-slate-50 p-3 dark:bg-slate-950">
            <section className="flex-none overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-inset ring-slate-200/80 dark:bg-slate-900 dark:ring-slate-700">
              <div className="flex h-12 items-center justify-between px-4"><div className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-accent-text" /><h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Upcoming meetings</h2></div><button onClick={onOpenMeetings} className="text-xs font-semibold text-accent-text hover:underline">Open calendar</button></div>
              <div className="px-3 pb-3">
                {happeningNowMeeting && <button type="button" onClick={() => onOpenMeetings?.(happeningNowMeeting)} className="mb-2 flex w-full items-center gap-2.5 rounded-xl bg-emerald-50/70 p-2.5 text-left shadow-sm ring-1 ring-inset ring-emerald-200 transition hover:bg-emerald-50 dark:bg-emerald-950/30 dark:ring-emerald-900"><span className="relative grid h-9 w-9 flex-none place-items-center rounded-xl bg-white text-emerald-600 dark:bg-slate-900"><Clock3 className="h-4 w-4" /><span className="absolute right-1 top-1 h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /></span><span className="min-w-0 flex-1"><span className="block text-[10px] font-semibold text-emerald-700">Happening now</span><span className="mt-0.5 block truncate text-xs font-semibold">{happeningNowMeeting.subject || 'Untitled meeting'}</span></span></button>}
                {nextMeeting && <button type="button" onClick={() => onOpenMeetings?.(nextMeeting)} className="flex w-full items-center gap-2.5 rounded-xl bg-accent-surface/45 p-2.5 text-left shadow-sm ring-1 ring-inset ring-accent-border/60 transition hover:bg-accent-surface"><span className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-white text-accent-text dark:bg-slate-800"><CalendarDays className="h-4 w-4" /></span><span className="min-w-0 flex-1"><span className="block text-[10px] font-semibold text-accent-text">Next · {nextMeetingCountdown}</span><span className="mt-0.5 block truncate text-xs font-semibold">{nextMeeting.subject || 'Untitled meeting'}</span><span className="mt-0.5 block text-[10px] text-slate-500">{new Date(nextMeeting.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span></span></button>}
                {!happeningNowMeeting && !nextMeeting && !meetingsLoading && <div className="py-6 text-center"><CalendarDays className="mx-auto h-5 w-5 text-slate-300" /><p className="mt-2 text-sm font-medium">No upcoming meetings</p><p className="mt-1 text-xs text-slate-500">Your schedule is clear.</p></div>}
                {meetingsLoading && <div className="h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />}
                {meetingsError && <p className="mt-3 text-center text-xs text-slate-500">Couldn’t reach Outlook.</p>}
                {meetingGroups.length > 0 && <div className="mt-2 space-y-1">{meetingGroups[0][1].filter(meeting => meeting !== happeningNowMeeting && meeting !== nextMeeting).slice(0, 3).map((meeting, index) => <button key={`${meeting.entry_id || meeting.subject}-${index}`} onClick={() => onOpenMeetings?.(meeting)} className="flex h-9 w-full items-center gap-2 rounded-xl px-3 text-left transition-colors hover:bg-accent-surface/45 hover:ring-1 hover:ring-inset hover:ring-accent-border/60"><span className="w-14 shrink-0 text-[11px] font-semibold tabular-nums text-accent-text">{new Date(meeting.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span><span className="min-w-0 flex-1 truncate text-xs font-medium">{meeting.subject || 'Untitled meeting'}</span></button>)}</div>}
              </div>
            </section>

            <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-inset ring-slate-200/80 dark:bg-slate-900 dark:ring-slate-700">
              <div className="flex h-12 flex-none items-center justify-between px-4"><div className="flex items-center gap-2"><FileText className="h-4 w-4 text-accent-text" /><h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Pages</h2></div><button onClick={onOpenPages} className="text-xs font-semibold text-accent-text hover:underline">View all</button></div>
              <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">{pagesLoading ? <div className="space-y-2">{[1,2,3].map(item => <div key={item} className="h-10 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />)}</div> : pagesError ? <p className="py-5 text-center text-sm text-slate-500">Couldn’t load pages.</p> : pages.length ? <>
                {pinnedPages.length > 0 && <div><div className="mb-2 flex items-center justify-between px-1"><p className="text-xs font-medium text-slate-500">Pinned</p><span className="text-[10px] text-slate-400">{pinnedPages.length}/5</span></div><div className="grid gap-1">{pinnedPages.slice(0, 4).map(page => <div key={page.id} className="group flex min-w-0 items-center gap-2 rounded-xl bg-accent-surface/35 p-2 transition hover:bg-accent-surface hover:ring-1 hover:ring-inset hover:ring-accent-border/60"><span className="grid h-8 w-8 flex-none place-items-center rounded-xl bg-white text-accent-text shadow-sm dark:bg-slate-800"><FileText className="h-3.5 w-3.5" /></span><button onClick={() => onOpenPage?.(page)} className="min-w-0 flex-1 text-left"><span className="block truncate text-xs font-semibold">{page.title}</span><span className="mt-0.5 block truncate text-[10px] text-slate-400">{pageProject(page)}</span></button><button onClick={() => pinPage(page.id)} className="rounded-xl p-1 text-slate-300 opacity-0 group-hover:opacity-100" title="Unpin"><Pin className="h-3 w-3" /></button></div>)}</div></div>}
                <div className="mt-3"><p className="mb-1 px-1 text-xs font-medium text-slate-500">Recently updated</p><div className="space-y-1">{recentPages.filter(page => !pinnedPageIds.includes(String(page.id))).slice(0, 4).map(page => <div key={page.id} className="flex h-10 items-center gap-2 rounded-xl px-3 transition-colors hover:bg-accent-surface/45 hover:ring-1 hover:ring-inset hover:ring-accent-border/60"><button onClick={() => onOpenPage?.(page)} className="min-w-0 flex-1 truncate text-left text-xs font-medium hover:text-accent-text">{page.title}</button><button onClick={() => pinPage(page.id)} disabled={pinLimitReached} className="rounded-xl p-1.5 text-slate-400 hover:bg-accent-surface hover:text-accent-text disabled:opacity-30" title="Pin to Home"><Pin className="h-3.5 w-3.5" /></button></div>)}</div></div>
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
