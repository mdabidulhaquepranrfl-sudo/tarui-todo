import { useEffect, useMemo, useRef, useState } from 'react'
import { Flag, FolderKanban, Kanban, List, Search, X } from 'lucide-react'
import { GoogleSyncModal } from '@/features/sync/GoogleSyncModal'
import { DashboardView } from '@/features/tasks/DashboardView'
import { KanbanBoard } from '@/features/tasks/KanbanBoard'
import { MilestoneManagerModal } from '@/features/tasks/MilestoneManagerModal'
import { ProjectManagerModal } from '@/features/tasks/ProjectManagerModal'
import { QuickAddTask } from '@/features/tasks/QuickAddTask'
import { Sidebar } from '@/features/tasks/Sidebar'
import { StatusManagerModal } from '@/features/tasks/StatusManagerModal'
import { TaskEditDialog } from '@/features/tasks/TaskEditDialog'
import { TaskListView } from '@/features/tasks/TaskListView'
import { useAppUpdater } from '@/hooks/useAppUpdater'
import { useSyncStore } from '@/hooks/useSyncStore'
import { getTodayIsoDate, useTaskStore } from '@/hooks/useTaskStore'
import { cn } from '@/lib/utils'
import type { SidebarView, Task, ViewMode } from '@/types/task'

