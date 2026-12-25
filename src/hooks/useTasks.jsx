import { useState, useEffect, useCallback } from 'react'
import {
  getTasks,
  createTask as createTaskService,
  updateTask as updateTaskService,
  deleteTask as deleteTaskService
} from '../services/taskService'
import { playSound } from '../services/soundService'
import { notifyEntityChange, useUndo } from '../contexts/UndoContext'

function useTasks() {
  const { offerUndo, isPending } = useUndo()
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadTasks = useCallback(async () => {
    setLoading(true)
    setError(null)
    const response = await getTasks()
    if (response.success) {
      setTasks((response.data || []).filter(task => !isPending(`task:${task.id}`)))
    } else {
      setError(response.error)
    }
    setLoading(false)
  }, [])

  const handleCreateTask = async (payload) => {
    const response = await createTaskService(payload)
    if (response.success) {
      await loadTasks()
    } else {
      setError(response.error)
    }
    return response
  }

  const handleUpdateTask = async (payload) => {
    const previousTask = payload.id ? tasks.find(task => task.id === payload.id) : null
    const response = await updateTaskService(payload)
    if (response.success) {
      if (payload.status === 'completed' && previousTask?.status !== 'completed') void playSound('complete')
      // Update local state immediately for better UX
      // Match tasks by id field from backend
      setTasks(prevTasks =>
        prevTasks.map(task => {
          if (payload.id) {
            return task.id === payload.id ? { ...task, ...payload } : task
          }
          return task
        })
      )
      // Then refresh from server to ensure consistency
      await loadTasks()
      notifyEntityChange({ entity: 'task', type: 'updated', item: response.data || { ...previousTask, ...payload } })
      if (payload.status === 'completed' && previousTask?.status !== 'completed') {
        offerUndo({
          message: `Completed “${previousTask.title}”`,
          undo: async () => {
            const restored = await updateTaskService(previousTask)
            if (restored.success) notifyEntityChange({ entity: 'task', type: 'updated', item: restored.data || previousTask })
          }
        })
      }
    } else {
      setError(response.error)
    }
    return response
  }

  const handleDeleteTask = async (id) => {
    const task = tasks.find(item => String(item.id) === String(id))
    if (!task) return { success: false, error: 'Task not found' }
    const key = `task:${id}`
    setTasks(current => current.filter(item => String(item.id) !== String(id)))
    notifyEntityChange({ entity: 'task', type: 'delete-pending', id })
    void playSound('delete')
    offerUndo({
      message: `Deleted “${task.title}”`, pendingKey: key,
      commit: () => deleteTaskService(id),
      undo: async () => notifyEntityChange({ entity: 'task', type: 'restored', item: task }),
      onCommitError: error => { setError(error.message); notifyEntityChange({ entity: 'task', type: 'restored', item: task }) }
    })
    return { success: true, data: task }
  }

  // TODO: handleCompleteTaskOccurrence function removed during final cleanup
// No longer using occurrence-based architecture

  useEffect(() => {
    loadTasks()
  }, [loadTasks])

  useEffect(() => {
    const sync = event => {
      const change = event.detail
      if (change?.entity !== 'task') return
      if (change.type === 'delete-pending') setTasks(current => current.filter(item => String(item.id) !== String(change.id)))
      if (change.type === 'restored' || change.type === 'updated') setTasks(current => {
        const exists = current.some(item => String(item.id) === String(change.item.id))
        return exists ? current.map(item => String(item.id) === String(change.item.id) ? change.item : item) : [change.item, ...current]
      })
    }
    window.addEventListener('entity-change', sync)
    return () => window.removeEventListener('entity-change', sync)
  }, [])

  return {
    tasks,
    loading,
    error,
    loadTasks,
    createTask: handleCreateTask,
    updateTask: handleUpdateTask,
    deleteTask: handleDeleteTask,
    // TODO: completeTaskOccurrence removed during final cleanup
    // No longer using occurrence-based architecture
  }
}

export default useTasks
