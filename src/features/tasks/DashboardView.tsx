import { Calendar, CheckCircle2, Clock, Flag, FolderKanban, ListTodo } from 'lucide-react'
import { getTodayIsoDate } from '@/hooks/useTaskStore'
import { formatDisplayDate, formatDuration } from '@/lib/utils'
import type { Milestone, Project, Task, TaskStatus } from '@/types/task'

interface DashboardViewProps {
  tasks: Task[]
  statuses: TaskStatus[]
  projects: Project[]
  milestones: Milestone[]
  onSelectTask: (task: Task) => void
  onSelectProject: (projectId: string) => void
  onSelectMilestone: (milestoneId: string) => void
}

export function DashboardView({
  tasks,
  statuses,
  projects,
  milestones,
  onSelectTask,
  onSelectProject,
  onSelectMilestone,
}: DashboardViewProps) {
  const today = getTodayIsoDate()

  const activeTasks = tasks.filter((t) => !t.completedAt)
  const completedTasks = tasks.filter((t) => Boolean(t.completedAt))
  const dueTodayOrOverdue = activeTasks.filter((t) => t.dueDate && t.dueDate <= today)
  const totalMinutes = tasks.reduce((sum, t) => sum + (t.totalMinutes ?? 0), 0)

  const upcomingTasks = activeTasks
    .filter((t) => Boolean(t.dueDate))
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
    .slice(0, 6)

  const maxStatusCount = Math.max(
    1,
    ...statuses.map((s) => activeTasks.filter((t) => t.statusId === s.id).length),
  )

  return (
    <div className="space-y-5 pb-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Active Tasks</span>
            <ListTodo className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-foreground">
            {activeTasks.length}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Completed</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-foreground">
            {completedTasks.length}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Due / Overdue</span>
            <Calendar className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-foreground">
            {dueTodayOrOverdue.length}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Time Logged</span>
            <Clock className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-foreground">
            {formatDuration(totalMinutes)}
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold text-foreground">
            Active Tasks by Status
          </h2>
          <div className="space-y-3">
            {statuses.map((status) => {
              const count = activeTasks.filter((t) => t.statusId === status.id).length
              const pct = Math.round((count / maxStatusCount) * 100)
              return (
                <div key={status.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-foreground">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: status.color }}
                      />
                      {status.name}
                    </span>
                    <span className="tabular-nums text-muted-foreground">{count}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${count === 0 ? 0 : Math.max(6, pct)}%`,
                        backgroundColor: status.color,
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold text-foreground">
            Upcoming Deadlines
          </h2>
          {upcomingTasks.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No tasks with deadlines yet.
            </p>
          ) : (
            <div className="space-y-1.5">
              {upcomingTasks.map((task) => {
                const isOverdue = Boolean(task.dueDate && task.dueDate < today)
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onSelectTask(task)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-accent/60"
                  >
                    <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                      {task.title}
                    </span>
                    <span
                      className={
                        isOverdue
                          ? 'shrink-0 text-xs font-medium text-destructive'
                          : 'shrink-0 text-xs text-muted-foreground'
                      }
                    >
                      {formatDisplayDate(task.dueDate)}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </section>
      </div>

      {(projects.length > 0 || milestones.length > 0) && (
        <div className="grid gap-4 lg:grid-cols-2">
          {projects.length > 0 && (
            <section className="rounded-xl border border-border bg-card p-4">
              <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <FolderKanban className="h-4 w-4 text-muted-foreground" />
                Projects
              </h2>
              <div className="space-y-2.5">
                {projects.map((project) => {
                  const pTasks = tasks.filter((t) => t.projectId === project.id)
                  const done = pTasks.filter((t) => Boolean(t.completedAt)).length
                  const pct = pTasks.length > 0 ? Math.round((done / pTasks.length) * 100) : 0
                  return (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => onSelectProject(project.id)}
                      className="block w-full rounded-lg border border-border/60 bg-background/40 p-2.5 text-left transition-colors hover:border-ring/50"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 font-medium text-foreground">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: project.color }}
                          />
                          {project.name}
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {done}/{pTasks.length} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: project.color }}
                        />
                      </div>
                    </button>
                  )
                })}
              </div>
            </section>
          )}

          {milestones.length > 0 && (
            <section className="rounded-xl border border-border bg-card p-4">
              <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <Flag className="h-4 w-4 text-muted-foreground" />
                Milestones
              </h2>
              <div className="space-y-2.5">
                {milestones.map((milestone) => {
                  const mTasks = tasks.filter((t) => t.milestoneId === milestone.id)
                  const done = mTasks.filter((t) => Boolean(t.completedAt)).length
                  const pct = mTasks.length > 0 ? Math.round((done / mTasks.length) * 100) : 0
                  return (
                    <button
                      key={milestone.id}
                      type="button"
                      onClick={() => onSelectMilestone(milestone.id)}
                      className="block w-full rounded-lg border border-border/60 bg-background/40 p-2.5 text-left transition-colors hover:border-ring/50"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 font-medium text-foreground">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: milestone.color }}
                          />
                          {milestone.name}
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {done}/{mTasks.length} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: milestone.color }}
                        />
                      </div>
                    </button>
                  )
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
