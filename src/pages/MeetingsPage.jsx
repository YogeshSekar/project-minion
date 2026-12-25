import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { ArrowRight, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, FileText, FolderKanban, Link2, ListTodo, MapPin, MessageSquareText, Play, Plus, RefreshCw, Square, Unlink2, Video, X } from 'lucide-react'
import useProjects from '../hooks/useProjects'
import usePages from '../hooks/usePages'
import useTasks from '../hooks/useTasks'
import TipTapEditor from '../components/TipTapEditor'
import DatePickerField from '../components/DatePickerField'
import Select from '../components/ui/Select'
import { getTaskIdsForPage } from '../services/pageTaskService'
import { getPageUpdates } from '../services/pageUpdateService'
import { sanitizeUpdateHtml } from '../utils/updateContent'
import { formatDate, getRelativeDayLabel } from '../utils/helpers'
import { startActivity, stopCurrentActivity, updateExistingActivity } from '../services/activityService'
import { cacheOutlookMeetings } from '../services/notificationService'

const localDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const addDays = (value, days) => {
  const [year, month, day] = value.split('-').map(Number)
  return localDate(new Date(year, month - 1, day + days))
}
const dateLabel = value => {
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return getRelativeDayLabel(date) || date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
}
const timeLabel = value => value ? new Date(value).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '—'
const meetingKey = meeting => meeting.entry_id || `${meeting.start || ''}:${meeting.subject || ''}`
const locationUrl = location => location?.match(/https?:\/\/[^\s<>]+/i)?.[0] || ''
const isCanceled = meeting => /^cancel(?:ed|led)\s*:/i.test(meeting?.subject || '')
const meetingTitle = meeting => (meeting?.subject || 'Untitled meeting').replace(/^cancel(?:ed|led)\s*:\s*/i, '')

