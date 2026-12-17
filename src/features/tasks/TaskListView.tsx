import { useState } from 'react'
import { Calendar, Check, CheckSquare, Clock, RotateCcw, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { cn, formatDisplayDate, formatDuration } from '@/lib/utils'
import type { Milestone, Task, TaskStatus } from '@/types/task'

interface TaskListViewProps {
  tasks: Task[]
  statuses: TaskStatus[]
  milestones: Milestone[]
  isCompletedView?: boolean
  hasSearchQuery?: boolean
  onToggleComplete: (taskId: string) => void
  onRestoreTask?: (taskId: string, targetStatusId: string) => void
  onChangeStatus: (taskId: string, statusId: string) => void
  onSelectTask: (task: Task) => void
  onDeleteTask: (taskId: string) => void
}

export function TaskListView({
  tasks,
  statuses,
  milestones,
  isCompletedView = false,
  hasSearchQuery = false,
  onToggleComplete,
  onRestoreTask,
  onChangeStatus,
  onSelectTask,
  onDeleteTask,
}: TaskListViewProps) {
  const statusMap = new Map(statuses.map((s) => [s.id, s]))
  const milestoneMap = new Map(milestones.map((m) => [m.id, m]))
  const [confirmDeleteTask, setConfirmDeleteTask] = useState<Task | null>(null)

  if (tasks.length === 0) {
    return (
      <div className="flex h-52 items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground">
        {isCompletedView
          ? hasSearchQuery
            ? 'No matching completed tasks.'
            : 'No completed tasks yet.'
          : hasSearchQuery
            ? 'No matching tasks.'
            : 'No tasks here.'}
      </div>
    )
  }

  return (
    <div className="divide-y divide-border rounded-lg border border-border bg-card">
      {tasks.map((task) => {
        const status = statusMap.get(task.statusId)
        const milestone = task.milestoneId ? milestoneMap.get(task.milestoneId) : undefined
        const isCompleted = Boolean(task.completedAt)
        return (
          <div
            key={task.id}
            className="group flex items-center gap-3 px-3 py-2 transition-colors hover:bg-accent/40"
          >
            <button
              type="button"
              onClick={() => onToggleComplete(task.id)}
              title={isCompleted ? 'Reopen task' : 'Mark complete'}
              className={cn(
                'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors',
                isCompleted
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-muted-foreground/40 hover:border-primary',
              )}
            >
              {isCompleted && <Check className="h-3 w-3" />}
            </button>

            <button
              type="button"
              onDoubleClick={() => onSelectTask(task)}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <span
                className={cn(
                  'truncate text-sm',
                  isCompleted ? 'text-muted-foreground line-through' : 'text-foreground',
                )}
              >
                {task.title}
              </span>
            </button>

            {milestone && (
              <span className="flex shrink-0 items-center gap-1 rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[11px] text-foreground">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: milestone.color }}
                />
                {milestone.name}
              </span>
            )}

            {task.subtaskTotal > 0 && (
              <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
                <CheckSquare className="h-3 w-3" />
                {task.subtaskCompleted}/{task.subtaskTotal}
              </span>
            )}

            {task.totalMinutes > 0 && (
              <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
                <Clock className="h-3 w-3" />
                {formatDuration(task.totalMinutes)}
              </span>
            )}

            {task.dueDate && (
              <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                <Calendar className="h-3 w-3" />
                {formatDisplayDate(task.dueDate)}
              </span>
            )}

            {!isCompletedView ? (
              <select
                value={task.statusId}
                onChange={(e) => onChangeStatus(task.id, e.target.value)}
                aria-label="Status"
                className="h-6 shrink-0 cursor-pointer rounded border border-border bg-background px-1.5 text-xs text-foreground focus:outline-none"
              >
                {statuses.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            ) : (
              status && (
                <span className="flex shrink-0 items-center gap-1.5 rounded border border-border px-2 py-0.5 text-xs text-muted-foreground">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: status.color }}
                  />
                  {status.name}
                </span>
              )
            )}

            {isCompletedView && (
              <div className="flex shrink-0 items-center gap-1">
                {onRestoreTask && (
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) {
                        onRestoreTask(task.id, e.target.value)
                      }
                    }}
                    aria-label="Restore to status"
                    title="Restore to specific status"
                    className="h-6 cursor-pointer rounded border border-border bg-background px-1.5 text-xs text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100 focus:outline-none"
                  >
                    <option value="" disabled>
                      Restore to...
                    </option>
                    {statuses.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => onToggleComplete(task.id)}
                  title="Reopen task"
                  className="rounded p-1 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-accent hover:text-foreground"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setConfirmDeleteTask(task)}
              title="Delete task"
              className="rounded p-1 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )
      })}
      <ConfirmDialog
        open={Boolean(confirmDeleteTask)}
        title="Delete Task"
        message={`Are you sure you want to delete "${confirmDeleteTask?.title ?? ''}"?`}
        onCancel={() => setConfirmDeleteTask(null)}
        onConfirm={() => {
          if (confirmDeleteTask) onDeleteTask(confirmDeleteTask.id)
          setConfirmDeleteTask(null)
        }}
      />
    </div>
  )
}
