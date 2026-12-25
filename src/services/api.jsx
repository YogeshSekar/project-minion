import { invoke } from '@tauri-apps/api/core'

// Coalesce identical reads made by independently mounted hooks. The short TTL
// prevents startup fan-out without turning this module into a long-lived store.
const readCache = new Map()
const cachedInvoke = (key, command, args, ttl = 1000) => {
  const now = Date.now()
  const cached = readCache.get(key)
  if (cached && (cached.pending || cached.expiresAt > now)) return cached.promise

  const entry = { pending: true, expiresAt: now + ttl }
  entry.promise = invoke(command, args)
    .then(result => {
      entry.pending = false
      entry.expiresAt = Date.now() + ttl
      return result
    })
    .catch(error => {
      if (readCache.get(key) === entry) readCache.delete(key)
      throw error
    })
  readCache.set(key, entry)
  return entry.promise
}
const invalidate = (...prefixes) => {
  for (const key of readCache.keys()) {
    if (prefixes.some(prefix => key.startsWith(prefix))) readCache.delete(key)
  }
}

export async function createActivity(request) {
  const result = await invoke('create_activity', { request })
  invalidate('activities:')
  return result
}

export async function getActivities() {
  return await cachedInvoke('activities:all', 'get_activities')
}

export async function getActivityAnalytics(startTime, endTime) {
  return await invoke('get_activity_analytics', { startTime, endTime })
}

export async function getActivityById(id) {
  return await invoke('get_activity_by_id', { id })
}

export async function updateActivity(request) {
  const result = await invoke('update_activity', { request })
  invalidate('activities:')
  return result
}

export async function deleteActivity(id) {
  const result = await invoke('delete_activity', { id })
  invalidate('activities:')
  return result
}

export async function getActivitiesByReference(referenceType, referenceId) {
  return await invoke('get_activities_by_reference', {
    referenceType,
    referenceId
  })
}

export async function getRunningActivity() {
  return await cachedInvoke('activities:running', 'get_running_activity', undefined, 500)
}

// TODO: TaskView API functions removed during final cleanup
// Frontend now uses Task struct directly

export async function getAllTasks() {
  return await cachedInvoke('tasks:all', 'get_all_tasks')
}

export async function createTask(request) {
  const result = await invoke('create_task', { request })
  invalidate('tasks:')
  return result
}

export async function updateTask(request) {
  const result = await invoke('update_task', { request })
  invalidate('tasks:')
  return result
}

export async function deleteTask(id) {
  const result = await invoke('delete_task', { id })
  invalidate('tasks:')
  return result
}

// TODO: TaskOccurrence API functions removed during final cleanup
// No longer using occurrence-based architecture

// TODO: TaskReminder API functions removed during final cleanup
// No longer using occurrence-based reminder system

export async function getAllProjects() {
  return await cachedInvoke('projects:all', 'get_all_projects')
}

export async function createProject(request) {
  const result = await invoke('create_project', { request })
  invalidate('projects:')
  return result
}

export async function updateProject(request) {
  const result = await invoke('update_project', { request })
  invalidate('projects:')
  return result
}

export async function deleteProject(id) {
  const result = await invoke('delete_project', { id })
  invalidate('projects:', 'tasks:', 'pages:', 'areas:')
  return result
}

// Note API functions
export async function getAllNotes() {
  return await cachedInvoke('notes:all', 'get_all_notes')
}

export async function createNote(request) {
  const result = await invoke('create_note', { request })
  invalidate('notes:')
  return result
}

export async function updateNote(request) {
  const result = await invoke('update_note', { request })
  invalidate('notes:')
  return result
}

export async function deleteNote(id) {
  const result = await invoke('delete_note', { id })
  invalidate('notes:')
  return result
}

// Area API functions
export async function getAllAreas() {
  return await cachedInvoke('areas:all', 'get_all_areas')
}

export async function getAreasByProject(projectId) {
  return await invoke('get_areas_by_project', { projectId })
}

export async function getArea(id) {
  return await invoke('get_area', { id })
}

export async function createArea(request) {
  const result = await invoke('create_area', { request })
  invalidate('areas:')
  return result
}

export async function updateArea(request) {
  const result = await invoke('update_area', { request })
  invalidate('areas:')
  return result
}

export async function deleteArea(id) {
  const result = await invoke('delete_area', { id })
  invalidate('areas:', 'pages:')
  return result
}

// Page API functions
export async function getAllPages() {
  return await cachedInvoke('pages:all', 'get_all_pages')
}

export async function getPagesByProject(projectId) {
  return await invoke('get_pages_by_project', { projectId })
}

export async function getPagesByArea(areaId) {
  return await invoke('get_pages_by_area', { areaId })
}

export async function getPage(id) {
  return await invoke('get_page', { id })
}

export async function createPage(request) {
  const result = await invoke('create_page', { request })
  invalidate('pages:')
  return result
}

export async function updatePage(request) {
  const result = await invoke('update_page', { request })
  invalidate('pages:')
  return result
}

export async function deletePage(id) {
  const result = await invoke('delete_page', { id })
  invalidate('pages:')
  return result
}

// Meeting API functions
export async function getAllMeetings() {
  return await cachedInvoke('meetings:all', 'get_all_meetings')
}

export async function createMeeting(request) {
  const result = await invoke('create_meeting', { request })
  invalidate('meetings:')
  return result
}

export async function updateMeeting(request) {
  const result = await invoke('update_meeting', { request })
  invalidate('meetings:')
  return result
}

export async function deleteMeeting(id) {
  const result = await invoke('delete_meeting', { id })
  invalidate('meetings:')
  return result
}

export async function getOutlookMeetings(date) {
  return await invoke('get_outlook_meetings', { date })
}

