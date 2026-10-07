import React, { useState, useEffect, useRef } from 'react'
import { X, Trash2, Check, Link2, Plus, Folder } from 'lucide-react'
import Dropdown from './ui/Dropdown'
import Select from './ui/Select'
import DatePickerField from './DatePickerField'
import TipTapEditor from './TipTapEditor'
import { getPages } from '../services/pageService'
import { getPageIdsForTask, linkTaskToPage, unlinkTaskFromPage } from '../services/pageTaskService'
import { formatDate } from '../utils/helpers'

function TaskSidePanel({ 
  isOpen, 
  onClose, 
  task = null, 
  initialOpenPages = false,
  onSave, 
  onUpdateTask,
  onCreateTask,
  mode = 'create',
  projects = [],
  initialProjectId = null,
  onRefreshProjects = null,
  onDelete = null
}) {
  const panelKey = `${mode}-${task?.id || 'new'}`
  
  useEffect(() => {
    if (isOpen) {
      const nextFormData = {
        title: task?.title || '',
        description: task?.description || '',
        priority: task?.priority || 'medium',
        project_id: task?.project_id || (mode === 'create' ? initialProjectId : null),
        status: task?.status || 'todo',
        due_date: task?.due_date || '',
        scheduled_date: task?.scheduled_date || '',
        is_recurring: task?.is_recurring === 1 || task?.is_recurring === true,
        recurrence_type: task?.recurrence_type || 'daily',
        recurrence_interval: task?.recurrence_interval || 1,
        estimated_minutes: task?.estimated_minutes || 0,
        actual_minutes: task?.actual_minutes || 0,
      }
      setFormData(nextFormData)
      initialFormSnapshotRef.current = JSON.stringify(nextFormData)
      setErrors({})
      setIsDeleting(false)
      setIsLoading(false)
      
    }
  }, [panelKey, isOpen, initialProjectId, mode])

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    priority: 'medium',
    project_id: null,
    status: 'todo',
    due_date: '',
    scheduled_date: '',
    is_recurring: false,
    recurrence_type: 'daily',
    recurrence_interval: 1,
    estimated_minutes: 0,
    actual_minutes: 0,
  })

  const [errors, setErrors] = useState({})
  const [isLoading, setIsLoading] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [recentProjectIds, setRecentProjectIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('tasks.recentProjectIds') || '[]')
    } catch {
      return []
    }
  })
  const [pages, setPages] = useState([])
  const [linkedPageIds, setLinkedPageIds] = useState([])
  const [pagesLoading, setPagesLoading] = useState(false)
  const [showPagePicker, setShowPagePicker] = useState(false)
  const [pageSearch, setPageSearch] = useState('')
  const originalPageIdsRef = useRef([])
  const createdTaskRef = useRef(null)
  const titleInputRef = useRef(null)
  const initialFormSnapshotRef = useRef(JSON.stringify(formData))
  const formDirty = JSON.stringify(formData) !== initialFormSnapshotRef.current
  const linksDirty = [...linkedPageIds].sort().join(',') !== [...originalPageIdsRef.current].sort().join(',')
  const isDirty = formDirty || linksDirty
  const canSave = formData.title.trim() && (mode === 'create' || isDirty) && !isLoading && !isDeleting && !pagesLoading

  useEffect(() => {
    if (!isOpen) return
    let current = true
    setPagesLoading(true)
    setShowPagePicker(initialOpenPages)
    setPageSearch('')
    setPages([])
    setLinkedPageIds([])
    originalPageIdsRef.current = []
    createdTaskRef.current = null
    Promise.all([getPages(), mode === 'edit' && task?.id ? getPageIdsForTask(task.id) : Promise.resolve({ success: true, data: [] })])
      .then(([pageResponse, linksResponse]) => {
        if (!current) return
        if (pageResponse.success) setPages(pageResponse.data || [])
        else setErrors(previous => ({ ...previous, pages: pageResponse.error || 'Could not load pages' }))
        if (linksResponse.success) {
          const ids = linksResponse.data || []
          setLinkedPageIds(ids)
          originalPageIdsRef.current = ids
        } else setErrors(previous => ({ ...previous, pages: linksResponse.error || 'Could not load linked pages' }))
        setPagesLoading(false)
      })
    return () => { current = false }
  }, [isOpen, panelKey])

  const savePageLinks = async taskId => {
    const original = originalPageIdsRef.current
    for (const pageId of linkedPageIds.filter(id => !original.includes(id))) {
      const response = await linkTaskToPage(pageId, taskId)
      if (!response.success) throw new Error(response.error || 'Could not link page')
    }
    for (const pageId of original.filter(id => !linkedPageIds.includes(id))) {
      const response = await unlinkTaskFromPage(pageId, taskId)
      if (!response.success) throw new Error(response.error || 'Could not unlink page')
    }
    originalPageIdsRef.current = linkedPageIds
  }

  // Focus title input when panel opens
  useEffect(() => {
    if (isOpen && titleInputRef.current) {
      titleInputRef.current.focus()
      // Place cursor at the end
      const length = titleInputRef.current.value.length
      titleInputRef.current.setSelectionRange(length, length)
    }
  }, [isOpen])

  const buildTaskPayload = () => {
    return {
      title: formData.title,
      description: formData.description,
      status: formData.status,
      priority: formData.priority,
      due_date: formData.due_date || null,
      scheduled_date: formData.scheduled_date || null,
      project_id: formData.project_id || null,
      is_recurring: formData.is_recurring ? 1 : 0,
      recurrence_type: formData.recurrence_type || null,
      recurrence_interval: formData.recurrence_interval || 1,
      estimated_minutes: formData.estimated_minutes || 0,
      actual_minutes: formData.actual_minutes || 0,
    }
  }

  const validateForm = () => {
    const newErrors = {}
    if (!formData.title.trim()) {
      newErrors.title = 'Task title is required'
    }
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e) => {
    e?.preventDefault()
    if (mode === 'edit' && !isDirty) return
    if (!validateForm()) {
      return
    }

    setIsLoading(true)
    try {
      if (mode === 'create') {
        const response = createdTaskRef.current || await onCreateTask(buildTaskPayload())
        if (response.success) {
          createdTaskRef.current = response
          await savePageLinks(response.data.id)
          onSave(response.data)
          onClose()
        } else {
          setErrors({ submit: response.error })
        }
      } else {
        // Update task with shared payload builder
        const taskPayload = {
          id: task.id,
          ...buildTaskPayload(),
        }
        const response = formDirty ? await onUpdateTask(taskPayload) : { success: true, data: task }
        if (!response.success) {
          setErrors({ submit: response.error })
          setIsLoading(false)
          return
        }

        if (response.success) {
          await savePageLinks(task.id)
          onSave(response.data)
          onClose()
        } else {
          setErrors({ submit: response.error })
        }
      }
    } catch (error) {
      setErrors({ submit: error.toString() })
    } finally {
      setIsLoading(false)
    }
  }

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }))
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }))
    }
  }

  const handleProjectChange = (projectId) => {
    handleChange('project_id', projectId)
    if (!projectId) return
    setRecentProjectIds(previous => {
      const next = [projectId, ...previous.filter(id => id !== projectId)].slice(0, 5)
      localStorage.setItem('tasks.recentProjectIds', JSON.stringify(next))
      return next
    })
  }

  const getPriorityColor = (priority) => {
    switch (priority) {
      case 'high': return 'border-red-200 bg-red-50 text-red-700'
      case 'medium': return 'border-amber-200 bg-amber-50 text-amber-700'
      case 'low': return 'border-emerald-200 bg-emerald-50 text-emerald-700'
      default: return 'border-slate-200 bg-slate-50 text-slate-600'
    }
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'completed': return 'border-emerald-200 bg-emerald-50 text-emerald-700'
      case 'in_progress': return 'border-amber-200 bg-amber-50 text-amber-700'
      case 'waiting': return 'border-violet-200 bg-violet-50 text-violet-700'
      default: return 'border-sky-200 bg-sky-50 text-sky-700'
    }
  }

  const getStatusLabel = (status) => {
    const labels = { todo: 'To Do', pending: 'To Do', in_progress: 'In Progress', waiting: 'Waiting', completed: 'Done' }
    return labels[status] || 'To Do'
  }

  const getSelectedProject = () => {
    return projects.find(p => p.id === formData.project_id)
  }

  const handleDelete = async () => {
    if (!task || !onDelete || isDeleting) return
    if (!window.confirm(`Delete “${task.title}”? This cannot be undone.`)) return
    setIsDeleting(true)
    setErrors(previous => ({ ...previous, submit: '' }))
    try {
      const response = await onDelete(task.id)
      if (response?.success === false) throw new Error(response.error || 'Could not delete task')
      onClose()
    } catch (error) {
      setErrors(previous => ({ ...previous, submit: error.toString() }))
    } finally {
      setIsDeleting(false)
    }
  }

  const requestClose = () => {
    if (isLoading || isDeleting) return
    if (isDirty && !window.confirm('Discard your unsaved changes?')) return
    onClose()
  }

  useEffect(() => {
    if (!isOpen) return undefined
    const handleKeyboardShortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault()
        if (canSave) handleSubmit()
      } else if (event.key === 'Escape' && !document.querySelector('[data-date-picker]')) {
        requestClose()
      }
    }
    document.addEventListener('keydown', handleKeyboardShortcut)
    return () => document.removeEventListener('keydown', handleKeyboardShortcut)
  }, [isOpen, canSave, isDirty, isLoading, isDeleting])

  if (!isOpen) return null

  const selectedProject = getSelectedProject()
  const linkedPages = pages.filter(page => linkedPageIds.includes(page.id))
  const matchingPages = pages.filter(page => page.title.toLowerCase().includes(pageSearch.toLowerCase()))
    .sort((a, b) => Number(b.project_id === formData.project_id) - Number(a.project_id === formData.project_id))
  const recentProjects = recentProjectIds.map(projectId => projects.find(project => project.id === projectId)).filter(Boolean)
  const quickProjects = [selectedProject, ...recentProjects, ...projects]
    .filter((project, index, list) => project && list.findIndex(item => item?.id === project.id) === index)
    .slice(0, 3)
  const toDateInput = (date) => {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }
  const todayDate = new Date()
  const tomorrowDate = new Date(todayDate)
  tomorrowDate.setDate(tomorrowDate.getDate() + 1)
  const descriptionIsEmpty = !formData.description || !formData.description.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()

  return (
    <React.Fragment>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[100] bg-slate-950/60 transition-opacity"
        onClick={requestClose}
      />
      
      <div role="dialog" aria-modal="true" aria-label={mode === 'create' ? 'New task' : 'Edit task'} className="fixed left-1/2 top-1/2 z-[110] flex h-[min(590px,calc(100vh-24px))] w-[920px] max-w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-inset ring-slate-200/80 animate-scale-in dark:bg-slate-900 dark:ring-slate-700">
        <div className="relative z-30 flex-shrink-0 bg-white p-2.5 dark:bg-slate-900">
          <div>
            <div className="flex h-10 items-center gap-2">
              <span className="grid h-8 w-8 flex-none place-items-center rounded-xl bg-accent-solid text-accent-foreground shadow-sm"><Plus className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1">
                <input ref={titleInputRef} type="text" value={formData.title} onChange={(e) => handleChange('title', e.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); if (canSave) handleSubmit() } }} placeholder="Add a new task…" className="w-full border-none bg-transparent text-sm font-semibold text-slate-800 outline-none placeholder:font-medium placeholder:text-slate-400 focus:ring-0 dark:text-slate-100" />
                {errors.title && <p className="mt-0.5 text-[10px] font-medium text-red-500">{errors.title}</p>}
              </div>
              {mode === 'edit' && task?.created_at && <span className="hidden text-[10px] font-medium text-slate-400 md:inline">Created {formatDate(task.created_at)}</span>}
              <span className="hidden text-[10px] font-medium text-slate-400 lg:inline">Enter to {mode === 'create' ? 'create' : 'save'}</span>
              <button onClick={requestClose} className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-white text-slate-500 shadow-sm transition-colors hover:bg-accent-surface hover:text-slate-900 dark:bg-slate-800 dark:hover:bg-slate-700 dark:hover:text-white" aria-label="Close panel" title="Close"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-2 flex h-8 items-center gap-2">
              <div className="flex items-center gap-1" aria-label="Schedule date">
                {[['today', todayDate], ['tomorrow', tomorrowDate]].map(([label, date]) => <button key={label} type="button" onClick={() => handleChange('scheduled_date', toDateInput(date))} className={`h-7 rounded-xl px-2.5 text-[11px] font-semibold capitalize transition-colors ${formData.scheduled_date === toDateInput(date) ? 'bg-white text-accent-text shadow-sm ring-1 ring-inset ring-accent-border/60 dark:bg-slate-800' : 'text-slate-500 hover:bg-white/60 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'}`}>{label}</button>)}
              </div>
              <span className="h-5 w-px bg-accent-border/70" />
              <div className="flex min-w-0 items-center gap-1" aria-label="Priority">
                {[['high', 'bg-rose-500'], ['medium', 'bg-amber-400'], ['low', 'bg-emerald-500']].map(([value, dot]) => <button key={value} type="button" onClick={() => handleChange('priority', value)} className={`inline-flex h-7 items-center gap-1.5 rounded-xl px-2 text-[11px] font-semibold capitalize transition-colors ${formData.priority === value ? 'bg-white text-slate-700 shadow-sm ring-1 ring-inset ring-accent-border/60 dark:bg-slate-800 dark:text-slate-200' : 'text-slate-500 hover:bg-white/60 dark:hover:bg-slate-800'}`}><span className={`h-1.5 w-1.5 rounded-full ${dot}`} />{value}</button>)}
              </div>
              <span className="h-5 w-px bg-accent-border/70" />
              <div className="flex min-w-0 items-center gap-1 overflow-hidden" aria-label="Suggested projects">
                {quickProjects.map(project => <button key={project.id} type="button" onClick={() => handleProjectChange(project.id)} title={project.title} className={`h-7 max-w-[150px] truncate rounded-xl px-2.5 text-[11px] font-semibold transition-colors ${formData.project_id === project.id ? 'bg-white text-accent-text shadow-sm ring-1 ring-inset ring-accent-border/60 dark:bg-slate-800' : 'text-slate-500 hover:bg-white/60 hover:text-slate-700 dark:hover:bg-slate-800'}`}>{project.title}</button>)}
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="relative z-20 min-h-0 flex-1 overflow-visible">
          <div className="flex h-full min-h-0">
{/* Left Column - Task Details */}
<div className="flex min-h-0 min-w-0 flex-1 flex-col border-r border-t border-slate-200/70 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
  {/* Description */}
  <div className="flex min-h-0 flex-1 flex-col">
        <div className="relative min-h-0 w-full flex-1 overflow-hidden rounded-xl bg-slate-50/70 dark:bg-slate-950/50">
      {descriptionIsEmpty && <span className="pointer-events-none absolute left-3 top-2.5 z-10 text-[11px] font-medium text-slate-400">Add a description…</span>}
      <TipTapEditor
        content={formData.description}
        onChange={(content) => handleChange('description', content)}
        editable={true}
        showToolbar={false}
        hideScrollbar={true}
      />
    </div>
  </div>

