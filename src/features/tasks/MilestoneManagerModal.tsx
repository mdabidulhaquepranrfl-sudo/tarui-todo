import { useState } from 'react'
import { Flag, Plus, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DatePicker } from '@/components/ui/DatePicker'
import { cn, formatDisplayDate } from '@/lib/utils'
import type { Milestone, Project } from '@/types/task'

const MILESTONE_COLORS = [
  '#6366f1',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
]

function pickRandomColor(): string {
  return MILESTONE_COLORS[Math.floor(Math.random() * MILESTONE_COLORS.length)]
}

interface MilestoneManagerModalProps {
  open: boolean
  onClose: () => void
  milestones: Milestone[]
  projects: Project[]
  onAddMilestone: (
    name: string,
    color: string,
    projectId?: string | null,
    dueDate?: string | null,
  ) => void
  onRenameMilestone: (id: string, name: string) => void
  onDeleteMilestone: (id: string) => void
}

export function MilestoneManagerModal({
  open,
  onClose,
  milestones,
  projects,
  onAddMilestone,
  onRenameMilestone,
  onDeleteMilestone,
}: MilestoneManagerModalProps) {
  const [newName, setNewName] = useState('')
  const [newColor, setNewColor] = useState(() => pickRandomColor())
  const [hasPickedColor, setHasPickedColor] = useState(false)
  const [newProjectId, setNewProjectId] = useState('')
  const [newDueDate, setNewDueDate] = useState('')
  const [confirmDeleteMilestone, setConfirmDeleteMilestone] = useState<Milestone | null>(null)

  if (!open) return null

  const projectMap = new Map(projects.map((p) => [p.id, p]))

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newName.trim()) return
    const colorToUse = hasPickedColor ? newColor : pickRandomColor()
    onAddMilestone(newName, colorToUse, newProjectId || null, newDueDate || null)
    setNewName('')
    setNewDueDate('')
    setHasPickedColor(false)
    setNewColor(pickRandomColor())
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Flag className="h-4 w-4 text-muted-foreground" />
            Manage Milestones
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-72 space-y-1.5 overflow-y-auto p-4">
          {milestones.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No milestones yet.
            </p>
          ) : (
            milestones.map((milestone) => {
              const project = milestone.projectId
                ? projectMap.get(milestone.projectId)
                : undefined
              return (
                <div
                  key={milestone.id}
                  className="flex items-center gap-2.5 rounded-md border border-border bg-background/60 px-3 py-2"
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: milestone.color }}
                  />

                  <input
                    type="text"
                    defaultValue={milestone.name}
                    onBlur={(e) => {
                      const val = e.target.value.trim()
                      if (val && val !== milestone.name) {
                        onRenameMilestone(milestone.id, val)
                      } else {
                        e.target.value = milestone.name
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        ;(e.target as HTMLInputElement).blur()
                      }
                    }}
                    className="min-w-0 flex-1 bg-transparent text-sm focus:outline-none"
                  />

                  {project && (
                    <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                      {project.name}
                    </span>
                  )}

                  {milestone.dueDate && (
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {formatDisplayDate(milestone.dueDate)}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => setConfirmDeleteMilestone(milestone)}
                    title="Delete milestone (tasks stay intact)"
                    className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )
            })
          )}
        </div>

        <form
          onSubmit={handleCreate}
          className="space-y-2.5 border-t border-border px-4 py-3"
        >
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5">
              {MILESTONE_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => {
                    setNewColor(color)
                    setHasPickedColor(true)
                  }}
                  className={cn(
                    'h-4 w-4 rounded-full transition-transform',
                    hasPickedColor && newColor === color && 'scale-110 ring-2 ring-ring ring-offset-1',
                  )}
                  style={{ backgroundColor: color }}
                  aria-label={`Select milestone color ${color}`}
                />
              ))}
            </div>

            {projects.length > 0 && (
              <select
                value={newProjectId}
                onChange={(e) => setNewProjectId(e.target.value)}
                aria-label="Project (optional)"
                className="ml-auto h-7 max-w-[130px] rounded border border-border bg-background px-1.5 text-xs text-foreground focus:outline-none"
              >
                <option value="">No project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}

            <div className={cn(projects.length === 0 && 'ml-auto')}>
              <DatePicker
                value={newDueDate}
                onChange={setNewDueDate}
                align="right"
                openDirection="up"
                ariaLabel="Milestone target date"
                className="h-7 w-[126px]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New milestone name..."
              className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2.5 text-sm focus:border-ring focus:outline-none"
            />

            <Button type="submit" size="sm" disabled={!newName.trim()}>
              <Plus className="mr-1 h-3.5 w-3.5" />
              Add
            </Button>
          </div>
        </form>
      </div>
      <ConfirmDialog
        open={Boolean(confirmDeleteMilestone)}
        title="Delete Milestone"
        message={`Delete milestone "${confirmDeleteMilestone?.name ?? ''}"? Tasks will remain intact.`}
        onCancel={() => setConfirmDeleteMilestone(null)}
        onConfirm={() => {
          if (confirmDeleteMilestone) onDeleteMilestone(confirmDeleteMilestone.id)
          setConfirmDeleteMilestone(null)
        }}
      />
    </div>
  )
}
