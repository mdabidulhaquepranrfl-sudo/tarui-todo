import { useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/DatePicker'
import type { TaskStatus } from '@/types/task'

interface QuickAddTaskProps {
  statuses: TaskStatus[]
  defaultStatusId: string
  defaultDueDate?: string | null
  onAddTask: (input: { title: string; statusId: string; dueDate: string | null }) => void
}

export function QuickAddTask({
  statuses,
  defaultStatusId,
  defaultDueDate = null,
  onAddTask,
}: QuickAddTaskProps) {
  const [title, setTitle] = useState('')
  const [statusId, setStatusId] = useState(defaultStatusId)
  const [dueDate, setDueDate] = useState<string>(defaultDueDate ?? '')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const isEditing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable

      if (!isEditing && (e.key === 'n' || e.key === 'N')) {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) return
    onAddTask({
      title: trimmed,
      statusId,
      dueDate: dueDate || null,
    })
    setTitle('')
    setDueDate(defaultDueDate ?? '')
    inputRef.current?.focus()
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 shadow-xs focus-within:border-ring"
    >
      <Plus className="h-4 w-4 shrink-0 text-muted-foreground" />
      <input
        ref={inputRef}
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Add a task... (Press N)"
        className="h-7 flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
      />

      <div className="flex items-center gap-1.5">
        <DatePicker
          value={dueDate}
          onChange={setDueDate}
          align="right"
          openDirection="up"
          ariaLabel="Due date"
          className="h-7 w-[132px]"
        />

        <select
          value={statusId}
          onChange={(e) => setStatusId(e.target.value)}
          aria-label="Task status"
          className="h-7 cursor-pointer rounded border border-border bg-background px-2 text-xs text-foreground focus:outline-none"
        >
          {statuses.map((status) => (
            <option key={status.id} value={status.id}>
              {status.name}
            </option>
          ))}
        </select>

        <Button type="submit" size="xs" disabled={!title.trim()}>
          Add
        </Button>
      </div>
    </form>
  )
}