</div>

            {/* Right Column - Properties */}
            <div className="grid min-h-0 w-[42%] flex-none grid-cols-1 content-start gap-y-1 overflow-visible border-t border-slate-200/70 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">

              {/* Status */}
              <div className="col-start-1 row-start-1 grid min-h-10 grid-cols-[82px_1fr] items-center gap-2">
                <div className="text-xs font-semibold text-slate-500">Status</div>
                <div className="relative dropdown-container">
                  <Dropdown
                    trigger={
                      <button
                        className={`flex h-8 w-full items-center gap-2 rounded-xl border-0 px-2.5 text-xs font-semibold shadow-sm ring-1 ring-inset ring-accent-border/40 transition-colors ${getStatusColor(formData.status)}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          formData.status === 'todo' ? 'bg-blue-500' :
                          formData.status === 'in_progress' ? 'bg-yellow-500' :
                          formData.status === 'waiting' ? 'bg-purple-500' :
                          'bg-green-500'
                        }`}></span>
                        {getStatusLabel(formData.status)}
                      </button>
                    }
                    align="right"
                    className="w-full"
                  >
                    {[
                      { value: 'todo', label: 'To Do', color: 'bg-blue-500', bgColor: 'bg-blue-50 text-blue-600' },
                      { value: 'in_progress', label: 'In Progress', color: 'bg-yellow-500', bgColor: 'bg-yellow-50 text-yellow-600' },
                      { value: 'waiting', label: 'Waiting', color: 'bg-purple-500', bgColor: 'bg-purple-50 text-purple-600' },
                      { value: 'completed', label: 'Done', color: 'bg-green-500', bgColor: 'bg-green-50 text-green-600' }
                    ].map((status) => (
                      <button
                        key={status.value}
                        onClick={() => {
                          handleChange('status', status.value)
                        }}
                                  className={`flex min-h-8 w-full items-center gap-2 px-2 py-1.5 text-xs transition-colors ${formData.status === status.value ? 'bg-accent-surface text-accent-text' : 'text-slate-700 hover:bg-slate-50'}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${status.color}`}></span>
                        <span>{status.label}</span>
                      </button>
                    ))}
                  </Dropdown>
                </div>
              </div>

              {/* Project */}
              <div className="col-start-1 row-start-2 grid min-h-10 grid-cols-[82px_1fr] items-center gap-2">
                <div className="text-xs font-semibold text-slate-500">Project</div>
                <div className="relative min-w-0">
                  <Folder className="pointer-events-none absolute left-2.5 top-2 z-10 h-3.5 w-3.5 text-accent-text" />
                  <Select value={formData.project_id == null ? '' : String(formData.project_id)} onChange={value => handleProjectChange(value ? Number(value) : null)} options={[{ value: '', label: 'No project' }, ...projects.map(project => ({ value: String(project.id), label: project.title }))]} ariaLabel="Project" triggerClassName="!h-8 !rounded-xl border-accent-border/40 pl-8 text-xs font-semibold shadow-sm hover:bg-accent-surface" menuClassName="w-full rounded-xl" />
                </div>
              </div>

              {/* Linked pages */}
              <div className="col-start-1 row-start-3 grid min-h-10 grid-cols-[82px_1fr] items-start gap-2">
                <div className="pt-2 text-xs font-semibold text-slate-500">Pages</div>
                <div className="relative min-w-0">
                      <button type="button" onClick={() => setShowPagePicker(value => !value)} aria-expanded={showPagePicker} className="flex h-8 w-full items-center gap-1.5 rounded-xl bg-white px-2.5 text-left text-xs font-semibold text-slate-600 shadow-sm ring-1 ring-inset ring-accent-border/40 transition-colors hover:bg-accent-surface hover:text-accent-text dark:bg-slate-800 dark:text-slate-300">
                        <Link2 className="h-3.5 w-3.5 flex-none text-accent-text" />
                    <span className="truncate">{pagesLoading ? 'Loading pages…' : linkedPages.length === 1 ? linkedPages[0].title : linkedPages.length ? `${linkedPages.length} linked pages` : 'Link a page'}</span>
                  </button>
                  {showPagePicker && <div className="absolute left-0 top-9 z-[70] w-full min-w-[240px] rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-800">
                          <input value={pageSearch} onChange={event => setPageSearch(event.target.value)} placeholder="Search pages" className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none focus:border-accent-focus dark:border-slate-700 dark:bg-slate-900" />
                    <div className="no-scrollbar mt-1 max-h-36 overflow-y-auto">
                            {matchingPages.length ? matchingPages.map(page => <button key={page.id} type="button" onClick={() => setLinkedPageIds(current => current.includes(page.id) ? current.filter(id => id !== page.id) : [...current, page.id])} className="flex min-h-8 w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-xs text-slate-700 hover:bg-accent-surface dark:text-slate-200">
                              <span className={`grid h-3.5 w-3.5 flex-none place-items-center rounded border ${linkedPageIds.includes(page.id) ? 'border-accent-solid bg-accent-solid text-accent-foreground' : 'border-slate-300'}`}>{linkedPageIds.includes(page.id) && <Check className="h-2.5 w-2.5" />}</span>
                        <span className="truncate">{page.title}</span>
                      </button>) : <p className="px-2 py-2 text-xs text-slate-500">No matching pages</p>}
                    </div>
                  </div>}
                  {errors.pages && <p className="mt-1 text-xs text-red-600">{errors.pages}</p>}
                </div>
              </div>

              {/* Deadline */}
              <div className="col-start-1 row-start-4 grid min-h-10 grid-cols-[82px_1fr] items-center gap-2">
                <div className="text-xs font-semibold text-slate-500" title="The final deadline for completing this task">Deadline</div>
                <DatePickerField value={formData.due_date} onChange={date => handleChange('due_date', date)} placeholder="Not set" ariaLabel="Select task deadline" compact className="!h-8 !rounded-xl !border-0 !bg-white w-full text-xs shadow-sm ring-1 ring-inset ring-accent-border/40 dark:!bg-slate-800" />
              </div>

              {/* Schedule */}
              <div className="col-start-1 row-start-5 grid min-h-10 grid-cols-[82px_1fr] items-center gap-2">
                <div className="text-xs font-semibold text-slate-500" title="When you plan to work on this task">Schedule</div>
                <DatePickerField value={formData.scheduled_date} onChange={date => handleChange('scheduled_date', date)} placeholder="Not set" ariaLabel="Select task schedule date" compact className="!h-8 !rounded-xl !border-0 !bg-white w-full text-xs shadow-sm ring-1 ring-inset ring-accent-border/40 dark:!bg-slate-800" />
              </div>

              {/* Recurrence */}
              <div className="col-start-1 row-start-6 grid min-h-10 grid-cols-[82px_1fr] items-center gap-2">
                <div className="text-xs font-semibold text-slate-500">Repeat</div>
                <div className="flex h-8 items-center justify-between gap-2">
                  {!!formData.is_recurring && <Dropdown trigger={<button className="flex h-8 min-w-[130px] items-center gap-2 rounded-xl bg-accent-surface px-2.5 text-xs font-semibold text-accent-text ring-1 ring-inset ring-accent-border/60"><span className="h-1.5 w-1.5 rounded-full bg-accent-solid" />{formData.recurrence_type ? formData.recurrence_type.charAt(0).toUpperCase() + formData.recurrence_type.slice(1).replace('_', ' ') : 'Pattern'}</button>} align="right" className="w-[150px]">{[{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'bi_weekly', label: 'Bi Weekly' }, { value: 'weekdays_only', label: 'Weekdays Only' }, { value: 'monthly', label: 'Monthly' }].map(option => <button key={option.value} onClick={() => handleChange('recurrence_type', option.value)} className={`min-h-8 w-full rounded-lg px-2 py-1.5 text-left text-xs ${formData.recurrence_type === option.value ? 'bg-accent-surface text-accent-text' : 'text-slate-700 hover:bg-slate-50'}`}>{option.label}</button>)}</Dropdown>}
                  <button onClick={() => { const next = !formData.is_recurring; handleChange('is_recurring', next); if (!next) { handleChange('recurrence_type', ''); handleChange('recurrence_interval', 1) } }} className={`relative ml-auto inline-flex h-5 w-9 items-center rounded-full transition-colors ${formData.is_recurring ? 'bg-accent-solid' : 'bg-slate-300'}`}><span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${formData.is_recurring ? 'translate-x-5' : 'translate-x-1'}`} /></button>
                </div>
              </div>

              {/* Time Tracking */}
              <div className="col-start-1 row-start-7">
                <div className="grid min-h-10 grid-cols-[82px_1fr] items-center gap-2">
                  <div className="text-xs font-semibold text-slate-500">Estimated</div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      value={formData.estimated_minutes === 0 ? '0' : formData.estimated_minutes || ''}
                      onChange={(e) => {
                        const value = e.target.value
                        handleChange('estimated_minutes', value === '' ? 0 : parseInt(value) || 0)
                      }}
                      placeholder="0"
                      min="0"
                                          className="h-8 w-16 rounded-xl border-0 bg-white px-2.5 text-xs font-semibold text-slate-600 shadow-sm outline-none ring-1 ring-inset ring-accent-border/40 focus:ring-2 focus:ring-accent-focus/30 dark:bg-slate-800 dark:text-slate-300"
                    />
                    <span className="text-xs text-slate-500">minutes</span>
                  </div>
                </div>
                
                {mode === 'edit' && (
                  <div className="grid min-h-10 grid-cols-[82px_1fr] items-center gap-2">
                    <div className="text-xs font-semibold text-slate-500">Actual time</div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        value={formData.actual_minutes === 0 ? '0' : formData.actual_minutes || ''}
                        onChange={(e) => {
                          const value = e.target.value
                          handleChange('actual_minutes', value === '' ? 0 : parseInt(value) || 0)
                        }}
                        placeholder="0"
                        min="0"
                                          className="h-8 w-16 rounded-xl border-0 bg-white px-2.5 text-xs font-semibold text-slate-600 shadow-sm outline-none ring-1 ring-inset ring-accent-border/40 focus:ring-2 focus:ring-accent-focus/30 dark:bg-slate-800 dark:text-slate-300"
                      />
                      <span className="text-xs text-slate-500">minutes</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="relative z-10 flex-shrink-0 border-t border-slate-200/70 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
          {errors.submit && <p className="mb-2 text-right text-xs font-medium text-red-600">{errors.submit}</p>}
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              {mode === 'edit' && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isLoading || isDeleting}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-50 px-3 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-rose-950/50 dark:text-rose-300"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {isDeleting ? 'Deleting…' : 'Delete'}
                </button>
              )}
              {isDirty && <span className="truncate text-xs font-medium text-amber-600">Unsaved changes</span>}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={requestClose}
                disabled={isLoading || isDeleting}
                className="h-9 rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!canSave}
              className="inline-flex h-9 min-w-[112px] items-center justify-center gap-1.5 rounded-xl bg-accent-solid px-3 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent-solid-hover disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-slate-700"
                title="Save task (Ctrl+Enter)"
              >
                {isLoading ? (
                  <>
                    <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white"></div>
                    Saving…
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" />
                    {mode === 'create' ? 'Create Task' : 'Save Changes'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
      </React.Fragment>
    )
  }

export default TaskSidePanel
