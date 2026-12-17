import { useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Star, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { cn } from '@/lib/utils'
import type { TaskStatus } from '@/types/task'

const STATUS_COLORS = [
  '#64748b',
  '#3b82f6',
  '#8b5cf6',
  '#f59e0b',
  '#10b981',
  '#ef4444',
  '#ec4899',
]

interface StatusManagerModalProps {
  open: boolean
  onClose: () => void
  statuses: TaskStatus[]
  onAddStatus: (name: string, color: string) => void
  onRenameStatus: (id: string, name: string) => void
  onUpdateColor: (id: string, color: string) => void
  onSetDefault: (id: string) => void
  onReorder: (id: string, direction: 'up' | 'down') => void
  onDelete: (id: string) => void
}

function pickRandomStatusColor(): string {
  return STATUS_COLORS[Math.floor(Math.random() * STATUS_COLORS.length)]
}

export function StatusManagerModal({
  open,
  onClose,
  statuses,
  onAddStatus,
  onRenameStatus,
  onUpdateColor,
  onSetDefault,
  onReorder,
  onDelete,
}: StatusManagerModalProps) {
  const [newName, setNewName] = useState('')
  const [newColor, setNewColor] = useState(() => pickRandomStatusColor())
  const [hasPickedColor, setHasPickedColor] = useState(false)
  const [confirmDeleteStatus, setConfirmDeleteStatus] = useState<TaskStatus | null>(null)

  if (!open) return null

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newName.trim()) return
    const colorToUse = hasPickedColor ? newColor : pickRandomStatusColor()
    onAddStatus(newName, colorToUse)
    setNewName('')
    setHasPickedColor(false)
    setNewColor(pickRandomStatusColor())
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-border bg-background shadow-lg">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold">Manage Statuses</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 space-y-1.5 overflow-y-auto p-4">
          {statuses.map((status, index) => {
            const isPinned = status.id === 'status-todo'
            return (
              <div
                key={status.id}
                className="flex items-center gap-2 rounded-md border border-border bg-card px-2.5 py-1.5"
              >
                <input
                  type="color"
                  value={status.color}
                  onChange={(e) => onUpdateColor(status.id, e.target.value)}
                  aria-label={`${status.name} color`}
                  className="h-4 w-4 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
                />

                <input
                  type="text"
                  defaultValue={status.name}
                  readOnly={isPinned}
                  title={
                    isPinned
                      ? 'Fixed status (cannot be renamed, reordered, or deleted)'
                      : 'Rename status'
                  }
                  onBlur={(e) => {
                    if (isPinned) return
                    const val = e.target.value.trim()
                    if (val && val !== status.name) {
                      onRenameStatus(status.id, val)
                    } else {
                      e.target.value = status.name
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      ;(e.target as HTMLInputElement).blur()
                    }
                  }}
                  className={cn(
                    'min-w-0 flex-1 bg-transparent text-sm focus:outline-none',
                    isPinned && 'cursor-default font-medium',
                  )}
                />

                <button
                  type="button"
                  onClick={() => onSetDefault(status.id)}
                  title={status.isDefault ? 'Default status' : 'Set as default'}
                  className={cn(
                    'rounded p-1 transition-colors',
                    status.isDefault
                      ? 'text-amber-500'
                      : 'text-muted-foreground/50 hover:bg-accent hover:text-foreground',
                  )}
                >
                  <Star className="h-3.5 w-3.5" fill={status.isDefault ? 'currentColor' : 'none'} />
                </button>

                <button
                  type="button"
                  disabled={isPinned || index <= 1}
                  onClick={() => onReorder(status.id, 'up')}
                  title={
                    isPinned
                      ? 'Fixed status order cannot be changed'
                      : 'Move up'
                  }
                  className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  disabled={isPinned || index >= statuses.length - 1}
                  onClick={() => onReorder(status.id, 'down')}
                  title={
                    isPinned
                      ? 'Fixed status order cannot be changed'
                      : 'Move down'
                  }
                  className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  disabled={isPinned || statuses.length <= 1}
                  onClick={() => setConfirmDeleteStatus(status)}
                  title={
                    isPinned
                      ? 'New status cannot be deleted'
                      : 'Delete status (tasks move to default)'
                  }
                  className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )
          })}
        </div>

        <form
          onSubmit={handleCreate}
          className="flex items-center gap-2 border-t border-border px-4 py-3"
        >
          <div className="flex items-center gap-1">
            {STATUS_COLORS.map((color) => (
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
                aria-label={`Select color ${color}`}
              />
            ))}
          </div>

          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New status name..."
            className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2.5 text-sm focus:border-ring focus:outline-none"
          />

          <Button type="submit" size="sm" disabled={!newName.trim()}>
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add
          </Button>
        </form>
      </div>
      <ConfirmDialog
        open={Boolean(confirmDeleteStatus)}
        title="Delete Status"
        message={`Delete "${confirmDeleteStatus?.name ?? ''}"? Tasks in this status will move to the default status.`}
        onCancel={() => setConfirmDeleteStatus(null)}
        onConfirm={() => {
          if (confirmDeleteStatus) onDelete(confirmDeleteStatus.id)
          setConfirmDeleteStatus(null)
        }}
      />
    </div>
  )
}