export function TasksPage() {
  const {
    statuses,
    projects,
    milestones,
    tasks,
    defaultStatus,
    counts,
    isLoading,
    error,
    addTask,
    updateTask,
    deleteTask,
    toggleCompleteTask,
    restoreTask,
    moveTaskToStatus,
    addManualTimeEntry,
    addStatus,
    renameStatus,
    updateStatusColor,
    setDefaultStatus,
    reorderStatus,
    deleteStatus,
    addProject,
    renameProject,
    deleteProject,
    addMilestone,
    renameMilestone,
    deleteMilestone,
    updateTaskSubtaskCounts,
    reloadData,
    filterTasks,
  } = useTaskStore()

  const {
    authStatus,
    syncStatus,
    isSigningIn,
    isSyncing,
    authError,
    signIn,
    signOut,
    triggerSync,
    refreshStatus: refreshSyncStatus,
  } = useSyncStore(reloadData)

  const {
    availableVersion,
    isInstalling: isInstallingUpdate,
    progressPct: updateProgressPct,
    installUpdate,
  } = useAppUpdater()

  const [activeView, setActiveView] = useState<SidebarView>({ type: 'my-tasks' })
  const [viewMode, setViewMode] = useState<ViewMode>('kanban')
  const [searchQuery, setSearchQuery] = useState('')
  const [statusModalOpen, setStatusModalOpen] = useState(false)
  const [projectModalOpen, setProjectModalOpen] = useState(false)
  const [milestoneModalOpen, setMilestoneModalOpen] = useState(false)
  const [syncModalOpen, setSyncModalOpen] = useState(false)
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void refreshSyncStatus()
  }, [tasks, statuses, projects, milestones, refreshSyncStatus])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const visibleTasks = useMemo(
    () => filterTasks(activeView, searchQuery),
    [filterTasks, activeView, searchQuery],
  )

  const editingTask: Task | null = useMemo(
    () => tasks.find((t) => t.id === editingTaskId) ?? null,
    [tasks, editingTaskId],
  )

  const viewTitle = useMemo(() => {
    if (activeView.type === 'dashboard') return 'Dashboard'
    if (activeView.type === 'my-tasks') return 'My Tasks'
    if (activeView.type === 'today') return 'Today'
    if (activeView.type === 'upcoming') return 'Upcoming'
    if (activeView.type === 'completed') return 'Completed'
    if (activeView.type === 'project') {
      return projects.find((p) => p.id === activeView.projectId)?.name ?? 'Project'
    }
    if (activeView.type === 'milestone') {
      return milestones.find((m) => m.id === activeView.milestoneId)?.name ?? 'Milestone'
    }
    return statuses.find((s) => s.id === activeView.statusId)?.name ?? 'Tasks'
  }, [activeView, statuses, projects, milestones])

  const defaultStatusIdForQuickAdd =
    activeView.type === 'status'
      ? activeView.statusId
      : (defaultStatus?.id ?? statuses[0]?.id ?? 'status-todo')

  const defaultDueDateForQuickAdd =
    activeView.type === 'today' ? getTodayIsoDate() : null

  const isDashboardView = activeView.type === 'dashboard'
  const isCompletedView = activeView.type === 'completed'
  const showKanban = !isDashboardView && !isCompletedView && viewMode === 'kanban'

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        statuses={statuses}
        projects={projects}
        milestones={milestones}
        counts={counts}
        authStatus={authStatus}
        syncStatus={syncStatus}
        isSyncing={isSyncing}
        availableUpdateVersion={availableVersion}
        isInstallingUpdate={isInstallingUpdate}
        updateProgressPct={updateProgressPct}
        onInstallUpdate={() => void installUpdate()}
        onOpenStatusManager={() => setStatusModalOpen(true)}
        onOpenProjectManager={() => setProjectModalOpen(true)}
        onOpenMilestoneManager={() => setMilestoneModalOpen(true)}
        onOpenSyncModal={() => setSyncModalOpen(true)}
        onQuickSync={() => void triggerSync()}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-13 shrink-0 items-center justify-between gap-4 border-b border-border px-5">
          <h1 className="truncate text-base font-semibold tracking-tight">
            {viewTitle}
          </h1>

          <div className="flex items-center gap-2">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <input
                ref={searchRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isCompletedView
                    ? 'Search completed tasks... (Ctrl+K)'
                    : 'Search... (Ctrl+K)'
                }
                className="h-8 w-48 rounded-md border border-border bg-muted/40 pr-7 pl-8 text-xs focus:w-60 focus:border-ring focus:bg-background focus:outline-none transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setProjectModalOpen(true)}
              title="Create or manage projects"
              className="flex h-8 items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <FolderKanban className="h-3.5 w-3.5" />
              Projects
            </button>

            <button
              type="button"
              onClick={() => setMilestoneModalOpen(true)}
              title="Create or manage milestones"
              className="flex h-8 items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <Flag className="h-3.5 w-3.5" />
              Milestones
            </button>

            {!isDashboardView && !isCompletedView && (
              <div className="flex items-center rounded-md border border-border bg-muted/40 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  title="List view"
                  className={cn(
                    'flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors',
                    viewMode === 'list'
                      ? 'bg-background font-medium text-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <List className="h-3.5 w-3.5" />
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('kanban')}
                  title="Kanban board"
                  className={cn(
                    'flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors',
                    viewMode === 'kanban'
                      ? 'bg-background font-medium text-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Kanban className="h-3.5 w-3.5" />
                  Board
                </button>
              </div>
            )}
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-3 p-5">
          {error && (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto">
            {isLoading ? (
              <div className="flex h-40 items-center justify-center text-xs text-muted-foreground">
                Loading tasks...
              </div>
            ) : isDashboardView ? (
              <DashboardView
                tasks={tasks}
                statuses={statuses}
                projects={projects}
                milestones={milestones}
                onSelectTask={(task) => setEditingTaskId(task.id)}
                onSelectProject={(projectId) =>
                  setActiveView({ type: 'project', projectId })
                }
                onSelectMilestone={(milestoneId) =>
                  setActiveView({ type: 'milestone', milestoneId })
                }
              />
            ) : showKanban ? (
              <KanbanBoard
                tasks={visibleTasks}
                statuses={statuses}
                milestones={milestones}
                onMoveTask={moveTaskToStatus}
                onToggleComplete={toggleCompleteTask}
                onSelectTask={(task) => setEditingTaskId(task.id)}
              />
            ) : (
              <TaskListView
                tasks={visibleTasks}
                statuses={statuses}
                milestones={milestones}
                isCompletedView={isCompletedView}
                hasSearchQuery={Boolean(searchQuery.trim())}
                onToggleComplete={toggleCompleteTask}
                onRestoreTask={restoreTask}
                onChangeStatus={moveTaskToStatus}
                onSelectTask={(task) => setEditingTaskId(task.id)}
                onDeleteTask={deleteTask}
              />
            )}
          </div>

          {!isDashboardView && !isCompletedView && statuses.length > 0 && (
            <QuickAddTask
              key={`${defaultStatusIdForQuickAdd}-${defaultDueDateForQuickAdd ?? ''}`}
              statuses={statuses}
              defaultStatusId={defaultStatusIdForQuickAdd}
              defaultDueDate={defaultDueDateForQuickAdd}
              onAddTask={addTask}
            />
          )}
        </div>
      </main>

      <StatusManagerModal
        open={statusModalOpen}
        onClose={() => setStatusModalOpen(false)}
        statuses={statuses}
        onAddStatus={addStatus}
        onRenameStatus={renameStatus}
        onUpdateColor={updateStatusColor}
        onSetDefault={setDefaultStatus}
        onReorder={reorderStatus}
        onDelete={deleteStatus}
      />

      <ProjectManagerModal
        open={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        projects={projects}
        onAddProject={addProject}
        onRenameProject={renameProject}
        onDeleteProject={deleteProject}
      />

      <MilestoneManagerModal
        open={milestoneModalOpen}
        onClose={() => setMilestoneModalOpen(false)}
        milestones={milestones}
        projects={projects}
        onAddMilestone={addMilestone}
        onRenameMilestone={renameMilestone}
        onDeleteMilestone={deleteMilestone}
      />

      <GoogleSyncModal
        open={syncModalOpen}
        onClose={() => setSyncModalOpen(false)}
        authStatus={authStatus}
        syncStatus={syncStatus}
        isSigningIn={isSigningIn}
        isSyncing={isSyncing}
        error={authError}
        onSignIn={signIn}
        onSignOut={signOut}
        onSyncNow={triggerSync}
      />

      {editingTask && (
        <TaskEditDialog
          key={editingTask.id}
          task={editingTask}
          statuses={statuses}
          projects={projects}
          milestones={milestones}
          onClose={() => setEditingTaskId(null)}
          onSave={updateTask}
          onAddManualTime={addManualTimeEntry}
          onSubtaskCountsChange={updateTaskSubtaskCounts}
          onOpenProjectManager={() => setProjectModalOpen(true)}
          onOpenMilestoneManager={() => setMilestoneModalOpen(true)}
          onRestore={restoreTask}
          onDelete={deleteTask}
        />
      )}
    </div>
  )
}
