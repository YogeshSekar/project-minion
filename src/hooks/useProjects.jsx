import { useState, useEffect } from 'react'
import {
  getProjects,
  createProject as createProjectService,
  updateProject as updateProjectService,
  deleteProject as deleteProjectService
} from '../services/projectService'
import { playSound } from '../services/soundService'
import { notifyEntityChange, useUndo } from '../contexts/UndoContext'

function useProjects() {
  const { offerUndo, isPending } = useUndo()
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadProjects = async () => {
    setLoading(true)
    setError(null)
    const response = await getProjects()
    if (response.success) {
      setProjects((response.data || []).filter(project => !isPending(`project:${project.id}`)))
    } else {
      setError(response.error)
    }
    setLoading(false)
  }

  const handleCreateProject = async (payload) => {
    const response = await createProjectService(payload)
    if (response.success) {
      void playSound('delete')
      await loadProjects()
    } else {
      setError(response.error)
    }
    return response
  }

  const handleUpdateProject = async (payload) => {
    const previousProject = payload.id ? projects.find(project => String(project.id) === String(payload.id)) : null
    const response = await updateProjectService(payload)
    if (response.success) {
      await loadProjects()
      notifyEntityChange({ entity: 'project', type: 'updated', item: response.data || { ...previousProject, ...payload } })
      if (payload.status === 'completed' && previousProject?.status !== 'completed') {
        offerUndo({ message: `Completed “${previousProject.title}”`, undo: async () => {
          const restored = await updateProjectService(previousProject)
          if (restored.success) notifyEntityChange({ entity: 'project', type: 'updated', item: restored.data || previousProject })
        } })
      }
    } else {
      setError(response.error)
    }
    return response
  }

  const handleDeleteProject = async (id) => {
    const project = projects.find(item => String(item.id) === String(id))
    if (!project) return { success: false, error: 'Project not found' }
    setProjects(current => current.filter(item => String(item.id) !== String(id)))
    notifyEntityChange({ entity: 'project', type: 'delete-pending', id })
    void playSound('delete')
    offerUndo({ message: `Deleted “${project.title}”`, pendingKey: `project:${id}`,
      commit: () => deleteProjectService(id),
      undo: async () => notifyEntityChange({ entity: 'project', type: 'restored', item: project }),
      onCommitError: error => { setError(error.message); notifyEntityChange({ entity: 'project', type: 'restored', item: project }) }
    })
    return { success: true, data: project }
  }

  const upsertProject = project => {
    if (!project?.id) return
    setProjects(current => {
      const exists = current.some(item => String(item.id) === String(project.id))
      return exists
        ? current.map(item => String(item.id) === String(project.id) ? project : item)
        : [project, ...current]
    })
  }

  useEffect(() => {
    loadProjects()
  }, [])

  useEffect(() => {
    const sync = event => {
      const change = event.detail
      if (change?.entity !== 'project') return
      if (change.type === 'delete-pending') setProjects(current => current.filter(item => String(item.id) !== String(change.id)))
      if (change.type === 'restored' || change.type === 'updated') setProjects(current => {
        const exists = current.some(item => String(item.id) === String(change.item.id))
        return exists ? current.map(item => String(item.id) === String(change.item.id) ? change.item : item) : [change.item, ...current]
      })
    }
    window.addEventListener('entity-change', sync)
    return () => window.removeEventListener('entity-change', sync)
  }, [])

  useEffect(() => {
    const syncProject = event => {
      const project = event.detail
      if (!project?.id) return
      setProjects(current => current.some(item => String(item.id) === String(project.id))
        ? current.map(item => String(item.id) === String(project.id) ? project : item)
        : [project, ...current])
    }
    window.addEventListener('projects-change', syncProject)
    return () => window.removeEventListener('projects-change', syncProject)
  }, [])

  return {
    projects,
    loading,
    error,
    loadProjects,
    upsertProject,
    createProject: handleCreateProject,
    updateProject: handleUpdateProject,
    deleteProject: handleDeleteProject
  }
}

export default useProjects
