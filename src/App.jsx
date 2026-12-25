import React, { useState, useEffect, useRef, useCallback } from 'react'
import { getCurrentDateTime } from './utils/helpers'
import useTimer from './hooks/useTimer'
import useTheme from './hooks/useTheme'
import useModalState from './hooks/useModalState'
import useTasks from './hooks/useTasks'
import useProjects from './hooks/useProjects'
import usePages from './hooks/usePages'
import useAreas from './hooks/useAreas'
import useMeetings from './hooks/useMeetings'
import UnifiedHeader from './components/UnifiedHeader'
import CollapsedSidebar from './components/CollapsedSidebar'
import SettingsModal from './components/SettingsModal'
import TaskSidePanel from './components/TaskSidePanel'
import CreateProjectModal from './components/CreateProjectModal'
import EditProjectModal from './components/EditProjectModal'
import HomePage from './pages/HomePage'
import TasksPage from './pages/TasksPage'
import ProjectsPage from './pages/ProjectsPage'
import MeetingsPage from './pages/MeetingsPage'
import NotesPage from './pages/NotesPage'
import CreatePageDialog from './components/CreatePageDialog'
import ActivitiesPage from './pages/ActivitiesPage'
import ProcrastinationBuster from './components/ProcrastinationBuster'
import { startNotificationScheduler } from './services/notificationService'
import { startBackupScheduler } from './services/backupService'
import './App.css'

