import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  Check,
  CheckSquare,
  Clock,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DatePicker } from '@/components/ui/DatePicker'
import { getTodayIsoDate } from '@/hooks/useTaskStore'
import { cn, formatDuration } from '@/lib/utils'
import { taskApi } from '@/services/taskApi'
import type { Milestone, Project, Subtask, Task, TaskHistory, TaskStatus } from '@/types/task'

interface TaskEditDialogProps {
  task: Task
  statuses: TaskStatus[]
  projects: Project[]
  milestones: Milestone[]
  onClose: () => void
  onSave: (
    taskId: string,
    patch: {
      title: string
      description: string
      statusId: string
      projectId: string | null
      milestoneId: string | null
      dueDate: string | null
    },
  ) => void
  onAddManualTime: (
    taskId: string,
    statusId: string,
    minutes: number,
    spentDate?: string | null,
  ) => Promise<TaskHistory | null>
  onSubtaskCountsChange: (taskId: string, totalDelta: number, completedDelta: number) => void
  onOpenProjectManager?: () => void
  onOpenMilestoneManager?: () => void
  onRestore?: (taskId: string, targetStatusId: string) => void
  onDelete: (taskId: string) => void
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function TaskEditDialog({
  task,
  statuses,
  projects,
  milestones,
  onClose,
  onSave,
  onAddManualTime,
  onSubtaskCountsChange,
  onOpenProjectManager,
  onOpenMilestoneManager,
  onRestore,
  onDelete,
}: TaskEditDialogProps) {
  const [activeTab, setActiveTab] = useState<'details' | 'time'>('details')
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description)
  const [statusId, setStatusId] = useState(task.statusId)
  const [projectId, setProjectId] = useState<string>(task.projectId ?? '')
  const [milestoneId, setMilestoneId] = useState<string>(task.milestoneId ?? '')
  const [dueDate, setDueDate] = useState(task.dueDate ?? '')
  const [subtasks, setSubtasks] = useState<Subtask[]>([])
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('')
  const [editingSubtaskId, setEditingSubtaskId] = useState<string | null>(null)
  const [editingSubtaskTitle, setEditingSubtaskTitle] = useState('')
  const [confirmDeleteTask, setConfirmDeleteTask] = useState(false)
  const [confirmDeleteSubtask, setConfirmDeleteSubtask] = useState<Subtask | null>(null)
  const [historyData, setHistoryData] = useState<TaskHistory | null>(null)
  const [manualStatusId, setManualStatusId] = useState(task.statusId)
  const [manualMinutes, setManualMinutes] = useState('')
  const [manualDate, setManualDate] = useState(() => getTodayIsoDate())
  const [isLoggingTime, setIsLoggingTime] = useState(false)

  const statusMap = useMemo(
    () => new Map(statuses.map((s) => [s.id, s])),
    [statuses],
  )

