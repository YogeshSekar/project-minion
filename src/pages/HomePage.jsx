import React, { useEffect, useMemo, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { AlertTriangle, ArrowRight, BriefcaseBusiness, Calendar, CalendarDays, Check, CheckCircle2, CirclePlay, Clock3, FileText, FolderKanban, Inbox, Pin, Sparkles, Square, Target, X } from 'lucide-react'
import { startActivity, stopCurrentActivity } from '../services/activityService'
import { getRunningActivity } from '../services/api'
import useTasks from '../hooks/useTasks'
import useProjects from '../hooks/useProjects'
import usePages from '../hooks/usePages'
import TaskCard from '../components/TaskCard'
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
  const taskListRow = task => <TaskCard
    key={task.id}
    task={task}
    projects={projects}
    onUpdate={updateTask}
    onToggleComplete={handleToggleComplete}
    onEdit={item => openTaskModal?.(item, 'edit')}
    onStartActivity={handleStartTaskActivity}
    onStopActivity={handleStopTaskActivity}
    runningActivity={runningActivity}
    onSetNextFocus={handleSetNextFocus}
    compact
  />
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
    <section className="min-h-[132px] overflow-hidden border-b border-accent-border bg-accent-surface/35 dark:border-slate-700 dark:bg-slate-900">
      {focusTask ? <div className="grid min-h-[132px] min-w-0 lg:grid-cols-[minmax(0,1fr)_160px]">
        <div className="grid min-w-0 grid-rows-[40px_48px_44px]">
          <div className="flex min-w-0 items-center px-5">
            <div className="flex min-w-0 items-center gap-2"><p className="truncate text-left text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">{activeTrackedTask ? 'In focus now' : 'Recommended next focus'}</p>{activeTrackedTask && <span className="h-1.5 w-1.5 flex-none animate-pulse rounded-full bg-emerald-500" />}</div>
          </div>
          <div className="flex min-w-0 items-center gap-3 px-5">
            <span className={`grid h-8 w-8 flex-none place-items-center rounded-lg shadow-sm ${activeTrackedTask ? 'bg-emerald-600 text-white dark:bg-emerald-700' : 'bg-accent-solid text-accent-foreground'}`}><Target className="h-3.5 w-3.5" /></span>
            <button type="button" onClick={() => openTaskModal?.(focusTask, 'edit')} className="min-w-0 flex-1 truncate text-left text-sm font-semibold text-slate-900 hover:text-accent-text dark:text-white">{focusTask.title}</button>
            {!activeTrackedTask && <button type="button" onClick={handleRemoveNextFocus} className="grid h-7 w-7 flex-none place-items-center rounded-md text-slate-400 hover:bg-white/70 hover:text-slate-700 dark:hover:bg-slate-800" title="Remove next focus" aria-label={`Remove ${focusTask.title} from next focus`}><X className="h-3.5 w-3.5" /></button>}
          </div>
          <div className="flex min-w-0 items-center gap-2 px-5 text-[11px] text-slate-500"><span className={`rounded-full border px-2 py-0.5 font-semibold ${getTaskStatusBadge(focusTask.status)}`}>{taskStatusLabel[focusTask.status] || focusTask.status}</span>{focusTaskProject && <span className="truncate">{focusTaskProject.title}</span>}{focusTask.scheduled_date && <><span>·</span><span className={`flex-none ${isOverdue(focusTask.scheduled_date) ? 'font-medium text-rose-600' : ''}`}>{formatDate(focusTask.scheduled_date)}</span></>}</div>
        </div>
        <div className="flex min-h-[132px] items-center justify-center border-t border-accent-border/70 bg-white/45 px-4 py-3 dark:border-slate-700 dark:bg-slate-950/30 lg:border-l lg:border-t-0"><button type="button" onClick={() => activeTrackedTask ? handleStopTaskActivity() : handleStartTaskActivity(focusTask)} className={`inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold ${activeTrackedTask ? 'border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50 dark:bg-slate-900' : 'bg-accent-solid text-accent-foreground hover:bg-accent-solid-hover'}`}>{activeTrackedTask ? <Square className="h-3.5 w-3.5" /> : <CirclePlay className="h-3.5 w-3.5" />}{activeTrackedTask ? 'Stop focus' : 'Start focus'}</button></div>
      </div> : <div className="grid min-h-[132px] grid-rows-[40px_48px_44px]"><p className="flex items-center px-5 text-left text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Recommended next focus</p><div className="flex items-center gap-3 px-5"><span className="grid h-8 w-8 place-items-center rounded-lg bg-accent-surface text-accent-text dark:bg-slate-800"><Target className="h-3.5 w-3.5" /></span><p className="text-sm font-semibold text-slate-800 dark:text-slate-200">No next focus selected</p></div><p className="flex items-center px-5 text-xs text-slate-500">Choose “Next focus” from any task below.</p></div>}
    </section>
  )

  return (
    <div className="h-full min-h-0 overflow-hidden bg-slate-200/70 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="flex h-full min-h-0 w-full flex-col bg-white">
        <div className="flex min-h-0 flex-1">
          <aside className="flex w-[240px] flex-none flex-col overflow-hidden border-r border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="flex h-10 flex-none items-center border-b border-slate-200 px-3 dark:border-slate-700"><span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">My day</span></div>
            <nav className="flex-none" aria-label="Home task filters">
              {sidebarFilters.map(([value, label, Icon, count]) => {
                const active = homeTaskFilter === value
                return <button key={value} type="button" onClick={() => setHomeTaskFilter(value)} className={`flex h-10 w-full items-center gap-2.5 border-b border-slate-200 px-3 text-left text-xs transition-colors dark:border-slate-700 ${active ? 'bg-accent-surface font-semibold text-accent-text' : 'font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'}`}><Icon className="h-3.5 w-3.5 flex-none" /><span className="min-w-0 flex-1 truncate">{label}</span><span className={`min-w-5 text-right text-[10px] font-semibold tabular-nums ${active ? 'text-accent-text' : 'text-slate-400'}`}>{count}</span></button>
              })}
            </nav>
            <div className="flex h-10 flex-none items-center justify-between border-b border-slate-200 px-3 dark:border-slate-700"><span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Projects</span><FolderKanban className="h-3.5 w-3.5 text-slate-400" /></div>
            <div className="min-h-0 flex-1 overflow-y-auto no-scrollbar">
              {projects.filter(project => project.status !== 'completed').map(project => {
                const value = `project:${project.id}`
                const active = homeTaskFilter === value
                const count = tasks.filter(task => task.status !== 'completed' && String(task.project_id) === String(project.id)).length
                return <button key={project.id} type="button" onClick={() => setHomeTaskFilter(value)} className={`flex h-10 w-full items-center gap-2.5 border-b border-slate-200 px-3 text-left text-xs transition-colors dark:border-slate-700 ${active ? 'bg-accent-surface font-semibold text-accent-text' : 'font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'}`}><span className={`h-2 w-2 flex-none rounded-full ${active ? 'bg-accent-solid' : 'bg-slate-300'}`} /><span className="min-w-0 flex-1 truncate">{project.title}</span><span className={`min-w-5 text-right text-[10px] font-semibold tabular-nums ${active ? 'text-accent-text' : 'text-slate-400'}`}>{count}</span></button>
              })}
              {!projects.length && <p className="px-3 py-5 text-center text-xs text-slate-400">No projects yet</p>}
            </div>
          </aside>

          <div className="grid min-h-0 min-w-0 flex-1 items-stretch gap-0 xl:grid-cols-[minmax(0,1.65fr)_minmax(340px,0.85fr)]">
          <div className="flex min-h-0 flex-col border-r border-slate-200">
            {focusCard}
            <section className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white dark:bg-slate-900">
            <div className="flex h-11 items-center justify-between border-b border-slate-200 px-3 dark:border-slate-700"><div className="flex min-w-0 items-center gap-2"><CheckCircle2 className="h-4 w-4 flex-none text-accent-text" /><h2 className="truncate text-xs font-semibold">{activeTaskFilter.label}</h2><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{attentionTaskCount}</span></div><button onClick={onOpenTasks} className="text-xs font-semibold text-accent-text hover:underline">View all</button></div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
              {tasksLoading ? <div className="space-y-2">{[1,2,3].map(item => <div key={item} className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />)}</div> : attentionGroups.map(([title, list, color]) => <div key={title}>{(attentionGroups.length > 1 || title !== activeTaskFilter.label) && <div className="mb-2 flex items-center justify-between px-1"><h3 className={`text-[11px] font-semibold uppercase tracking-wide ${color}`}>{title}</h3><span className="text-[11px] font-semibold tabular-nums text-slate-400">{String(list.length).padStart(2, '0')}</span></div>}<div className="grid gap-2 md:grid-cols-2">{list.map(task => taskListRow(task))}</div></div>)}
              {!tasksLoading && !attentionGroups.length && <div className="py-14 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950"><CheckCircle2 className="h-5 w-5" /></span><p className="mt-3 text-sm font-semibold">Nothing here</p><p className="mt-1 text-xs text-slate-500">No tasks match this view.</p><button onClick={() => openTaskModal?.()} className="mt-4 text-xs font-semibold text-accent-text hover:underline">Create a task</button></div>}
            </div>
          </section>
          </div>

          <aside className="flex min-h-0 flex-col bg-slate-50 dark:bg-slate-950">
            <div className="hidden h-10 w-full flex-none items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-900 md:flex">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /><span className="text-[11px] text-slate-500"><strong className="mr-1 text-xs text-slate-900 dark:text-white">{dailyStats.completedToday}/{dailyStats.totalToday}</strong>done</span></span>
              <span className="h-5 w-px bg-slate-200 dark:bg-slate-700" />
              <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5 text-accent-text" /><span className="text-[11px] text-slate-500"><strong className="mr-1 text-xs text-slate-900 dark:text-white">{Math.floor((timeStats.totalFocusTime || 0) / 60)}h {Math.floor((timeStats.totalFocusTime || 0) % 60)}m</strong>focus</span></span>
              <span className="h-5 w-px bg-slate-200 dark:bg-slate-700" />
              <span className="inline-flex items-center gap-1.5"><BriefcaseBusiness className="h-3.5 w-3.5 text-slate-500" /><span className="text-[11px] text-slate-500"><strong className="mr-1 text-xs text-slate-900 dark:text-white">{projectStats.activeProjects}</strong>projects</span></span>
            </div>
            <section className="flex-none overflow-hidden border-b border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
              <div className="flex h-10 items-center justify-between border-b border-slate-200 px-3 dark:border-slate-700"><div className="flex items-center gap-2"><CalendarDays className="h-3.5 w-3.5 text-accent-text" /><h2 className="text-xs font-semibold">Upcoming meetings</h2></div><button onClick={onOpenMeetings} className="text-[11px] font-semibold text-accent-text hover:underline">Open calendar</button></div>
              <div className="p-3">
                {happeningNowMeeting && <button type="button" onClick={() => onOpenMeetings?.(happeningNowMeeting)} className="mb-2 flex w-full items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5 text-left transition hover:bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30"><span className="relative grid h-8 w-8 flex-none place-items-center rounded-lg bg-white text-emerald-600 dark:bg-slate-900"><Clock3 className="h-3.5 w-3.5" /><span className="absolute right-1 top-1 h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /></span><span className="min-w-0 flex-1"><span className="block text-[9px] font-bold uppercase tracking-wide text-emerald-700">Happening now</span><span className="mt-0.5 block truncate text-xs font-semibold">{happeningNowMeeting.subject || 'Untitled meeting'}</span></span></button>}
                {nextMeeting && <button type="button" onClick={() => onOpenMeetings?.(nextMeeting)} className="flex w-full items-center gap-2.5 rounded-lg border border-accent-border bg-accent-surface/40 p-2.5 text-left transition hover:bg-accent-surface-hover"><span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-white text-accent-text dark:bg-slate-800"><CalendarDays className="h-3.5 w-3.5" /></span><span className="min-w-0 flex-1"><span className="block text-[9px] font-bold uppercase tracking-wide text-accent-text">Next · {nextMeetingCountdown}</span><span className="mt-0.5 block truncate text-xs font-semibold">{nextMeeting.subject || 'Untitled meeting'}</span><span className="mt-0.5 block text-[10px] text-slate-500">{new Date(nextMeeting.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span></span></button>}
                {!happeningNowMeeting && !nextMeeting && !meetingsLoading && <div className="py-6 text-center"><CalendarDays className="mx-auto h-5 w-5 text-slate-300" /><p className="mt-2 text-sm font-medium">No upcoming meetings</p><p className="mt-1 text-xs text-slate-500">Your schedule is clear.</p></div>}
                {meetingsLoading && <div className="h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />}
                {meetingsError && <p className="mt-3 text-center text-xs text-slate-500">Couldn’t reach Outlook.</p>}
                {meetingGroups.length > 0 && <div className="mt-2 space-y-2">{meetingGroups[0][1].filter(meeting => meeting !== happeningNowMeeting && meeting !== nextMeeting).slice(0, 3).map((meeting, index) => <button key={`${meeting.entry_id || meeting.subject}-${index}`} onClick={() => onOpenMeetings?.(meeting)} className="flex h-10 w-full items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-left hover:border-accent-border hover:bg-accent-surface/30"><span className="w-14 shrink-0 text-[11px] font-semibold tabular-nums text-accent-text">{new Date(meeting.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span><span className="min-w-0 flex-1 truncate text-xs font-medium">{meeting.subject || 'Untitled meeting'}</span></button>)}</div>}
              </div>
            </section>

            <section className="mt-2 flex min-h-0 flex-1 flex-col overflow-hidden border-t border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
              <div className="flex h-10 flex-none items-center justify-between border-b border-slate-200 px-3 dark:border-slate-700"><div className="flex items-center gap-2"><FileText className="h-3.5 w-3.5 text-accent-text" /><h2 className="text-xs font-semibold">Pages</h2></div><button onClick={onOpenPages} className="text-[11px] font-semibold text-accent-text hover:underline">View all</button></div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3">{pagesLoading ? <div className="space-y-2">{[1,2,3].map(item => <div key={item} className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />)}</div> : pagesError ? <p className="py-5 text-center text-sm text-slate-500">Couldn’t load pages.</p> : pages.length ? <>
                {pinnedPages.length > 0 && <div><div className="mb-2 flex items-center justify-between"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Pinned shortcuts</p><span className="text-[10px] text-slate-400">{pinnedPages.length}/5</span></div><div className="grid gap-2">{pinnedPages.slice(0, 4).map(page => <div key={page.id} className="group flex min-w-0 items-center gap-2 rounded-lg border border-slate-200 p-2 transition hover:border-accent-border hover:bg-accent-surface/40 dark:border-slate-700"><span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-accent-surface text-accent-text"><FileText className="h-3.5 w-3.5" /></span><button onClick={() => onOpenPage?.(page)} className="min-w-0 flex-1 text-left"><span className="block truncate text-xs font-semibold">{page.title}</span><span className="mt-0.5 block truncate text-[10px] text-slate-400">{pageProject(page)}</span></button><button onClick={() => pinPage(page.id)} className="p-1 text-slate-300 opacity-0 group-hover:opacity-100" title="Unpin"><Pin className="h-3 w-3" /></button></div>)}</div></div>}
                <div className="mt-3"><p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">Recently updated</p><div className="space-y-2">{recentPages.filter(page => !pinnedPageIds.includes(String(page.id))).slice(0, 4).map(page => <div key={page.id} className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-2.5 transition-colors hover:border-accent-border hover:bg-accent-surface/30 dark:border-slate-700"><button onClick={() => onOpenPage?.(page)} className="min-w-0 flex-1 truncate text-left text-xs font-medium hover:text-accent-text">{page.title}</button><button onClick={() => pinPage(page.id)} disabled={pinLimitReached} className="rounded-md p-1.5 text-slate-400 hover:bg-accent-surface hover:text-accent-text disabled:opacity-30" title="Pin to Home"><Pin className="h-3.5 w-3.5" /></button></div>)}</div></div>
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