function App() {
  const [activeItem, setActiveItem] = useState('home')
  const [pageToOpen, setPageToOpen] = useState(null)
  const [meetingToOpen, setMeetingToOpen] = useState(null)
  const [notesDirty, setNotesDirty] = useState(false)
  const [pendingNavigationPage, setPendingNavigationPage] = useState(null)
  const pendingNavigationActionRef = useRef(null)
  const [isProcrastinationBusterOpen, setIsProcrastinationBusterOpen] = useState(false)
  // Use hooks
  const { theme, setTheme, font, setFont, accent, setAccent } = useTheme()
  const {
    isSettingsOpen,
    openSettings,
    closeSettings,
    isTaskModalOpen,
    taskModalMode,
    selectedTaskForEdit,
    taskModalOptions,
    openTaskModal,
    closeTaskModal,
    isNoteModalOpen,
    openNoteModal,
    closeNoteModal,
    isProjectModalOpen,
    projectModalMode,
    selectedProjectForEdit,
    openProjectModal,
    closeProjectModal
  } = useModalState()
  
  // Use timer hook for task tracking
  const {
    elapsedTime,
    isTimerRunning,
    trackedTask,
    setTrackedTask,
    runningActivity,
    isTimerOpen,
    setIsTimerOpen,
    showTaskSelector,
    setShowTaskSelector,
    startTimer,
    pauseTimer,
    resetTimer,
    formatTime,
    syncActivityStarted,
    syncActivityStopped
  } = useTimer()
  
  // Data hooks
  const { tasks, createTask, updateTask, deleteTask } = useTasks()
  const { projects, createProject, updateProject, deleteProject, upsertProject } = useProjects()
  const { pages: searchPages, createPage } = usePages()
  const { areas } = useAreas()
  const { meetings: searchMeetings } = useMeetings()
  const [taskRefreshTrigger, setTaskRefreshTrigger] = useState(0)
  const projectsPageRef = useRef(null)
  
  // Search state
  const [searchQuery, setSearchQuery] = useState('')
  const [isSearchFocused, setIsSearchFocused] = useState(false)

  const selectAppPage = useCallback((nextPage, afterNavigate = null) => {
    if (nextPage !== 'notes' && activeItem === 'notes' && notesDirty) {
      pendingNavigationActionRef.current = afterNavigate
      setPendingNavigationPage(nextPage)
      return false
    }
    setActiveItem(nextPage)
    afterNavigate?.()
    return true
  }, [activeItem, notesDirty])

  const cancelPendingNavigation = () => {
    pendingNavigationActionRef.current = null
    setPendingNavigationPage(null)
  }

  const confirmPendingNavigation = () => {
    const nextPage = pendingNavigationPage
    const afterNavigate = pendingNavigationActionRef.current
    pendingNavigationActionRef.current = null
    setPendingNavigationPage(null)
    setActiveItem(nextPage)
    afterNavigate?.()
  }

  useEffect(() => startNotificationScheduler(), [])
  useEffect(() => startBackupScheduler(), [])

  // Open create flows from anywhere in the desktop app.
  useEffect(() => {
    const handleCreateShortcut = event => {
      if (event.defaultPrevented || event.repeat) return
      if (!event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return

      const key = event.key.toLowerCase()
      if (key === 't') {
        event.preventDefault()
        if (!isTaskModalOpen) openTaskModal()
      } else if (key === 'n') {
        event.preventDefault()
        if (!isNoteModalOpen) openNoteModal()
      }
    }

    document.addEventListener('keydown', handleCreateShortcut)
    return () => document.removeEventListener('keydown', handleCreateShortcut)
  }, [isTaskModalOpen, isNoteModalOpen, openTaskModal, openNoteModal])

  // Filter tasks due today
  const todayTasks = tasks.filter(task => {
    if (!task.occurrence_date) return false
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const occurrenceDate = new Date(task.occurrence_date)
    occurrenceDate.setHours(0, 0, 0, 0)
    return occurrenceDate.getTime() === today.getTime()
  })

  // Click outside handler for dropdowns
  useEffect(() => {
    const handleClickOutside = (event) => {
      const timerDropdown = document.getElementById('timer-dropdown')
      
      if (timerDropdown && !timerDropdown.contains(event.target)) {
        setIsTimerOpen(false)
      }
      
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  const handleCloseTaskModal = () => {
    closeTaskModal()
    setTaskRefreshTrigger(prev => prev + 1)
  }

  const handleSaveTask = () => setTaskRefreshTrigger(prev => prev + 1)
  const handleSaveProject = project => {
    upsertProject(project)
    window.dispatchEvent(new CustomEvent('projects-change', { detail: project }))
  }
  const handleCreatePage = async payload => {
    const response = await createPage(payload)
    if (response.success && response.data) {
      closeNoteModal()
      setPageToOpen(response.data)
      setActiveItem('notes')
    }
    return response
  }

  const renderContent = () => {
    const homeStats = {
      tasksCompleted: 3,
      totalTasks: 8,
      meetingsToday: 2,
      totalMeetings: 4,
      projectsActive: 3,
      totalProjects: 5,
      timeTracked: '4h 30m'
    }

    // Regular page content
    switch (activeItem) {
      case 'home':
        return (
          <HomePage
            stats={homeStats}
            openTaskModal={openTaskModal}
            taskRefreshTrigger={taskRefreshTrigger}
            triggerTaskRefresh={() => setTaskRefreshTrigger(prev => prev + 1)}
            onActivityStarted={(activity, task) => {
              syncActivityStarted(activity, task)
              setIsTimerOpen(false)
            }}
            onActivityStopped={syncActivityStopped}
            runningActivity={runningActivity}
            onOpenPage={page => { setPageToOpen(page); setActiveItem('notes') }}
            onOpenPages={() => setActiveItem('notes')}
            onOpenTasks={() => selectAppPage('tasks')}
            onOpenMeetings={meeting => selectAppPage('meetings', () => setMeetingToOpen(meeting?.entry_id ? meeting : null))}
          />
        )
      case 'tasks':
        return (
          <TasksPage
            taskRefreshTrigger={taskRefreshTrigger}
            openTaskModal={openTaskModal}
            onActivityStarted={(activity, task) => {
              syncActivityStarted(activity, task)
              setIsTimerOpen(false)
            }}
            onActivityStopped={syncActivityStopped}
            runningActivity={runningActivity}
          />
        )
      case 'projects':
        return (
          <ProjectsPage
            onActivityStarted={(activity, task) => {
              syncActivityStarted(activity, task)
              setIsTimerOpen(false)
            }}
            onActivityStopped={syncActivityStopped}
            runningActivity={runningActivity}
            onOpenPage={page => { setPageToOpen(page); setActiveItem('notes') }}
            onOpenPages={() => { setPageToOpen(null); setActiveItem('notes') }}
          />
        )
      case 'meetings':
        return <MeetingsPage meetingToOpen={meetingToOpen} onMeetingOpened={() => setMeetingToOpen(null)} onOpenPage={page => { setPageToOpen(page); setActiveItem('notes') }} runningActivity={runningActivity} onActivityStarted={(activity, task) => { syncActivityStarted(activity, task); setIsTimerOpen(false) }} onActivityStopped={syncActivityStopped} />
      case 'notes':
        return <NotesPage pageToOpen={pageToOpen} onPageOpened={() => setPageToOpen(null)} openTaskModal={openTaskModal} taskRefreshTrigger={taskRefreshTrigger} onDirtyChange={setNotesDirty} />
      case 'activities':
        return <ActivitiesPage runningActivity={runningActivity} onActivityStarted={syncActivityStarted} onActivityStopped={syncActivityStopped} />
      default:
        return <HomePage />
    }
  }

  return (
    <div className="flex h-screen overflow-hidden bg-accent-100 dark:bg-accent-950">
      <CollapsedSidebar
        activePage={activeItem}
        onPageSelect={selectAppPage}
        onSettingsClick={openSettings}
        onCreateTask={() => openTaskModal()}
        onCreatePage={openNoteModal}
        onProcrastinationClick={() => {
          setIsTimerOpen(false)
          setIsProcrastinationBusterOpen(true)
        }}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Unified Header - Fixed */}
        <UnifiedHeader
        activePage={activeItem}
        onPageSelect={selectAppPage}
        onCreateTask={() => openTaskModal()}
        onCreatePage={openNoteModal}
        onSettingsClick={openSettings}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        isTimerOpen={isTimerOpen}
        setIsTimerOpen={setIsTimerOpen}
        elapsedTime={elapsedTime}
        isTimerRunning={isTimerRunning}
        trackedTask={trackedTask}
        setTrackedTask={setTrackedTask}
        showTaskSelector={showTaskSelector}
        setShowTaskSelector={setShowTaskSelector}
        todayTasks={todayTasks}
        startTimer={startTimer}
        pauseTimer={pauseTimer}
        resetTimer={resetTimer}
        formatTime={formatTime}
        getCurrentDateTime={getCurrentDateTime}
        searchTasks={tasks}
        searchPages={searchPages}
        searchMeetings={searchMeetings}
        projects={projects}
        onOpenSearchTask={task => {
          selectAppPage('tasks', () => openTaskModal(task, 'edit'))
        }}
        onOpenSearchPage={page => {
          if (activeItem === 'notes' && notesDirty && !window.confirm('You have unsaved changes on this page. Open another page without saving?')) return
          setPageToOpen(page)
          setActiveItem('notes')
        }}
        onOpenSearchProject={project => {
          selectAppPage('projects', () => openProjectModal(project, 'edit'))
        }}
        onOpenSearchMeeting={meeting => {
          selectAppPage('meetings', () => setMeetingToOpen({
            ...meeting,
            entry_id: meeting.outlook_id || undefined,
            subject: meeting.title,
            start: `${meeting.date}T${meeting.start_time || '00:00:00'}`
          }))
        }}
        />
      
        <div className="flex flex-1 overflow-hidden rounded-tl-xl border-l border-t border-accent-200/80 bg-slate-50 shadow-[-4px_-4px_18px_rgba(15,23,42,0.04)] dark:border-accent-800/80 dark:bg-gray-800">
          {/* Main Content - Scrollable */}
          <main className="min-h-0 min-w-0 flex-1 overflow-hidden">
            {renderContent()}
          </main>
        </div>
      </div>

      {pendingNavigationPage && (
        <div className="fixed inset-0 z-[200] grid place-items-center bg-slate-950/40 p-4 backdrop-blur-[1px]" role="presentation">
          <div role="alertdialog" aria-modal="true" aria-labelledby="unsaved-navigation-title" aria-describedby="unsaved-navigation-description" className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <h2 id="unsaved-navigation-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">Unsaved changes</h2>
            <p id="unsaved-navigation-description" className="mt-2 text-sm leading-5 text-slate-600 dark:text-slate-300">This page has changes that have not been saved. If you leave now, those changes will be lost.</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={cancelPendingNavigation} className="h-9 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Stay here</button>
              <button type="button" onClick={confirmPendingNavigation} className="h-9 rounded-xl bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700">Leave without saving</button>
            </div>
          </div>
        </div>
      )}

      {/* 🔧 Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={closeSettings}
        theme={theme}
        setTheme={setTheme}
        font={font}
        setFont={setFont}
        accent={accent}
        setAccent={setAccent}
      />
      
      {/* 📝 Task Side Panel (Create/Edit) */}
      <TaskSidePanel
        isOpen={isTaskModalOpen}
        onClose={handleCloseTaskModal}
        task={selectedTaskForEdit}
        initialOpenPages={Boolean(taskModalOptions.openPages)}
        onSave={handleSaveTask}
        onUpdateTask={updateTask}
        onCreateTask={createTask}
        mode={taskModalMode}
        projects={projects}
        onDelete={async (taskId) => {
          const response = await deleteTask(taskId)
          if (response.success) setTaskRefreshTrigger(prev => prev + 1)
          return response
        }}
      />

      {/* 📁 Create Project Modal */}
      <CreateProjectModal
        isOpen={isProjectModalOpen && projectModalMode === 'create'}
        onClose={closeProjectModal}
        onSave={handleSaveProject}
      />
      
      {/* ✏️ Edit Project Modal */}
      <EditProjectModal
        isOpen={isProjectModalOpen && projectModalMode === 'edit'}
        onClose={closeProjectModal}
        project={selectedProjectForEdit}
        onSave={handleSaveProject}
        onDelete={async (projectId) => {
          await deleteProject(projectId)
        }}
      />

      {/* Create page */}
      <CreatePageDialog
        isOpen={isNoteModalOpen}
        onClose={closeNoteModal}
        projects={projects}
        areas={areas}
        onCreate={handleCreatePage}
      />

      <ProcrastinationBuster
        isOpen={isProcrastinationBusterOpen}
        onClose={() => setIsProcrastinationBusterOpen(false)}
        tasks={tasks}
        projects={projects}
        trackedTask={trackedTask}
        onStart={startTimer}
      />

    </div>
  )
}

export default App