  useEffect(() => {
    let active = true
    taskApi
      .getTaskHistory(task.id)
      .then((data) => {
        if (active) setHistoryData(data)
      })
      .catch(() => {})
    taskApi
      .getTaskSubtasks(task.id)
      .then((items) => {
        if (active) setSubtasks(items)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [task.id])

  const handleAddSubtask = async () => {
    const trimmed = newSubtaskTitle.trim()
    if (!trimmed) return
    try {
      const created = await taskApi.createSubtask(task.id, trimmed)
      setSubtasks((prev) => [...prev, created])
      setNewSubtaskTitle('')
      onSubtaskCountsChange(task.id, 1, 0)
    } catch {
      // ignore
    }
  }

  const handleToggleSubtask = async (subtask: Subtask) => {
    try {
      const updated = await taskApi.toggleSubtask(subtask.id)
      setSubtasks((prev) => prev.map((s) => (s.id === subtask.id ? updated : s)))
      onSubtaskCountsChange(task.id, 0, updated.isCompleted ? 1 : -1)
    } catch {
      // ignore
    }
  }

  const handleRenameSubtask = async (subtask: Subtask, nextTitle: string) => {
    const trimmed = nextTitle.trim()
    if (!trimmed || trimmed === subtask.title) return
    try {
      const updated = await taskApi.renameSubtask(subtask.id, trimmed)
      setSubtasks((prev) => prev.map((s) => (s.id === subtask.id ? updated : s)))
    } catch {
      // ignore
    }
  }

  const handleDeleteSubtask = async (subtask: Subtask) => {
    try {
      await taskApi.deleteSubtask(subtask.id)
      setSubtasks((prev) => prev.filter((s) => s.id !== subtask.id))
      onSubtaskCountsChange(task.id, -1, subtask.isCompleted ? -1 : 0)
    } catch {
      // ignore
    }
  }

  const handleLogManualTime = async () => {
    const parsed = Number.parseInt(manualMinutes.trim(), 10)
    if (!Number.isFinite(parsed) || parsed <= 0 || isLoggingTime) return
    setIsLoggingTime(true)
    const updated = await onAddManualTime(
      task.id,
      manualStatusId,
      parsed,
      manualDate || null,
    )
    if (updated) {
      setHistoryData(updated)
      setManualMinutes('')
    }
    setIsLoggingTime(false)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    onSave(task.id, {
      title: title.trim(),
      description: description.trim(),
      statusId,
      projectId: projectId || null,
      milestoneId: milestoneId || null,
      dueDate: dueDate || null,
    })
    onClose()
  }

  const filteredMilestones = projectId
    ? milestones.filter((m) => !m.projectId || m.projectId === projectId)
    : milestones

  const totalMinutes = historyData?.totalMinutes ?? task.totalMinutes

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-xl border border-border bg-card shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <div className="flex items-center gap-1 rounded-lg bg-muted/60 p-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('details')}
              className={cn(
                'rounded-md px-3 py-1 text-xs font-medium transition-colors',
                activeTab === 'details'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Details
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('time')}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors',
                activeTab === 'time'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Clock className="h-3 w-3" />
              Time & History
              {totalMinutes > 0 && (
                <span className="rounded bg-primary/15 px-1.5 py-0.2 text-[10px] tabular-nums text-primary">
                  {formatDuration(totalMinutes)}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'details' ? (
            <div className="space-y-4">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Task title"
                autoFocus
                className="w-full bg-transparent text-base font-semibold text-foreground placeholder:text-muted-foreground focus:outline-none"
              />

              {/* Subtasks */}
              <div className="space-y-2 rounded-lg border border-border bg-background/40 p-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <CheckSquare className="h-3.5 w-3.5" />
                    Subtasks
                  </span>
                  {subtasks.length > 0 && (
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {subtasks.filter((s) => s.isCompleted).length}/{subtasks.length}
                    </span>
                  )}
                </div>

                {subtasks.length > 0 && (
                  <>
                    <div className="h-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{
                          width: `${Math.round(
                            (subtasks.filter((s) => s.isCompleted).length /
                              subtasks.length) *
                              100,
                          )}%`,
                        }}
                      />
                    </div>
                    <div className="max-h-40 space-y-1 overflow-y-auto pr-0.5">
                      {subtasks.map((subtask) => {
                        const isEditing = editingSubtaskId === subtask.id
                        return (
                          <div
                            key={subtask.id}
                            className="group flex items-center gap-2.5 rounded-md px-2 py-1 transition-colors hover:bg-accent/50"
                          >
                            <button
                              type="button"
                              onClick={() => void handleToggleSubtask(subtask)}
                              title={subtask.isCompleted ? 'Mark incomplete' : 'Mark complete'}
                              className={cn(
                                'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
                                subtask.isCompleted
                                  ? 'border-primary bg-primary text-primary-foreground'
                                  : 'border-muted-foreground/50 hover:border-primary',
                              )}
                            >
                              {subtask.isCompleted && <Check className="h-3 w-3" />}
                            </button>
                            {isEditing ? (
                              <input
                                type="text"
                                autoFocus
                                value={editingSubtaskTitle}
                                onChange={(e) => setEditingSubtaskTitle(e.target.value)}
                                onBlur={() => {
                                  const val = editingSubtaskTitle.trim()
                                  if (val && val !== subtask.title) {
                                    void handleRenameSubtask(subtask, val)
                                  }
                                  setEditingSubtaskId(null)
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault()
                                    ;(e.target as HTMLInputElement).blur()
                                  } else if (e.key === 'Escape') {
                                    e.stopPropagation()
                                    setEditingSubtaskId(null)
                                  }
                                }}
                                className="min-w-0 flex-1 rounded bg-background px-1.5 py-0.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                              />
                            ) : (
                              <span
                                onDoubleClick={() => {
                                  setEditingSubtaskId(subtask.id)
                                  setEditingSubtaskTitle(subtask.title)
                                }}
                                title="Double-click to edit"
                                className={cn(
                                  'min-w-0 flex-1 cursor-text truncate text-sm',
                                  subtask.isCompleted
                                    ? 'text-muted-foreground line-through'
                                    : 'text-foreground',
                                )}
                              >
                                {subtask.title}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSubtask(subtask)}
                              title="Delete subtask"
                              className="rounded p-1 text-muted-foreground/50 transition-colors hover:bg-destructive/10 hover:text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  </>
                )}

                <div className="flex items-center gap-1.5 pt-0.5">
                  <input
                    type="text"
                    value={newSubtaskTitle}
                    onChange={(e) => setNewSubtaskTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        void handleAddSubtask()
                      }
                    }}
                    placeholder="Add subtask and press Enter..."
                    className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2.5 text-sm focus:border-ring focus:outline-none"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleAddSubtask()}
                    disabled={!newSubtaskTitle.trim()}
                    className="h-8 px-2.5 text-xs"
                  >
                    <Plus className="mr-1 h-3.5 w-3.5" />
                    Add
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1 text-[11px] text-muted-foreground">
                  <span>Status</span>
                  <select
                    value={statusId}
                    onChange={(e) => setStatusId(e.target.value)}
                    className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground focus:border-ring focus:outline-none"
                  >
                    {statuses.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-1 text-[11px] text-muted-foreground">
                  <span>Due Date</span>
                  <DatePicker
                    value={dueDate}
                    onChange={setDueDate}
                    align="right"
                    openDirection="down"
                    ariaLabel="Due Date"
                  />
                </div>

                <div className="space-y-1 text-[11px] text-muted-foreground">
                  <div className="flex items-center justify-between">
                    <span>Project</span>
                    {onOpenProjectManager && (
                      <button
                        type="button"
                        onClick={onOpenProjectManager}
                        className="text-[11px] text-primary hover:underline"
                      >
                        + New
                      </button>
                    )}
                  </div>
                  <select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground focus:border-ring focus:outline-none"
                  >
                    <option value="">None</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 text-[11px] text-muted-foreground">
                  <div className="flex items-center justify-between">
                    <span>Milestone</span>
                    {onOpenMilestoneManager && (
                      <button
                        type="button"
                        onClick={onOpenMilestoneManager}
                        className="text-[11px] text-primary hover:underline"
                      >
                        + New
                      </button>
                    )}
                  </div>
                  <select
                    value={milestoneId}
                    onChange={(e) => {
                      const nextMid = e.target.value
                      setMilestoneId(nextMid)
                      if (nextMid && !projectId) {
                        const m = milestones.find((item) => item.id === nextMid)
                        if (m?.projectId) setProjectId(m.projectId)
                      }
                    }}
                    className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground focus:border-ring focus:outline-none"
                  >
                    <option value="">None</option>
                    {filteredMilestones.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Notes..."
                rows={3}
                className="w-full resize-none rounded-lg border border-border bg-background/60 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
              />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-border bg-background/50 px-3 py-2.5">
                <span className="text-xs text-muted-foreground">Total Time Tracked</span>
                <span className="text-sm font-semibold tabular-nums text-foreground">
                  {formatDuration(totalMinutes)}
                </span>
              </div>

              {historyData && historyData.byStatus.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {historyData.byStatus.map((item) => {
                    const st = statusMap.get(item.statusId)
                    return (
                      <span
                        key={item.statusId}
                        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background/50 px-2.5 py-1 text-xs"
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: st?.color ?? '#64748b' }}
                        />
                        <span className="text-muted-foreground">
                          {st?.name ?? 'Deleted status'}
                        </span>
                        <span className="font-medium tabular-nums text-foreground">
                          {formatDuration(item.minutes)}
                        </span>
                      </span>
                    )
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={manualStatusId}
                  onChange={(e) => setManualStatusId(e.target.value)}
                  aria-label="Log time for status"
                  className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground focus:outline-none"
                >
                  {statuses.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <DatePicker
                  value={manualDate}
                  onChange={setManualDate}
                  allowClear={false}
                  ariaLabel="Time spent date"
                  className="w-[132px]"
                />
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={manualMinutes}
                  onChange={(e) => setManualMinutes(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void handleLogManualTime()
                    }
                  }}
                  placeholder="Min"
                  className="h-8 w-20 rounded-md border border-border bg-background px-2.5 text-xs focus:border-ring focus:outline-none"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleLogManualTime()}
                  disabled={isLoggingTime || !manualMinutes.trim()}
                  className="h-8 px-3 text-xs"
                >
                  <Plus className="mr-1 h-3 w-3" />
                  Log
                </Button>
              </div>

              <div className="space-y-1.5 border-t border-border pt-3">
                <span className="text-xs font-medium text-muted-foreground">
                  Transition History
                </span>
                {historyData && historyData.history.length > 0 ? (
                  <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
                    {historyData.history.map((entry) => {
                      const fromSt = entry.fromStatusId ? statusMap.get(entry.fromStatusId) : null
                      const toSt = entry.toStatusId ? statusMap.get(entry.toStatusId) : null
                      const isManualLog =
                        entry.fromStatusId !== null && entry.fromStatusId === entry.toStatusId
                      return (
                        <div
                          key={entry.id}
                          className="flex items-center justify-between gap-2 rounded-md bg-background/50 px-2.5 py-1.5 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-1.5 truncate">
                            {entry.fromStatusId === null ? (
                              <span className="truncate text-muted-foreground">
                                Created in{' '}
                                <span className="font-medium text-foreground">
                                  {toSt?.name ?? 'Unknown'}
                                </span>
                              </span>
                            ) : isManualLog ? (
                              <span className="truncate text-muted-foreground">
                                Logged in{' '}
                                <span className="font-medium text-foreground">
                                  {toSt?.name ?? 'Unknown'}
                                </span>
                              </span>
                            ) : (
                              <span className="flex min-w-0 items-center gap-1 truncate">
                                <span className="truncate font-medium text-foreground">
                                  {fromSt?.name ?? 'Deleted'}
                                </span>
                                <ArrowRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                                <span className="truncate font-medium text-foreground">
                                  {toSt?.name ?? 'Deleted'}
                                </span>
                              </span>
                            )}
                            {entry.timeSpentMinutes > 0 && (
                              <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-foreground">
                                {formatDuration(entry.timeSpentMinutes)}
                              </span>
                            )}
                          </div>
                          <span className="shrink-0 text-[11px] text-muted-foreground">
                            {formatTimestamp(entry.changedAt)}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <p className="py-3 text-center text-xs text-muted-foreground">
                    No transitions recorded yet.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border px-4 py-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setConfirmDeleteTask(true)}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="mr-1.5 h-3.5 w-3.5" />
            Delete
          </Button>

          <div className="flex items-center gap-2">
            {task.completedAt && onRestore && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onRestore(task.id, statusId)
                  onClose()
                }}
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Restore
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={!title.trim()}>
              Save
            </Button>
          </div>
        </div>
      </form>
      <ConfirmDialog
        open={confirmDeleteTask}
        title="Delete Task"
        message={`Are you sure you want to delete "${task.title}"?`}
        onCancel={() => setConfirmDeleteTask(false)}
        onConfirm={() => {
          setConfirmDeleteTask(false)
          onDelete(task.id)
          onClose()
        }}
      />
      <ConfirmDialog
        open={Boolean(confirmDeleteSubtask)}
        title="Delete Subtask"
        message={`Are you sure you want to delete "${confirmDeleteSubtask?.title ?? ''}"?`}
        onCancel={() => setConfirmDeleteSubtask(null)}
        onConfirm={() => {
          if (confirmDeleteSubtask) void handleDeleteSubtask(confirmDeleteSubtask)
          setConfirmDeleteSubtask(null)
        }}
      />
    </div>
  )
}
