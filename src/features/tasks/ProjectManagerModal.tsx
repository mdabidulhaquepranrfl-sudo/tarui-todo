import { useState } from 'react'
import { FolderKanban, Plus, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { cn } from '@/lib/utils'
import type { Project } from '@/types/task'

const PROJECT_COLORS = [
  '#6366f1',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#8b5cf6',
]

function pickRandomColor(): string {
  return PROJECT_COLORS[Math.floor(Math.random() * PROJECT_COLORS.length)]
}

interface ProjectManagerModalProps {
  open: boolean
  onClose: () => void
  projects: Project[]
  onAddProject: (name: string, color: string, description?: string) => void
  onRenameProject: (id: string, name: string) => void
  onDeleteProject: (id: string) => void
}

export function ProjectManagerModal({
  open,
  onClose,
  projects,
  onAddProject,
  onRenameProject,
  onDeleteProject,
}: ProjectManagerModalProps) {
  const [newName, setNewName] = useState('')
  const [newColor, setNewColor] = useState(() => pickRandomColor())
  const [hasPickedColor, setHasPickedColor] = useState(false)
  const [confirmDeleteProject, setConfirmDeleteProject] = useState<Project | null>(null)

  if (!open) return null

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newName.trim()) return
    const colorToUse = hasPickedColor ? newColor : pickRandomColor()
    onAddProject(newName, colorToUse)
    setNewName('')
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
            <FolderKanban className="h-4 w-4 text-muted-foreground" />
            Manage Projects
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
          {projects.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No projects yet.
            </p>
          ) : (
            projects.map((project) => (
              <div
                key={project.id}
                className="flex items-center gap-2.5 rounded-md border border-border bg-background/60 px-3 py-2"
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: project.color }}
                />

                <input
                  type="text"
                  defaultValue={project.name}
                  onBlur={(e) => {
                    const val = e.target.value.trim()
                    if (val && val !== project.name) {
                      onRenameProject(project.id, val)
                    } else {
                      e.target.value = project.name
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      ;(e.target as HTMLInputElement).blur()
                    }
                  }}
                  className="min-w-0 flex-1 bg-transparent text-sm focus:outline-none"
                />

                <button
                  type="button"
                  onClick={() => setConfirmDeleteProject(project)}
                  title="Delete project (milestones & tasks stay intact)"
                  className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={handleCreate}
          className="space-y-2.5 border-t border-border px-4 py-3"
        >
          <div className="flex items-center gap-1.5">
            {PROJECT_COLORS.map((color) => (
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
                aria-label={`Select project color ${color}`}
              />
            ))}
            {!hasPickedColor && (
              <span className="ml-auto text-[11px] text-muted-foreground">
                Auto color
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New project name..."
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
        open={Boolean(confirmDeleteProject)}
        title="Delete Project"
        message={`Delete project "${confirmDeleteProject?.name ?? ''}"? Milestones and tasks will remain intact.`}
        onCancel={() => setConfirmDeleteProject(null)}
        onConfirm={() => {
          if (confirmDeleteProject) onDeleteProject(confirmDeleteProject.id)
          setConfirmDeleteProject(null)
        }}
      />
    </div>
  )
}
