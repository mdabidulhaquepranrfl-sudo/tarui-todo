import { useState } from 'react'
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  Flag,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  Plus,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AuthStatus, SyncStatus } from '@/services/syncApi'
import type { Milestone, Project, SidebarView, TaskStatus } from '@/types/task'

interface SidebarProps {
  activeView: SidebarView
  onSelectView: (view: SidebarView) => void
  statuses: TaskStatus[]
  projects: Project[]
  milestones: Milestone[]
  counts: {
    myTasks: number
    today: number
    upcoming: number
    completed: number
    byStatus: Record<string, number>
    byProject: Record<string, number>
    byMilestone: Record<string, number>
  }
  authStatus: AuthStatus
  syncStatus: SyncStatus
  isSyncing: boolean
  availableUpdateVersion: string | null
  isInstallingUpdate: boolean
  updateProgressPct: number | null
  onInstallUpdate: () => void
  onOpenStatusManager: () => void
  onOpenProjectManager: () => void
  onOpenMilestoneManager: () => void
  onOpenSyncModal: () => void
  onQuickSync: () => void
}

export function Sidebar({
  activeView,
  onSelectView,
  statuses,
  projects,
  milestones,
  counts,
  authStatus,
  syncStatus,
  isSyncing,
  availableUpdateVersion,
  isInstallingUpdate,
  updateProgressPct,
  onInstallUpdate,
  onOpenStatusManager,
  onOpenProjectManager,
  onOpenMilestoneManager,
  onOpenSyncModal,
  onQuickSync,
}: SidebarProps) {
  const [statusesOpen, setStatusesOpen] = useState(false)
  const [projectsOpen, setProjectsOpen] = useState(false)
  const [milestonesOpen, setMilestonesOpen] = useState(false)
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({})

  const navItems: Array<{
    key: string
    label: string
    view: SidebarView
    count: number
    icon: typeof Inbox
  }> = [
    { key: 'dashboard', label: 'Dashboard', view: { type: 'dashboard' }, count: 0, icon: LayoutDashboard },
    { key: 'my-tasks', label: 'My Tasks', view: { type: 'my-tasks' }, count: counts.myTasks, icon: Inbox },
    { key: 'today', label: 'Today', view: { type: 'today' }, count: counts.today, icon: Calendar },
    { key: 'upcoming', label: 'Upcoming', view: { type: 'upcoming' }, count: counts.upcoming, icon: CalendarClock },
    { key: 'completed', label: 'Completed', view: { type: 'completed' }, count: counts.completed, icon: CheckCircle2 },
  ]

  const isSelected = (view: SidebarView) => {
    if (view.type !== activeView.type) return false
    if (view.type === 'status' && activeView.type === 'status') {
      return view.statusId === activeView.statusId
    }
    if (view.type === 'project' && activeView.type === 'project') {
      return view.projectId === activeView.projectId
    }
    if (view.type === 'milestone' && activeView.type === 'milestone') {
      return view.milestoneId === activeView.milestoneId
    }
    return true
  }

  const standaloneMilestones = milestones.filter(
    (m) => !m.projectId || !projects.some((p) => p.id === m.projectId),
  )

  const toggleProjectExpand = (projectId: string) => {
    setExpandedProjects((prev) => ({
      ...prev,
      [projectId]: !(prev[projectId] ?? true),
    }))
  }

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-border bg-sidebar px-2.5 py-3 select-none">
      <div className="mb-3 flex items-center gap-2.5 px-2.5 py-1">
        <img
          src="/favicon.svg"
          alt="Task Manager"
          className="h-6 w-6 shrink-0 rounded-md"
        />
        <span className="truncate text-sm font-semibold tracking-tight text-foreground">
          Task Manager
        </span>
      </div>

      <nav className="space-y-0.5">
        {navItems.map((item) => {
          const Icon = item.icon
          const selected = isSelected(item.view)
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectView(item.view)}
              className={cn(
                'flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-sm transition-colors',
                selected
                  ? 'bg-accent font-medium text-accent-foreground'
                  : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
              )}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.count > 0 && (
                <span className="ml-2 text-xs tabular-nums text-muted-foreground">
                  {item.count}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-0.5">
        {/* Statuses Section */}
        <div>
          <div className="flex items-center justify-between px-1.5 pb-1">
            <button
              type="button"
              onClick={() => setStatusesOpen((prev) => !prev)}
              className="flex items-center gap-1 rounded px-1 py-0.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
            >
              {statusesOpen ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronRight className="h-3 w-3" />
              )}
              <span>Statuses</span>
            </button>
            <button
              type="button"
              onClick={onOpenStatusManager}
              title="Manage statuses"
              className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>
          </div>

          {statusesOpen && (
            <div className="space-y-0.5">
              {statuses.map((status) => {
                const selected = isSelected({ type: 'status', statusId: status.id })
                const count = counts.byStatus[status.id] ?? 0
                return (
                  <button
                    key={status.id}
                    type="button"
                    onClick={() => onSelectView({ type: 'status', statusId: status.id })}
                    className={cn(
                      'flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-sm transition-colors',
                      selected
                        ? 'bg-accent font-medium text-accent-foreground'
                        : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                    )}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: status.color }}
                      />
                      <span className="truncate">{status.name}</span>
                    </span>
                    {count > 0 && (
                      <span className="ml-2 text-xs tabular-nums text-muted-foreground">
                        {count}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Projects & Nested Milestones Section */}
        <div>
          <div className="flex items-center justify-between px-1.5 pb-1">
            <button
              type="button"
              onClick={() => setProjectsOpen((prev) => !prev)}
              className="flex items-center gap-1 rounded px-1 py-0.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
            >
              {projectsOpen ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronRight className="h-3 w-3" />
              )}
              <span>Projects</span>
            </button>
            <button
              type="button"
              onClick={onOpenProjectManager}
              title="Create or manage projects"
              className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {projectsOpen && (
            <div className="space-y-0.5">
              {projects.length === 0 ? (
                <button
                  type="button"
                  onClick={onOpenProjectManager}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
                >
                  <FolderKanban className="h-3.5 w-3.5 shrink-0" />
                  <span>Create project</span>
                </button>
              ) : (
                projects.map((project) => {
                  const selected = isSelected({ type: 'project', projectId: project.id })
                  const count = counts.byProject[project.id] ?? 0
                  const projectMilestones = milestones.filter(
                    (m) => m.projectId === project.id,
                  )
                  const isExpanded = expandedProjects[project.id] ?? true

                  return (
                    <div key={project.id} className="space-y-0.5">
                      <div
                        className={cn(
                          'flex w-full items-center rounded-md pr-2 text-sm transition-colors',
                          selected
                            ? 'bg-accent font-medium text-accent-foreground'
                            : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                        )}
                      >
                        {projectMilestones.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => toggleProjectExpand(project.id)}
                            title={isExpanded ? 'Collapse milestones' : 'Expand milestones'}
                            className="ml-1 rounded p-1 text-muted-foreground hover:text-foreground"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-3 w-3" />
                            ) : (
                              <ChevronRight className="h-3 w-3" />
                            )}
                          </button>
                        ) : (
                          <span className="ml-2 w-4 shrink-0" />
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            onSelectView({ type: 'project', projectId: project.id })
                          }
                          className="flex min-w-0 flex-1 items-center justify-between py-1.5 pl-1 text-left"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: project.color }}
                            />
                            <span className="truncate">{project.name}</span>
                          </span>
                          {count > 0 && (
                            <span className="ml-2 text-xs tabular-nums text-muted-foreground">
                              {count}
                            </span>
                          )}
                        </button>
                      </div>

                      {projectMilestones.length > 0 && isExpanded && (
                        <div className="ml-4 space-y-0.5 border-l border-border/70 pl-2">
                          {projectMilestones.map((milestone) => {
                            const mSelected = isSelected({
                              type: 'milestone',
                              milestoneId: milestone.id,
                            })
                            const mCount = counts.byMilestone[milestone.id] ?? 0
                            return (
                              <button
                                key={milestone.id}
                                type="button"
                                onClick={() =>
                                  onSelectView({
                                    type: 'milestone',
                                    milestoneId: milestone.id,
                                  })
                                }
                                className={cn(
                                  'flex w-full items-center justify-between rounded-md px-2 py-1 text-xs transition-colors',
                                  mSelected
                                    ? 'bg-accent font-medium text-accent-foreground'
                                    : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                                )}
                              >
                                <span className="flex items-center gap-2 truncate">
                                  <span
                                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: milestone.color }}
                                  />
                                  <span className="truncate">{milestone.name}</span>
                                </span>
                                {mCount > 0 && (
                                  <span className="ml-2 text-[11px] tabular-nums text-muted-foreground">
                                    {mCount}
                                  </span>
                                )}
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          )}
        </div>

        {/* Standalone Milestones Section */}
        <div>
          <div className="flex items-center justify-between px-1.5 pb-1">
            <button
              type="button"
              onClick={() => setMilestonesOpen((prev) => !prev)}
              className="flex items-center gap-1 rounded px-1 py-0.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
            >
              {milestonesOpen ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronRight className="h-3 w-3" />
              )}
              <span>Milestones</span>
            </button>
            <button
              type="button"
              onClick={onOpenMilestoneManager}
              title="Create or manage milestones"
              className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {milestonesOpen && (
            <div className="space-y-0.5">
              {standaloneMilestones.length === 0 ? (
                <button
                  type="button"
                  onClick={onOpenMilestoneManager}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
                >
                  <Flag className="h-3.5 w-3.5 shrink-0" />
                  <span>Create milestone</span>
                </button>
              ) : (
                standaloneMilestones.map((milestone) => {
                  const selected = isSelected({
                    type: 'milestone',
                    milestoneId: milestone.id,
                  })
                  const count = counts.byMilestone[milestone.id] ?? 0
                  return (
                    <button
                      key={milestone.id}
                      type="button"
                      onClick={() =>
                        onSelectView({ type: 'milestone', milestoneId: milestone.id })
                      }
                      className={cn(
                        'flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-sm transition-colors',
                        selected
                          ? 'bg-accent font-medium text-accent-foreground'
                          : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                      )}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: milestone.color }}
                        />
                        <span className="truncate">{milestone.name}</span>
                      </span>
                      {count > 0 && (
                        <span className="ml-2 text-xs tabular-nums text-muted-foreground">
                          {count}
                        </span>
                      )}
                    </button>
                  )
                })
              )}
            </div>
          )}
        </div>
      </div>

      <div className="mt-2 space-y-1.5 border-t border-border pt-2">
        {availableUpdateVersion && (
          <button
            type="button"
            disabled={isInstallingUpdate}
            onClick={onInstallUpdate}
            className="flex w-full items-center justify-between rounded-md border border-primary/40 bg-primary/15 px-2.5 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/25 disabled:opacity-70"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Download className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {isInstallingUpdate
                  ? `Updating${updateProgressPct !== null ? ` ${updateProgressPct}%` : '...'}`
                  : `Update v${availableUpdateVersion}`}
              </span>
            </span>
          </button>
        )}

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenSyncModal}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
          >
            {authStatus.isSignedIn ? (
              <Cloud className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            ) : (
              <CloudOff className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            )}
            <span className="truncate">
              {authStatus.isSignedIn
                ? authStatus.email || 'Google Sync'
                : 'Sign in & Sync'}
            </span>
          </button>

          {authStatus.isSignedIn && (
            <button
              type="button"
              onClick={onQuickSync}
              disabled={isSyncing}
              title={
                syncStatus.pendingChanges > 0
                  ? `Sync now (${syncStatus.pendingChanges} pending)`
                  : 'Sync now'
              }
              className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isSyncing && 'animate-spin')} />
            </button>
          )}
        </div>
      </div>
    </aside>
  )
}
