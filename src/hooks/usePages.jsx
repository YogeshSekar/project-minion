import { useCallback, useEffect, useState } from 'react'
import {
  createPage as createPageService,
  deletePage as deletePageService,
  getPages,
  updatePage as updatePageService
} from '../services/pageService'
import { playSound } from '../services/soundService'
import { notifyEntityChange, useUndo } from '../contexts/UndoContext'

const sortPages = pages => [...pages].sort((a, b) =>
  a.sort_order - b.sort_order || new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
)

function usePages() {
  const { offerUndo, isPending } = useUndo()
  const [pages, setPages] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadPages = useCallback(async () => {
    setLoading(true)
    setError(null)
    const response = await getPages()
    if (response.success) setPages(sortPages((response.data || []).filter(page => !isPending(`page:${page.id}`))))
    else setError(response.error || 'Could not load pages')
    setLoading(false)
    return response
  }, [])

  const createPage = async payload => {
    setError(null)
    const response = await createPageService(payload)
    if (response.success && response.data) {
      setPages(current => sortPages([...current, response.data]))
    } else {
      setError(response.error || 'Could not create page')
    }
    return response
  }

  const updatePage = async payload => {
    setError(null)
    const response = await updatePageService(payload)
    if (response.success && response.data) {
      setPages(current => sortPages(current.map(page => page.id === response.data.id ? response.data : page)))
    } else {
      setError(response.error || 'Could not update page')
    }
    return response
  }

  const deletePage = async id => {
    setError(null)
    const page = pages.find(item => String(item.id) === String(id))
    if (!page) return { success: false, error: 'Page not found' }
    setPages(current => current.filter(item => String(item.id) !== String(id)))
    notifyEntityChange({ entity: 'page', type: 'delete-pending', id })
    void playSound('delete')
    offerUndo({ message: `Deleted “${page.title}”`, pendingKey: `page:${id}`,
      commit: () => deletePageService(id),
      undo: async () => notifyEntityChange({ entity: 'page', type: 'restored', item: page }),
      onCommitError: error => { setError(error.message); notifyEntityChange({ entity: 'page', type: 'restored', item: page }) }
    })
    return { success: true, data: page }
  }

  useEffect(() => {
    loadPages()
  }, [loadPages])

  useEffect(() => {
    const sync = event => {
      const change = event.detail
      if (change?.entity !== 'page') return
      if (change.type === 'delete-pending') setPages(current => current.filter(item => String(item.id) !== String(change.id)))
      if (change.type === 'restored') setPages(current => sortPages(current.some(item => String(item.id) === String(change.item.id)) ? current : [...current, change.item]))
    }
    window.addEventListener('entity-change', sync)
    return () => window.removeEventListener('entity-change', sync)
  }, [])

  return { pages, loading, error, loadPages, createPage, updatePage, deletePage }
}

export default usePages