function MeetingsPage({ onOpenPage, meetingToOpen, onMeetingOpened, runningActivity, onActivityStarted, onActivityStopped }) {
  const [date, setDate] = useState(() => meetingToOpen?.start ? localDate(new Date(meetingToOpen.start)) : localDate(new Date()))
  const [meetings, setMeetings] = useState([])
  const [savedMeetings, setSavedMeetings] = useState({})
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [linkedPages, setLinkedPages] = useState([])
  const [selectedPageId, setSelectedPageId] = useState(null)
  const [pageView, setPageView] = useState('content')
  const tabRailRef = useRef(null)
  const tabRefs = useRef(new Map())
  const [tabIndicator, setTabIndicator] = useState({ left: 0, width: 0, visible: false })
  const [pageTaskIds, setPageTaskIds] = useState([])
  const [pageUpdates, setPageUpdates] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pageSearch, setPageSearch] = useState('')
  const [editingUrl, setEditingUrl] = useState(false)
  const [urlDraft, setUrlDraft] = useState('')
  const [imagePreview, setImagePreview] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [meetingFilter, setMeetingFilter] = useState('all')
  const { projects } = useProjects()
  const { pages, loading: pagesLoading, createPage } = usePages()
  const { tasks } = useTasks()

  useEffect(() => {
    if (!imagePreview) return
    const closeOnEscape = event => { if (event.key === 'Escape') setImagePreview(null) }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [imagePreview])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError('')
      setActionError('')
      setSelectedIndex(0)
      setMeetingFilter('all')
      setLinkedPages([])
      setSelectedPageId(null)
      try {
        const [outlook, saved] = await Promise.all([
          invoke('get_outlook_meetings', { date }),
          invoke('get_all_meetings')
        ])
        if (cancelled) return
        if (!saved.success) throw new Error(saved.error || 'Could not load saved meeting details')
        const rows = Array.isArray(outlook) ? outlook.filter(item => item.start) : []
        rows.sort((a, b) => new Date(a.start) - new Date(b.start))
        cacheOutlookMeetings(date, rows)
        setMeetings(rows)
        if (meetingToOpen?.entry_id) {
          const index = rows.findIndex(item => item.entry_id === meetingToOpen.entry_id)
          setSelectedIndex(index >= 0 ? index : 0)
          onMeetingOpened?.()
        }
        setSavedMeetings(Object.fromEntries((saved.data || []).filter(item => item.outlook_id).map(item => [item.outlook_id, item])))
      } catch (cause) {
        if (cancelled) return
        setMeetings([])
        setError(cause?.message || 'Could not load meetings from Outlook')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [date, reloadKey])

  const meeting = meetings[selectedIndex] || null
  const outlookId = meeting?.entry_id || null
  const savedMeeting = outlookId ? savedMeetings[outlookId] : null
  const selectedProjectId = savedMeeting?.project_id ?? null
  const meetingUrl = savedMeeting?.meeting_url || locationUrl(meeting?.location)
  const selectedPage = linkedPages.find(page => page.id === selectedPageId) || linkedPages[0] || null
  const pageTasks = tasks.filter(task => pageTaskIds.includes(task.id))
  const isTrackingMeeting = Boolean(savedMeeting?.id && runningActivity?.reference_type === 'meeting' && runningActivity.reference_id === savedMeeting.id)
  const now = new Date()
  const filteredMeetings = meetings
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => {
      if (meetingFilter === 'canceled') return isCanceled(item)
      if (meetingFilter === 'upcoming') return !isCanceled(item) && new Date(item.end || item.start) >= now
      if (meetingFilter === 'past') return !isCanceled(item) && new Date(item.end || item.start) < now
      return true
    })
  const meetingFilters = [
    ['all', 'All meetings', meetings.length],
    ['upcoming', 'Upcoming', meetings.filter(item => !isCanceled(item) && new Date(item.end || item.start) >= now).length],
    ['past', 'Past', meetings.filter(item => !isCanceled(item) && new Date(item.end || item.start) < now).length],
    ['canceled', 'Canceled', meetings.filter(isCanceled).length]
  ]
  const [calendarYear, calendarMonth] = date.split('-').map(Number)
  const calendarStart = new Date(calendarYear, calendarMonth - 1, 1).getDay()
  const calendarDays = new Date(calendarYear, calendarMonth, 0).getDate()
  const calendarCells = Array.from({ length: calendarStart + calendarDays }, (_, index) => index < calendarStart ? null : index - calendarStart + 1)
  const calendarMonthLabel = new Date(calendarYear, calendarMonth - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const changeCalendarMonth = offset => setDate(localDate(new Date(calendarYear, calendarMonth - 1 + offset, 1)))

  useLayoutEffect(() => {
    const rail = tabRailRef.current
    const activeTab = tabRefs.current.get(pageView)
    if (!rail || !activeTab) {
      setTabIndicator(current => ({ ...current, visible: false }))
      return undefined
    }
    const updateIndicator = () => setTabIndicator({ left: activeTab.offsetLeft, width: activeTab.offsetWidth, visible: true })
    updateIndicator()
    const observer = new ResizeObserver(updateIndicator)
    observer.observe(rail)
    observer.observe(activeTab)
    return () => observer.disconnect()
  }, [pageView, selectedPage?.id, pageTaskIds.length, pageUpdates.length])
  const availablePages = useMemo(() => pages
    .filter(page => page.status !== 'archived')
    .filter(page => !linkedPages.some(linked => linked.id === page.id))
    .filter(page => selectedProjectId == null || page.project_id == null || String(page.project_id) === String(selectedProjectId))
    .filter(page => page.title.toLowerCase().includes(pageSearch.toLowerCase()))
    .sort((a, b) => Number(String(b.project_id) === String(selectedProjectId)) - Number(String(a.project_id) === String(selectedProjectId)))
    .slice(0, 12), [pages, linkedPages, selectedProjectId, pageSearch])

  useEffect(() => {
    let cancelled = false
    setLinkedPages([])
    setSelectedPageId(null)
    setPickerOpen(false)
    if (!savedMeeting?.id) return () => { cancelled = true }
    invoke('get_pages_for_meeting', { meetingId: savedMeeting.id }).then(response => {
      if (cancelled) return
      if (response.success) {
        setLinkedPages(response.data || [])
        setSelectedPageId(response.data?.[0]?.id ?? null)
      } else setActionError(response.error || 'Could not load linked pages')
    }).catch(cause => { if (!cancelled) setActionError(cause?.message || 'Could not load linked pages') })
    return () => { cancelled = true }
  }, [savedMeeting?.id, outlookId])

  useEffect(() => {
    let cancelled = false
    setPageView('content')
    setImagePreview(null)
    setPageTaskIds([])
    setPageUpdates([])
    if (!selectedPage?.id) return () => { cancelled = true }
    Promise.all([getTaskIdsForPage(selectedPage.id), getPageUpdates(selectedPage.id)]).then(([taskResponse, updateResponse]) => {
      if (cancelled) return
      if (taskResponse.success) setPageTaskIds(taskResponse.data || [])
      if (updateResponse.success) setPageUpdates(updateResponse.data || [])
    })
    return () => { cancelled = true }
  }, [selectedPage?.id])

  const storeMeeting = row => setSavedMeetings(current => ({ ...current, [row.outlook_id]: row }))
  const ensureMeeting = async () => {
    if (!outlookId) throw new Error('This Outlook event has no stable ID, so it cannot be linked')
    if (savedMeeting) return savedMeeting
    const request = {
      outlook_id: outlookId,
      title: meeting.subject || 'Untitled meeting',
      description: null,
      date,
      start_time: meeting.start || '',
      end_time: meeting.end || '',
      location: meeting.location || null,
      attendees: null,
      meeting_url: null,
      meeting_type: null,
      project_id: null
    }
    let response = await invoke('create_meeting', { request })
    if (!response.success) response = await invoke('get_meeting_by_outlook_id', { outlookId })
    if (!response.success || !response.data) throw new Error(response.error || 'Could not save meeting')
    storeMeeting(response.data)
    return response.data
  }

  const runAction = async action => {
    if (busy) return
    setBusy(true)
    setActionError('')
    try { await action() } catch (cause) { setActionError(cause?.message || 'Could not complete the action') }
    finally { setBusy(false) }
  }

  const changeProject = projectId => runAction(async () => {
    if (projectId == null && !savedMeeting) return
    if (projectId != null && linkedPages.some(page => page.project_id != null && String(page.project_id) !== String(projectId))) {
      throw new Error('Unlink pages from the other project before changing this meeting’s project')
    }
    const row = await ensureMeeting()
    const response = await invoke('set_meeting_project', { outlookId: row.outlook_id, projectId })
    if (!response.success) throw new Error(response.error || 'Could not change project')
    storeMeeting(response.data)
    if (runningActivity?.reference_type === 'meeting' && runningActivity.reference_id === row.id) {
      const activityResponse = await updateExistingActivity({ ...runningActivity, project_id: projectId })
      if (!activityResponse.success) throw new Error(activityResponse.error || 'Meeting changed, but its running time entry could not be updated')
      onActivityStarted?.(activityResponse.data, null)
    }
  })

  const linkPage = page => runAction(async () => {
    const row = await ensureMeeting()
    const response = await invoke('link_page_to_meeting', { meetingId: row.id, pageId: page.id })
    if (!response.success) throw new Error(response.error || 'Could not link page')
    setLinkedPages(current => current.some(item => item.id === page.id) ? current : [...current, page])
    setSelectedPageId(page.id)
    setPickerOpen(false)
    const refreshed = await invoke('get_meeting_by_outlook_id', { outlookId: row.outlook_id })
    if (refreshed.success && refreshed.data) storeMeeting(refreshed.data)
  })

  const createAndLinkPage = () => runAction(async () => {
    const row = await ensureMeeting()
    const created = await createPage({
      project_id: row.project_id,
      area_id: null,
      title: meeting.subject || 'Meeting page',
      content: '',
      page_type: 'meeting',
      status: 'active',
      sort_order: 0,
      meeting_id: null
    })
    if (!created.success || !created.data) throw new Error(created.error || 'Could not create page')
    const linked = await invoke('link_page_to_meeting', { meetingId: row.id, pageId: created.data.id })
    if (!linked.success) throw new Error(`Page created, but linking failed: ${linked.error || 'unknown error'}`)
    setLinkedPages(current => [...current, created.data])
    setSelectedPageId(created.data.id)
    setPickerOpen(false)
  })

  const unlinkPage = page => runAction(async () => {
    const response = await invoke('unlink_page_from_meeting', { meetingId: savedMeeting.id, pageId: page.id })
    if (!response.success) throw new Error(response.error || 'Could not unlink page')
    setLinkedPages(current => current.filter(item => item.id !== page.id))
    if (selectedPageId === page.id) setSelectedPageId(null)
  })

  const saveUrl = () => runAction(async () => {
    const row = await ensureMeeting()
    const response = await invoke('update_meeting_url', { request: { outlook_id: row.outlook_id, meeting_url: urlDraft.trim() } })
    if (!response.success) throw new Error(response.error || 'Could not save meeting link')
    storeMeeting(response.data)
    setEditingUrl(false)
  })

  const startMeetingTracking = () => runAction(async () => {
    if (!meeting || isCanceled(meeting)) throw new Error('Canceled meetings cannot be tracked')
    const row = await ensureMeeting()
    const response = await startActivity({
      title: meetingTitle(meeting),
      activity_type: 'meeting',
      source: 'manual',
      reference_type: 'meeting',
      reference_id: row.id,
      project_id: row.project_id
    })
    if (!response.success) throw new Error(response.error || 'Could not start meeting tracking')
    onActivityStarted?.(response.data, null)
  })

  const stopMeetingTracking = () => runAction(async () => {
    const response = await stopCurrentActivity()
    if (!response.success) throw new Error(response.error || 'Could not stop meeting tracking')
    onActivityStopped?.()
  })

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <div className="grid min-h-0 flex-1 grid-cols-[264px_320px_minmax(0,1fr)] bg-slate-50 dark:bg-slate-950">
        <aside className="flex min-h-0 flex-col border-r border-slate-200 bg-white" aria-label="Meeting calendar and filters">
          <div className="flex h-[60px] flex-none items-center px-3">
            <div className="flex h-9 w-full items-center rounded-xl border border-slate-200 bg-white shadow-sm">
              <button type="button" onClick={() => setDate(value => addDays(value, -1))} className="grid h-8 w-8 flex-none place-items-center rounded-xl text-slate-500 hover:bg-slate-50" aria-label="Previous day"><ChevronLeft className="h-4 w-4" /></button>
              <DatePickerField value={date} onChange={next => next && setDate(next)} ariaLabel="Select meeting date" compact className="min-w-0 flex-1 justify-center border-0 bg-transparent px-1 text-xs hover:bg-slate-50" />
              <button type="button" onClick={() => setDate(value => addDays(value, 1))} className="grid h-8 w-8 flex-none place-items-center rounded-xl text-slate-500 hover:bg-slate-50" aria-label="Next day"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
          <div className="flex h-10 flex-none items-center justify-between px-4"><span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Calendar</span><button type="button" onClick={() => setDate(localDate(new Date()))} className="text-[11px] font-semibold text-accent-text hover:underline">Today</button></div>
          <div className="mx-3 rounded-xl bg-slate-50 px-3 py-3 ring-1 ring-inset ring-slate-200/70 dark:bg-slate-800 dark:ring-slate-700">
            <div className="mb-2 flex items-center justify-between"><button type="button" onClick={() => changeCalendarMonth(-1)} className="grid h-7 w-7 place-items-center rounded-xl text-slate-500 hover:bg-slate-100" aria-label="Previous month"><ChevronLeft className="h-3.5 w-3.5" /></button><span className="text-xs font-semibold text-slate-700">{calendarMonthLabel}</span><button type="button" onClick={() => changeCalendarMonth(1)} className="grid h-7 w-7 place-items-center rounded-xl text-slate-500 hover:bg-slate-100" aria-label="Next month"><ChevronRight className="h-3.5 w-3.5" /></button></div>
            <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-slate-400">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => <span key={index} className="py-1">{day}</span>)}</div>
            <div className="grid grid-cols-7 gap-y-0.5">{calendarCells.map((day, index) => day ? <button key={index} type="button" onClick={() => setDate(`${calendarYear}-${String(calendarMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`)} className={`mx-auto grid h-7 w-7 place-items-center rounded-xl text-[11px] font-medium ${date === `${calendarYear}-${String(calendarMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}` ? 'bg-accent-solid text-accent-foreground' : 'text-slate-700 hover:bg-accent-surface hover:text-accent-text'}`} aria-label={dateLabel(`${calendarYear}-${String(calendarMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`)}>{day}</button> : <span key={index} />)}</div>
          </div>
          <div className="mx-3 mt-3 flex h-9 flex-none items-center border-t border-slate-100 pt-1"><span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Filters</span></div>
          <nav className="space-y-1 px-2 pb-2" aria-label="Filter meetings">
            {meetingFilters.map(([value, label, count]) => <button key={value} type="button" onClick={() => { setMeetingFilter(value); const first = meetings.findIndex(item => value === 'all' || (value === 'canceled' ? isCanceled(item) : value === 'upcoming' ? !isCanceled(item) && new Date(item.end || item.start) >= new Date() : !isCanceled(item) && new Date(item.end || item.start) < new Date())); if (first >= 0) setSelectedIndex(first) }} className={`flex h-9 w-full items-center justify-between rounded-xl px-3 text-left text-xs transition-colors ${meetingFilter === value ? 'bg-accent-surface font-semibold text-accent-text shadow-sm ring-1 ring-inset ring-accent-border/60' : 'font-medium text-slate-700 hover:bg-slate-50'}`}><span>{label}</span><span className={`text-[10px] tabular-nums ${meetingFilter === value ? 'text-accent-text' : 'text-slate-400'}`}>{count}</span></button>)}
          </nav>
        </aside>

        <aside className="flex min-h-0 flex-col border-r border-slate-200 bg-white" aria-label="Meetings for selected day">
          <div className="flex h-[60px] flex-none items-center justify-between gap-2 px-3"><div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Timeline</p><p className="truncate text-xs font-semibold text-slate-800">{dateLabel(date)}</p></div><button type="button" onClick={() => setReloadKey(value => value + 1)} className="grid h-9 w-9 flex-none place-items-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50" title="Refresh meetings" aria-label="Refresh meetings"><RefreshCw className="h-3.5 w-3.5" /></button></div>
          <div className="flex h-10 flex-none items-center justify-between px-4"><span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Meetings</span><span className="text-[11px] font-semibold tabular-nums text-slate-500">{filteredMeetings.length}</span></div>
          {loading ? <p className="px-3 py-8 text-center text-xs text-slate-500">Loading Outlook meetings…</p> : error ? <div className="px-3 py-8 text-center text-xs text-slate-600"><p>{error}</p><button onClick={() => setReloadKey(value => value + 1)} className="mt-3 h-8 rounded-xl bg-accent-solid px-3 font-semibold text-accent-foreground">Retry</button></div>
            : <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2 no-scrollbar">
                {filteredMeetings.length ? <div className="space-y-1">{filteredMeetings.map(({ item, index }) => {
                  const itemProject = projects.find(project => String(project.id) === String(savedMeetings[item.entry_id]?.project_id))
                  const itemIsRunning = runningActivity?.reference_type === 'meeting' && runningActivity.reference_id === savedMeetings[item.entry_id]?.id
                return <button key={`${meetingKey(item)}-${index}`} type="button" onClick={() => { setSelectedIndex(index); setActionError(''); setEditingUrl(false) }} aria-current={selectedIndex === index ? 'true' : undefined} className={`relative flex min-h-[64px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors ${selectedIndex === index ? 'bg-accent-surface text-accent-text shadow-sm ring-1 ring-inset ring-accent-border/60' : 'hover:bg-slate-50'} ${isCanceled(item) ? 'opacity-65' : ''}`}>
                  <span className="w-12 flex-none whitespace-nowrap text-right text-[10px] font-semibold tabular-nums text-slate-500">{timeLabel(item.start)}</span>
                  <span className={`relative z-10 h-2.5 w-2.5 flex-none rounded-full border-2 bg-white ${selectedIndex === index ? 'border-accent-solid' : 'border-slate-300'}`} />
                  <span className="flex min-w-0 flex-1 flex-col gap-1"><span className="flex items-center gap-1.5"><span className={`min-w-0 flex-1 truncate text-xs font-semibold ${selectedIndex === index ? 'text-accent-text' : 'text-slate-800'}`}>{meetingTitle(item)}</span>{itemIsRunning && <span className="h-1.5 w-1.5 flex-none animate-pulse rounded-full bg-emerald-500" title="Tracking" />}</span><span className="flex min-w-0 items-center gap-1 text-[10px] text-slate-500"><span className="flex-none whitespace-nowrap">Until {timeLabel(item.end)}</span>{itemProject && <span className="truncate border-l border-slate-200 pl-1" title={itemProject.title}>{itemProject.title}</span>}{isCanceled(item) && <span className="text-slate-400">· Canceled</span>}</span></span>
                  </button>
                })}</div> : <p className="px-3 py-8 text-center text-xs text-slate-500">No meetings in this view.</p>}
              </div>}
        </aside>
        <main className="relative z-10 m-3 flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div className="flex h-12 flex-none items-center justify-between gap-3 border-b border-accent-border/40 bg-accent-surface/25 px-4">
            {meeting && filteredMeetings.some(({ index }) => index === selectedIndex) ? <>
              <div className="flex min-w-0 flex-1 items-center gap-2"><h1 className="min-w-0 truncate text-sm font-semibold" title={meetingTitle(meeting)}>{meetingTitle(meeting)}</h1>{isCanceled(meeting) && <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] text-slate-500">Canceled</span>}</div>
              <div className="flex flex-none items-center gap-2">
                <div className="relative w-36"><FolderKanban className="pointer-events-none absolute left-2.5 top-2.5 z-10 h-3.5 w-3.5 text-accent-text" /><Select value={selectedProjectId ?? ''} disabled={busy || !outlookId} onChange={value => changeProject(value ? Number(value) : null)} options={[{ value: '', label: 'No project' }, ...projects.map(project => ({ value: project.id, label: project.title }))]} ariaLabel="Meeting project" triggerClassName="!h-8 !rounded-xl pl-8 text-xs font-medium" menuClassName="right-0 left-auto w-56" /></div>
                {meetingUrl && !isCanceled(meeting) && <a href={meetingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-accent-solid px-3 text-xs font-semibold text-accent-foreground hover:bg-accent-solid-hover"><Video className="h-3.5 w-3.5" />Join</a>}
                {!isCanceled(meeting) && (isTrackingMeeting ? <button type="button" onClick={stopMeetingTracking} disabled={busy} className="inline-flex h-8 items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"><Square className="h-3.5 w-3.5" />Stop</button> : <button type="button" onClick={startMeetingTracking} disabled={busy || !outlookId} className="inline-flex h-8 items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"><Play className="h-3.5 w-3.5" />Track</button>)}
                <div className="relative"><button type="button" onClick={() => { setUrlDraft(savedMeeting?.meeting_url || meetingUrl || ''); setEditingUrl(true) }} className="grid h-8 w-8 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50" title={meetingUrl ? 'Edit meeting link' : 'Add meeting link'} aria-label={meetingUrl ? 'Edit meeting link' : 'Add meeting link'}><Link2 className="h-3.5 w-3.5" /></button>{editingUrl && <div className="absolute right-0 top-10 z-40 flex w-80 gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-xl"><input value={urlDraft} onChange={event => setUrlDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') saveUrl(); if (event.key === 'Escape') setEditingUrl(false) }} placeholder="https://…" className="h-8 min-w-0 flex-1 rounded-xl border border-slate-200 px-2 text-xs outline-none focus:border-accent-focus" autoFocus /><button onClick={saveUrl} disabled={busy || !urlDraft.trim()} className="grid h-8 w-8 flex-none place-items-center rounded-xl bg-accent-solid text-accent-foreground disabled:opacity-50" aria-label="Save meeting link"><Check className="h-3.5 w-3.5" /></button><button onClick={() => setEditingUrl(false)} className="grid h-8 w-8 flex-none place-items-center rounded-xl border border-slate-200" aria-label="Cancel"><X className="h-3.5 w-3.5" /></button></div>}</div>
              </div>
            </> : <span className="text-xs font-medium text-slate-400">Select a meeting to view details</span>}
          </div>
              {!meeting || !filteredMeetings.some(({ index }) => index === selectedIndex) ? <div className="flex flex-1 flex-col items-center justify-center text-slate-500"><CalendarDays className="mb-3 h-7 w-7 text-slate-300" /><p className="text-sm font-medium">No meeting selected</p><p className="mt-1 text-xs">Choose a meeting or another day.</p></div> : <>
            <div className="flex h-10 flex-none items-center gap-2 border-b border-slate-100 bg-white px-4 text-[11px] font-medium text-slate-600"><span className="inline-flex flex-none items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800 dark:text-slate-300"><Clock3 className="h-3 w-3 text-accent-text" />{timeLabel(meeting.start)} – {timeLabel(meeting.end)}</span><span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800 dark:text-slate-300"><MapPin className="h-3 w-3 flex-none text-accent-text" /><span className="truncate" title={meeting.location || ''}>{meeting.location || 'No location'}</span></span></div>
              {actionError && <p role="alert" className="mx-5 mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{actionError}</p>}
              {!outlookId && <p className="mx-5 mt-2 text-xs text-amber-700">Outlook did not provide an event ID. Project and page links cannot be saved for this meeting.</p>}
              <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-white">
                <div className="relative z-10 flex min-h-12 flex-none flex-wrap items-center gap-x-3 gap-y-2 border-b border-accent-border/35 bg-accent-surface/20 px-4 py-1">
                <div className="flex min-w-0 items-center gap-2"><span className="inline-flex h-6 flex-none items-center gap-1 rounded-xl border border-accent-border bg-accent-surface px-2 text-[10px] font-semibold text-accent-text"><FileText className="h-3 w-3" />Page</span>{linkedPages.length > 1 ? <Select value={selectedPage?.id || ''} onChange={value => setSelectedPageId(Number(value))} options={linkedPages.map(page => ({ value: page.id, label: page.title }))} ariaLabel="Linked page" className="w-48" triggerClassName="!h-8 text-xs font-semibold" /> : <h2 className="max-w-48 truncate text-xs font-semibold" title={selectedPage?.title}>{selectedPage?.title || 'Linked page'}</h2>}{linkedPages.length > 1 && <span className="text-[10px] text-slate-400">{linkedPages.length} pages</span>}</div>
                <div className="ml-auto flex items-center gap-1.5">{selectedPage && <><button onClick={() => onOpenPage?.(selectedPage)} className="inline-flex h-8 items-center gap-1 rounded-xl border border-accent-border px-2.5 text-xs font-semibold text-accent-text hover:bg-accent-surface">Open in Pages <ArrowRight className="h-3.5 w-3.5" /></button><button onClick={() => unlinkPage(selectedPage)} disabled={busy} className="grid h-8 w-8 place-items-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-rose-600" title="Unlink page (does not delete it)" aria-label="Unlink page"><Unlink2 className="h-3.5 w-3.5" /></button></>}<button onClick={createAndLinkPage} disabled={busy || !outlookId} className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"><Plus className="h-3.5 w-3.5" /> New</button><div className="relative"><button onClick={() => setPickerOpen(value => !value)} disabled={busy || !outlookId} className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Link2 className="h-3.5 w-3.5" /> Link page</button>{pickerOpen && <div className="absolute right-0 top-10 z-30 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-xl"><input value={pageSearch} onChange={event => setPageSearch(event.target.value)} placeholder="Search pages" autoFocus className="h-8 w-full rounded-xl border border-slate-200 px-3 text-xs outline-none focus:border-accent-focus" /><div className="mt-2 max-h-64 overflow-y-auto">{pagesLoading ? <p className="p-3 text-xs text-slate-500">Loading pages…</p> : availablePages.length ? availablePages.map(page => <button key={page.id} onClick={() => linkPage(page)} className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs hover:bg-accent-surface"><span className="min-w-0 truncate">{page.title}</span><span className="flex-none text-[10px] text-slate-500">{projects.find(project => project.id === page.project_id)?.title || 'No project'}</span></button>) : <p className="p-3 text-xs text-slate-500">No matching pages</p>}</div></div>}</div></div>
                </div>
              {selectedPage && <div ref={tabRailRef} className="relative flex h-10 flex-none items-end gap-1 border-b border-accent-border/40 bg-accent-surface/30 px-4" role="tablist" aria-label="Linked page views"><span aria-hidden="true" className={`pointer-events-none absolute bottom-0 h-0.5 rounded-full bg-accent-solid transition-[left,width] duration-300 ease-out motion-reduce:transition-none ${tabIndicator.visible ? 'opacity-100' : 'opacity-0'}`} style={{ left: tabIndicator.left, width: tabIndicator.width }} />{[["content", "Content", FileText, null], ["tasks", "Tasks", ListTodo, pageTaskIds.length], ["updates", "Page updates", MessageSquareText, pageUpdates.length]].map(([value, label, Icon, count]) => <button key={value} ref={element => { if (element) tabRefs.current.set(value, element); else tabRefs.current.delete(value) }} type="button" role="tab" aria-selected={pageView === value} onClick={() => setPageView(value)} className={`relative z-10 inline-flex h-10 items-center gap-1.5 px-2.5 text-xs font-medium transition-colors duration-300 ${pageView === value ? 'text-accent-text' : 'text-slate-700 hover:text-slate-900'}`}><Icon className="h-3.5 w-3.5" />{label}{count != null && <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold transition-colors duration-300 ${pageView === value ? 'bg-accent-muted text-accent-text' : 'bg-slate-100 text-slate-700'}`}>{count}</span>}</button>)}</div>}
                {selectedPage ? (
                  <div className="min-h-0 flex-1 overflow-y-auto bg-white">
                    <div className="flex min-h-full w-full flex-col bg-white">
                      {pageView === 'content' ? <div className="min-h-72 flex-1"><TipTapEditor key={selectedPage.id} content={selectedPage.content} editable={false} showToolbar={false} onChange={() => {}} /></div>
                        : pageView === 'tasks' ? <div className="space-y-1 bg-white p-2">{pageTasks.length ? pageTasks.map(task => <div key={task.id} className="flex min-h-10 items-center gap-2 rounded-xl px-3 py-1.5 text-xs transition-colors hover:bg-accent-surface/40"><span className={`h-4 w-4 flex-none rounded-full border-2 ${task.status === 'completed' ? 'border-emerald-500 bg-emerald-500' : 'border-slate-400'}`} /><span className={`min-w-0 flex-1 truncate ${task.status === 'completed' ? 'text-slate-400 line-through' : 'text-slate-800'}`}>{task.title}</span><span className="text-[10px] capitalize text-slate-500">{task.status.replace('_', ' ')}</span></div>) : <p className="px-4 py-8 text-center text-xs text-slate-500">No tasks linked to this page yet.</p>}</div>
                          : <div className="space-y-3 bg-white p-4">{pageUpdates.length ? pageUpdates.map(update => <article key={update.id} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5"><p className="mb-2 text-[11px] font-semibold text-slate-600">Page update · {formatDate(update.update_date)}</p><div className="prose prose-sm max-w-none break-words [&_img]:!h-auto [&_img]:!w-auto [&_img]:max-h-72 [&_img]:max-w-full [&_img]:cursor-zoom-in [&_img]:object-contain" onClick={event => { if (event.target instanceof HTMLImageElement) setImagePreview({ src: event.target.src, alt: event.target.alt || 'Update image' }) }} dangerouslySetInnerHTML={{ __html: sanitizeUpdateHtml(update.content) }} /></article>) : <p className="py-6 text-center text-xs text-slate-500">No updates on this page yet.</p>}</div>}
                    </div>
                  </div>
                )
                  : <div className="flex flex-1 flex-col items-center justify-center px-5 text-center"><FileText className="mb-3 h-7 w-7 text-slate-300" /><p className="text-sm font-semibold text-slate-700">No page linked to this meeting</p><p className="mt-1 max-w-sm text-xs text-slate-500">Link an existing project page or create a meeting page. The page holds the discussion, updates, and follow-up tasks.</p></div>}
              </section>
              </>}
        </main>
      </div>
      {imagePreview && <div role="dialog" aria-modal="true" aria-label="Update image preview" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-6" onClick={() => setImagePreview(null)}><button type="button" onClick={() => setImagePreview(null)} className="absolute right-5 top-5 grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25" aria-label="Close image preview"><X className="h-5 w-5" /></button><img src={imagePreview.src} alt={imagePreview.alt} className="max-h-[88vh] max-w-[90vw] object-contain" onClick={event => event.stopPropagation()} /></div>}
    </div>
  )
}

export default MeetingsPage
