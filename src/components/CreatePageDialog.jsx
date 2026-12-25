import { useEffect, useMemo, useState } from 'react'
import { FilePlus2, FolderOpen, Layers3, X } from 'lucide-react'
import Select from './ui/Select'

function CreatePageDialog({ isOpen, onClose, projects = [], areas = [], onCreate }) {
  const [projectId, setProjectId] = useState('')
  const [areaId, setAreaId] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isOpen) return
    setProjectId(projects[0] ? String(projects[0].id) : '')
    setAreaId('')
    setSaving(false)
    setError('')
  }, [isOpen, projects])

  const availableAreas = useMemo(() => areas.filter(area => String(area.project_id) === projectId), [areas, projectId])

  const changeProject = value => {
    setProjectId(String(value))
    setAreaId('')
  }

  const createPage = async () => {
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const response = await onCreate?.({
        project_id: projectId ? Number(projectId) : null,
        area_id: areaId ? Number(areaId) : null,
        title: 'Untitled Page',
        content: '',
        page_type: 'general',
        status: 'active',
        sort_order: 0,
        meeting_id: null,
      })
      if (response?.success === false) setError(response.error || 'Could not create the page.')
    } catch (createError) {
      setError(createError?.message || 'Could not create the page.')
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    if (!isOpen) return undefined
    const handleKeyDown = event => {
      if (event.key === 'Escape') onClose?.()
      if (event.key === 'Enter') { event.preventDefault(); void createPage() }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, projectId, areaId, saving])

  if (!isOpen) return null

  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4" onMouseDown={event => { if (event.target === event.currentTarget) onClose?.() }}>
    <div role="dialog" aria-modal="true" aria-labelledby="create-page-title" className="w-full max-w-md overflow-visible rounded-xl bg-white p-3 shadow-2xl ring-1 ring-inset ring-slate-200/80 dark:bg-slate-900 dark:ring-slate-700">
      <div className="flex h-11 items-center gap-3 px-1">
        <span className="grid h-8 w-8 flex-none place-items-center rounded-xl bg-accent-solid text-accent-foreground shadow-sm"><FilePlus2 className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1"><h2 id="create-page-title" className="text-sm font-semibold text-slate-900 dark:text-white">Create a new page</h2><p className="text-[11px] text-slate-500">Choose where the page should live.</p></div>
        <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close"><X className="h-4 w-4" /></button>
      </div>

      <div className="mt-2 space-y-2 rounded-xl bg-slate-50 p-2.5 dark:bg-slate-950/60">
        <label className="grid grid-cols-[92px_1fr] items-center gap-3 text-xs font-semibold text-slate-500"><span className="inline-flex items-center gap-1.5"><FolderOpen className="h-3.5 w-3.5 text-accent-text" />Project</span><Select value={projectId} onChange={changeProject} options={[{ value: '', label: 'No project' }, ...projects.map(project => ({ value: String(project.id), label: project.title }))]} ariaLabel="Page project" triggerClassName="!h-9 !rounded-xl text-xs font-semibold shadow-sm" menuClassName="w-full rounded-xl" /></label>
        <label className="grid grid-cols-[92px_1fr] items-center gap-3 text-xs font-semibold text-slate-500"><span className="inline-flex items-center gap-1.5"><Layers3 className="h-3.5 w-3.5 text-accent-text" />Section</span><Select value={areaId} onChange={value => setAreaId(String(value))} options={[{ value: '', label: 'No section' }, ...availableAreas.map(area => ({ value: String(area.id), label: area.title }))]} ariaLabel="Page section" disabled={!projectId} triggerClassName="!h-9 !rounded-xl text-xs font-semibold shadow-sm" menuClassName="w-full rounded-xl" /></label>
      </div>

      {error && <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600 dark:bg-rose-950/40 dark:text-rose-300">{error}</p>}
      <div className="mt-3 flex items-center justify-end gap-2"><button type="button" onClick={onClose} className="h-9 rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300">Cancel</button><button type="button" onClick={createPage} disabled={saving} className="inline-flex h-9 min-w-24 items-center justify-center rounded-xl bg-accent-solid px-4 text-xs font-semibold text-accent-foreground hover:bg-accent-solid-hover disabled:opacity-50">{saving ? 'Creating…' : 'Next'}</button></div>
    </div>
  </div>
}

export default CreatePageDialog
