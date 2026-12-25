import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, Check, CheckCircle2, Circle, Clock3, Edit3, FileText, Flag, FolderKanban, Link2, ListTodo, Plus, Trash2, Unlink2, X } from 'lucide-react'
import ProjectModal from '../components/ProjectModal'
import ConfirmModal from '../components/ConfirmModal'
import TaskSidePanel from '../components/TaskSidePanel'
import Select from '../components/ui/Select'
import useProjects from '../hooks/useProjects'
import useTasks from '../hooks/useTasks'
import usePages from '../hooks/usePages'
import { formatDate, formatDateShort, isOverdue } from '../utils/helpers'

const STATUS = {
  planning: ['Planning', 'bg-violet-500'],
  in_progress: ['In progress', 'bg-blue-500'], on_hold: ['On hold', 'bg-amber-500'],
  completed: ['Completed', 'bg-emerald-500']
}
const PRIORITY = {
  high: ['High', 'bg-rose-500'], medium: ['Medium', 'bg-amber-500'], low: ['Low', 'bg-emerald-500']
}

function ProjectsPage({ runningActivity, onActivityStarted, onActivityStopped, onOpenPage, onOpenPages }) {
  const { projects, loading, updateProject, deleteProject, loadProjects, upsertProject } = useProjects()
  const { tasks, createTask, updateTask, deleteTask } = useTasks()
  const { pages, loading: pagesLoading, updatePage } = usePages()
  const [selectedId, setSelectedId] = useState(null)
  const [statusFilter, setStatusFilter] = useState('open')
  const [tab, setTab] = useState('overview')
  const [taskFilter, setTaskFilter] = useState('open')
  const [selectedPageId, setSelectedPageId] = useState(null)
  const [pagePickerOpen, setPagePickerOpen] = useState(false)
  const [pageSearch, setPageSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [projectModal, setProjectModal] = useState({ open: false, mode: 'create', project: null })
  const [taskPanel, setTaskPanel] = useState({ open: false, task: null, mode: 'create' })
  const [confirm, setConfirm] = useState({ open: false })

  const filteredProjects = useMemo(() => projects
    .filter(project => statusFilter === 'all' || (statusFilter === 'open' ? project.status !== 'completed' : project.status === statusFilter))
    .sort((a, b) => a.status === 'completed' ? 1 : b.status === 'completed' ? -1 : (a.title || '').localeCompare(b.title || '')), [projects, statusFilter])

  useEffect(() => {
    if (!selectedId && filteredProjects.length) setSelectedId(filteredProjects[0].id)
    else if (selectedId && !projects.some(project => project.id === selectedId)) setSelectedId(filteredProjects[0]?.id || null)
  }, [filteredProjects, projects, selectedId])

  const selected = projects.find(project => project.id === selectedId) || null
  const projectTasks = selected ? tasks.filter(task => task.project_id === selected.id) : []
  const linkedPages = selected ? pages.filter(page => page.project_id === selected.id && page.status !== 'archived') : []
  const selectedPage = linkedPages.find(page => page.id === selectedPageId) || linkedPages[0] || null
  const completedTasks = projectTasks.filter(task => task.status === 'completed').length
  const progress = projectTasks.length ? Math.round(completedTasks / projectTasks.length * 100) : Number(selected?.progress || 0)
  const visibleTasks = projectTasks.filter(task => taskFilter === 'all' || (taskFilter === 'open' ? task.status !== 'completed' : task.status === taskFilter))
  const availablePages = pages.filter(page => page.project_id == null && page.status !== 'archived' && page.title.toLowerCase().includes(pageSearch.toLowerCase())).slice(0, 12)

  useEffect(() => { setTab('overview'); setSelectedPageId(null); setPagePickerOpen(false); setActionError('') }, [selectedId])

  const runAction = async action => {
    if (busy) return
    setBusy(true); setActionError('')
    try { await action() } catch (error) { setActionError(error?.message || 'Could not complete the action') }
    finally { setBusy(false) }
  }
  const savePageProject = (page, projectId) => updatePage({ id: page.id, project_id: projectId, area_id: page.area_id, title: page.title, content: page.content, page_type: page.page_type, status: page.status, sort_order: page.sort_order, meeting_id: page.meeting_id })
  const linkPage = page => runAction(async () => {
    const response = await savePageProject(page, selected.id)
    if (!response.success) throw new Error(response.error || 'Could not link page')
    setSelectedPageId(page.id); setPagePickerOpen(false); setPageSearch('')
  })
  const unlinkPage = page => runAction(async () => {
    const response = await savePageProject(page, null)
    if (!response.success) throw new Error(response.error || 'Could not unlink page')
    setSelectedPageId(null)
  })
  const openPagesForProject = () => {
    if (selected) localStorage.setItem('pages.selectedProjectId', String(selected.id))
    onOpenPages?.()
  }
  const askDelete = (kind, item, action) => setConfirm({ open: true, title: `Delete ${kind}?`, message: `“${item.title}” will be removed. You will have a few seconds to undo it.`, confirmText: `Delete ${kind}`, cancelText: 'Cancel', type: 'danger', onConfirm: async () => { await action(); setConfirm({ open: false }) } })
  const toggleTask = task => updateTask({ ...task, status: task.status === 'completed' ? 'todo' : 'completed' })

  return <div className="flex h-full min-h-0 min-w-0 flex-col bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
    <div className="relative z-30 flex h-[60px] flex-none items-center border-b border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="flex h-[60px] w-[264px] flex-none items-center gap-2 border-r border-slate-200 px-3 dark:border-slate-700">
        <button onClick={() => setProjectModal({ open: true, mode: 'create', project: null })} className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-xl bg-accent-solid px-4 text-xs font-semibold text-accent-foreground hover:bg-accent-solid-hover"><Plus className="h-4 w-4" /> New project</button>
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-between gap-4 px-4">
        {selected ? <><div className="flex min-w-0 items-center gap-2"><span className={`h-2 w-2 flex-none rounded-full ${(STATUS[selected.status] || STATUS.planning)[1]}`} /><h1 className="truncate text-sm font-semibold">{selected.title}</h1><span className="hidden rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-300 sm:inline">{(STATUS[selected.status] || STATUS.planning)[0]}</span><button onClick={() => setProjectModal({ open: true, mode: 'edit', project: selected })} className="grid h-9 w-9 flex-none place-items-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-accent-text dark:border-slate-700 dark:hover:bg-slate-800" title="Edit project"><Edit3 className="h-4 w-4" /></button></div><div className="flex flex-none items-center gap-2">{selected.status !== 'completed' ? <button onClick={() => updateProject({ ...selected, status: 'completed' })} className="inline-flex h-9 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"><CheckCircle2 className="h-4 w-4" /> Complete</button> : <button onClick={() => updateProject({ ...selected, status: 'in_progress' })} className="h-9 rounded-xl border border-accent-border bg-accent-surface px-3 text-xs font-semibold text-accent-text">Reopen</button>}<button onClick={() => askDelete('project', selected, async () => { await deleteProject(selected.id); setSelectedId(null) })} className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:hover:bg-rose-950/40" title="Delete project"><Trash2 className="h-4 w-4" /></button></div></> : <span className="text-sm text-slate-500">Select or create a project</span>}
      </div>
    </div>

    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[264px_minmax(0,1fr)]">
      <aside className="min-h-0 overflow-y-auto border-b border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 lg:border-b-0 lg:border-r" aria-label="Projects">
        <div className="flex h-[60px] items-center justify-between gap-2 px-3"><Select value={statusFilter} onChange={setStatusFilter} options={[{ value: 'open', label: 'Open projects' }, { value: 'all', label: 'All projects' }, { value: 'planning', label: 'Planning' }, { value: 'in_progress', label: 'In progress' }, { value: 'on_hold', label: 'On hold' }, { value: 'completed', label: 'Completed' }]} ariaLabel="Filter projects" className="min-w-0 flex-1" triggerClassName="!h-9 !rounded-xl text-xs font-semibold" menuClassName="w-44" /><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{filteredProjects.length}</span></div>
        {loading ? <p className="p-5 text-center text-sm text-slate-500">Loading projects…</p> : filteredProjects.length ? <div className="space-y-1 px-2 pb-2">{filteredProjects.map(project => {
          const ownTasks = tasks.filter(task => task.project_id === project.id), done = ownTasks.filter(task => task.status === 'completed').length
          const projectProgress = ownTasks.length ? Math.round(done / ownTasks.length * 100) : Number(project.progress || 0)
            return <button key={project.id} onClick={() => setSelectedId(project.id)} className={`relative flex min-h-[58px] w-full flex-col justify-center gap-1.5 rounded-xl px-3 py-2 text-left transition-colors ${selectedId === project.id ? 'bg-accent-surface shadow-sm ring-1 ring-inset ring-accent-border/60' : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'}`}><span className={`line-clamp-1 text-xs font-semibold ${selectedId === project.id ? 'text-accent-text' : 'text-slate-800 dark:text-slate-200'}`}>{project.title}</span><span className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400"><span className={`h-1.5 w-1.5 rounded-full ${(STATUS[project.status] || STATUS.planning)[1]}`} />{(STATUS[project.status] || STATUS.planning)[0]}<span className="ml-auto">{projectProgress}%</span></span><span className="h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className="block h-full rounded-full bg-accent-solid" style={{ width: `${Math.min(projectProgress, 100)}%` }} /></span></button>
        })}</div> : <p className="px-4 py-8 text-center text-sm text-slate-500">No projects in this view.</p>}
      </aside>

      <main className="m-3 flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        {!selected ? <div className="flex flex-1 flex-col items-center justify-center text-center"><FolderKanban className="h-8 w-8 text-slate-300" /><p className="mt-3 text-sm font-semibold text-slate-700">No project selected</p><p className="mt-1 text-xs text-slate-500">Choose a project or create a new one.</p></div> : <>
          <div className="flex min-h-12 flex-none flex-wrap items-center gap-2 border-b border-slate-100 bg-accent-surface/30 px-4 py-2 dark:border-slate-800 dark:bg-slate-900">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-2 py-1 text-[11px] font-semibold text-violet-700 dark:bg-violet-950/50 dark:text-violet-300"><Flag className="h-3.5 w-3.5" />{(PRIORITY[selected.priority] || PRIORITY.medium)[0]}</span>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-semibold ${selected.deadline && selected.status !== 'completed' && isOverdue(selected.deadline) ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}><CalendarDays className="h-3.5 w-3.5" />{selected.deadline ? formatDate(selected.deadline) : 'No deadline'}</span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300"><Clock3 className="h-3.5 w-3.5" />{projectTasks.length - completedTasks} open tasks</span>
              <div className="ml-auto flex w-44 items-center gap-2"><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className="block h-full rounded-full bg-accent-solid" style={{ width: `${Math.min(progress, 100)}%` }} /></span><span className="text-[11px] font-semibold text-accent-text">{progress}%</span></div>
          </div>
          {actionError && <p className="mx-5 mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{actionError}</p>}
          <div className="flex h-12 flex-none items-center border-b border-slate-100 bg-white px-4 dark:border-slate-800 dark:bg-slate-900"><div className="relative grid h-9 w-[330px] grid-cols-3 rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800"><span className={`absolute bottom-0.5 left-0.5 top-0.5 w-[calc((100%-0.25rem)/3)] rounded-[10px] bg-accent-solid shadow-sm transition-transform duration-200 ${tab === 'tasks' ? 'translate-x-full' : tab === 'pages' ? 'translate-x-[200%]' : 'translate-x-0'}`} />{[['overview', 'Overview', Circle, null], ['tasks', 'Tasks', ListTodo, projectTasks.length], ['pages', 'Pages', FileText, linkedPages.length]].map(([value, label, Icon, count]) => <button key={value} onClick={() => setTab(value)} className={`relative z-10 inline-flex min-w-0 items-center justify-center gap-1.5 rounded-[10px] px-2 text-xs font-semibold transition-colors ${tab === value ? 'text-accent-foreground' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'}`}><Icon className="h-3.5 w-3.5" /><span className="truncate">{label}</span>{count != null && <span className={`rounded-full px-1.5 py-0.5 text-[9px] ${tab === value ? 'bg-white/20' : 'bg-white/70 dark:bg-slate-700'}`}>{count}</span>}</button>)}</div></div>
          <section className="no-scrollbar min-h-0 flex-1 overflow-y-auto bg-slate-50 p-3 dark:bg-slate-950">
            {tab === 'overview' && <Overview project={selected} tasks={projectTasks} pages={linkedPages} onEdit={() => setProjectModal({ open: true, mode: 'edit', project: selected })} onAddTask={() => setTaskPanel({ open: true, task: null, mode: 'create' })} onOpenTask={task => setTaskPanel({ open: true, task, mode: 'edit' })} onToggleTask={toggleTask} onTasks={() => setTab('tasks')} onPages={() => setTab('pages')} />}
            {tab === 'tasks' && <TasksPanel tasks={visibleTasks} filter={taskFilter} setFilter={setTaskFilter} onAdd={() => setTaskPanel({ open: true, task: null, mode: 'create' })} onOpen={task => setTaskPanel({ open: true, task, mode: 'edit' })} onToggle={toggleTask} onDelete={task => askDelete('task', task, () => deleteTask(task.id))} />}
            {tab === 'pages' && <PagesPanel pages={linkedPages} selectedPage={selectedPage} setSelectedPageId={setSelectedPageId} pagesLoading={pagesLoading} pickerOpen={pagePickerOpen} setPickerOpen={setPagePickerOpen} pageSearch={pageSearch} setPageSearch={setPageSearch} availablePages={availablePages} busy={busy} onLink={linkPage} onUnlink={unlinkPage} onOpen={page => onOpenPage?.(page)} onNew={openPagesForProject} />}
          </section>
        </>}
      </main>
    </div>

    <ProjectModal isOpen={projectModal.open} mode={projectModal.mode} project={projectModal.project} onClose={() => setProjectModal(v => ({ ...v, open: false }))} onSave={savedProject => { upsertProject(savedProject); setSelectedId(savedProject.id) }} onDelete={projectModal.mode === 'edit' ? async id => { const response = await deleteProject(id); if (response.success && selectedId === id) setSelectedId(null); return response } : null} />
    <TaskSidePanel isOpen={taskPanel.open} onClose={() => setTaskPanel(v => ({ ...v, open: false }))} task={taskPanel.task} mode={taskPanel.mode} projects={projects} initialProjectId={selected?.id} onSave={() => setTaskPanel(v => ({ ...v, open: false }))} onUpdateTask={updateTask} onCreateTask={createTask} onDelete={deleteTask} runningActivity={runningActivity} onActivityStarted={onActivityStarted} onActivityStopped={onActivityStopped} />
    <ConfirmModal isOpen={!!confirm.open} {...confirm} onCancel={() => setConfirm({ open: false })} />
  </div>
}

function Overview({ project, tasks, pages, onEdit, onAddTask, onOpenTask, onToggleTask, onTasks, onPages }) {
  const open = tasks.filter(task => task.status !== 'completed')
  const card = 'overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900'
  return <div className="mx-auto grid max-w-6xl gap-3 xl:grid-cols-[minmax(0,1fr)_320px]"><div className="space-y-3"><div className={`${card} p-4`}><div className="flex min-h-8 items-center justify-between"><h2 className="text-xs font-semibold text-slate-800 dark:text-slate-100">Project brief</h2><button onClick={onEdit} className="h-8 rounded-xl px-3 text-xs font-semibold text-accent-text hover:bg-accent-surface">Edit</button></div><p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-600 dark:text-slate-300">{project.description || 'Add a short description that defines the outcome, scope, and what done looks like.'}</p></div><div className={card}><div className="flex min-h-12 items-center justify-between px-4"><div><h2 className="text-xs font-semibold">Next actions</h2><p className="text-[11px] text-slate-500">The work that moves this project forward.</p></div><button onClick={onAddTask} className="inline-flex h-8 items-center gap-1 rounded-xl bg-accent-solid px-3 text-xs font-semibold text-accent-foreground hover:bg-accent-solid-hover"><Plus className="h-3.5 w-3.5" /> Add task</button></div><div className="space-y-1 p-2">{open.slice(0, 5).map(task => <TaskRow key={task.id} task={task} onToggle={onToggleTask} onOpen={() => onOpenTask(task)} />)}</div>{!open.length && <Empty icon={CheckCircle2} title="No open tasks" copy="Add the next action for this project." />}{open.length > 5 && <button onClick={onTasks} className="m-3 h-8 rounded-xl px-3 text-xs font-semibold text-accent-text hover:bg-accent-surface">View all open tasks →</button>}</div></div><aside className={`${card} self-start`}><div className="flex min-h-12 items-center justify-between px-4"><div><h2 className="text-xs font-semibold">Linked pages</h2><p className="text-[11px] text-slate-500">Plans, notes, and decisions</p></div><button onClick={onPages} className="h-8 rounded-xl px-3 text-xs font-semibold text-accent-text hover:bg-accent-surface">Manage</button></div><div className="space-y-1 p-2">{pages.slice(0, 5).map(page => <button key={page.id} onClick={onPages} className="flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800"><FileText className="h-4 w-4 text-accent-text" /><span className="min-w-0 flex-1 truncate text-xs font-medium">{page.title}</span></button>)}</div>{!pages.length && <Empty icon={FileText} title="No linked pages" copy="Connect project notes and plans here." />}</aside></div>
}

function TasksPanel({ tasks, filter, setFilter, onAdd, onOpen, onToggle, onDelete }) { return <div className="mx-auto max-w-5xl overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900"><div className="flex min-h-12 flex-wrap items-center justify-between gap-3 px-3"><div className="flex gap-1 rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800">{[['open', 'Open'], ['todo', 'To do'], ['in_progress', 'In progress'], ['completed', 'Completed'], ['all', 'All']].map(([value, label]) => <button key={value} onClick={() => setFilter(value)} className={`h-8 rounded-[10px] px-3 text-xs font-semibold ${filter === value ? 'bg-white text-accent-text shadow-sm dark:bg-slate-700' : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'}`}>{label}</button>)}</div><button onClick={onAdd} className="inline-flex h-8 items-center gap-1 rounded-xl bg-accent-solid px-3 text-xs font-semibold text-accent-foreground hover:bg-accent-solid-hover"><Plus className="h-3.5 w-3.5" /> Add task</button></div><div className="space-y-1 p-2">{tasks.map(task => <TaskRow key={task.id} task={task} onToggle={onToggle} onOpen={() => onOpen(task)} onDelete={() => onDelete(task)} />)}</div>{!tasks.length && <Empty icon={ListTodo} title="No tasks in this view" copy="Add a task or choose another filter." />}</div> }

function PagesPanel({ pages, pagesLoading, pickerOpen, setPickerOpen, pageSearch, setPageSearch, availablePages, busy, onLink, onUnlink, onOpen, onNew }) {
  return <div className="mx-auto max-w-5xl overflow-visible rounded-xl border border-slate-200 bg-white">
    <div className="relative z-10 flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
      <div><h2 className="text-sm font-semibold text-slate-900">Linked pages</h2><p className="mt-0.5 text-xs text-slate-500">{pages.length} {pages.length === 1 ? 'page' : 'pages'} connected to this project</p></div>
      <div className="flex items-center gap-2">
        <button onClick={onNew} className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Plus className="h-3.5 w-3.5" /> New in Pages</button>
      <div className="relative"><button onClick={() => setPickerOpen(!pickerOpen)} disabled={busy} className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-accent-solid px-3 text-xs font-semibold text-accent-foreground hover:bg-accent-solid-hover disabled:opacity-50"><Link2 className="h-3.5 w-3.5" /> Link page</button>{pickerOpen && <div className="absolute right-0 top-10 z-30 w-72 rounded-lg border border-slate-200 bg-white p-2 shadow-xl"><div className="flex items-center gap-2"><input value={pageSearch} onChange={e => setPageSearch(e.target.value)} placeholder="Find an unassigned page" autoFocus className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 text-xs outline-none focus:border-accent-focus" /><button onClick={() => setPickerOpen(false)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-slate-100"><X className="h-3.5 w-3.5" /></button></div><div className="mt-2 max-h-64 overflow-y-auto">{pagesLoading ? <p className="p-3 text-xs text-slate-500">Loading pages…</p> : availablePages.length ? availablePages.map(page => <button key={page.id} onClick={() => onLink(page)} className="flex min-h-8 w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-accent-surface"><FileText className="h-3.5 w-3.5 text-slate-400" /><span className="truncate">{page.title}</span></button>) : <p className="p-3 text-xs text-slate-500">No unassigned pages found.</p>}</div></div>}</div>
      </div>
    </div>
      {pages.length ? <div className="space-y-1 px-2 pb-2">{pages.map(page => <div key={page.id} className="group flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-slate-50"><span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-accent-surface text-accent-text"><FileText className="h-4 w-4" /></span><button onClick={() => onOpen(page)} className="min-w-0 flex-1 text-left"><span className="block truncate text-sm font-semibold text-slate-800 group-hover:text-accent-text">{page.title}</span><span className="mt-0.5 block text-xs capitalize text-slate-500">{(page.page_type || 'general').replace('_', ' ')} · {(page.status || 'active').replace('_', ' ')}</span></button><span className="hidden text-xs text-slate-400 sm:block">Updated {formatDateShort(page.updated_at)}</span><button onClick={() => onOpen(page)} className="h-8 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 opacity-0 transition-opacity hover:border-accent-border hover:text-accent-text group-hover:opacity-100 group-focus-within:opacity-100">Open</button><button onClick={() => onUnlink(page)} disabled={busy} className="grid h-8 w-8 place-items-center rounded-xl text-slate-400 opacity-0 transition-opacity hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100 group-focus-within:opacity-100" title="Unlink page"><Unlink2 className="h-3.5 w-3.5" /></button></div>)}</div> : <div className="flex min-h-52 flex-col items-center justify-center text-center"><FileText className="h-7 w-7 text-slate-300" /><p className="mt-3 text-sm font-semibold text-slate-700">No linked pages</p><p className="mt-1 max-w-sm text-xs text-slate-500">Create project notes in Pages, or link an existing unassigned page.</p></div>}
  </div>
}

function TaskRow({ task, onToggle, onOpen, onDelete }) { const priority = PRIORITY[task.priority] || PRIORITY.medium; return <div className="group flex min-h-12 items-center gap-3 rounded-xl px-3 py-2 hover:bg-accent-surface/60 dark:hover:bg-slate-800"><button onClick={() => onToggle(task)} className={`grid h-5 w-5 flex-none place-items-center rounded-full border ${task.status === 'completed' ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 text-transparent dark:border-slate-600'}`}><Check className="h-3 w-3" /></button><button onClick={onOpen} className={`min-w-0 flex-1 truncate text-left text-xs font-semibold hover:text-accent-text ${task.status === 'completed' ? 'text-slate-400 line-through' : 'text-slate-800 dark:text-slate-200'}`}>{task.title}</button><span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-300"><span className={`h-1.5 w-1.5 rounded-full ${priority[1]}`} />{priority[0]}</span>{task.due_date && <span className="hidden rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-300 sm:inline">{formatDate(task.due_date)}</span>}{onDelete && <button onClick={onDelete} className="grid h-8 w-8 place-items-center rounded-xl text-slate-300 opacity-0 hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100 dark:hover:bg-rose-950/40"><Trash2 className="h-3.5 w-3.5" /></button>}</div> }
function Empty({ icon: Icon, title, copy }) { return <div className="flex min-h-40 flex-col items-center justify-center px-5 py-7 text-center"><Icon className="h-6 w-6 text-slate-300" /><p className="mt-3 text-sm font-semibold text-slate-700">{title}</p><p className="mt-1 text-xs text-slate-500">{copy}</p></div> }

export default ProjectsPage
