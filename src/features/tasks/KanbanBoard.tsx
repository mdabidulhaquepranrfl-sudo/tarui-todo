import { useState } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { Calendar, Check, CheckSquare, Clock } from 'lucide-react'
import { cn, formatDisplayDate, formatDuration } from '@/lib/utils'
import type { Milestone, Task, TaskStatus } from '@/types/task'

interface KanbanBoardProps {
  tasks: Task[]
  statuses: TaskStatus[]
  milestones: Milestone[]
  onMoveTask: (taskId: string, nextStatusId: string) => void
  onToggleComplete: (taskId: string) => void
  onSelectTask: (task: Task) => void
}

function KanbanCard({
  task,
  milestone,
  onToggleComplete,
  onSelectTask,
  isOverlay = false,
}: {
  task: Task
  milestone?: Milestone
  onToggleComplete: (taskId: string) => void
  onSelectTask: (task: Task) => void
  isOverlay?: boolean
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    data: { task },
  })

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={style}
      {...(isOverlay ? {} : listeners)}
      {...(isOverlay ? {} : attributes)}
      onDoubleClick={() => onSelectTask(task)}
      className={cn(
        'group cursor-grab rounded-lg border border-border bg-card p-2.5 shadow-2xs transition-colors hover:border-ring/50 active:cursor-grabbing',
        isDragging && 'opacity-30',
        isOverlay && 'rotate-1 shadow-md',
      )}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onToggleComplete(task.id)
          }}
          title="Mark complete"
          className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-muted-foreground/40 text-transparent transition-colors hover:border-primary hover:text-primary"
        >
          <Check className="h-2.5 w-2.5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-snug text-foreground">{task.title}</p>
          {(milestone || task.dueDate || task.totalMinutes > 0 || task.subtaskTotal > 0) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              {milestone && (
                <span className="inline-flex items-center gap-1 rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: milestone.color }}
                  />
                  {milestone.name}
                </span>
              )}
              {task.subtaskTotal > 0 && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <CheckSquare className="h-3 w-3" />
                  {task.subtaskCompleted}/{task.subtaskTotal}
                </span>
              )}
              {task.dueDate && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  {formatDisplayDate(task.dueDate)}
                </span>
              )}
              {task.totalMinutes > 0 && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Clock className="h-3 w-3" />
                  {formatDuration(task.totalMinutes)}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function KanbanColumn({
  status,
  tasks,
  milestoneMap,
  onToggleComplete,
  onSelectTask,
}: {
  status: TaskStatus
  tasks: Task[]
  milestoneMap: Map<string, Milestone>
  onToggleComplete: (taskId: string) => void
  onSelectTask: (task: Task) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status.id })

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex h-full min-w-72 flex-1 shrink-0 flex-col rounded-xl border border-border bg-muted/30 p-3 transition-colors',
        isOver && 'border-ring bg-accent/30',
      )}
    >
      <div className="mb-2.5 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: status.color }}
          />
          <h3 className="text-xs font-semibold uppercase tracking-wide text-foreground">
            {status.name}
          </h3>
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">
          {tasks.length}
        </span>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
        {tasks.map((task) => (
          <KanbanCard
            key={task.id}
            task={task}
            milestone={task.milestoneId ? milestoneMap.get(task.milestoneId) : undefined}
            onToggleComplete={onToggleComplete}
            onSelectTask={onSelectTask}
          />
        ))}
      </div>
    </div>
  )
}

export function KanbanBoard({
  tasks,
  statuses,
  milestones,
  onMoveTask,
  onToggleComplete,
  onSelectTask,
}: KanbanBoardProps) {
  const [activeTask, setActiveTask] = useState<Task | null>(null)
  const milestoneMap = new Map(milestones.map((m) => [m.id, m]))

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
  )

  const handleDragStart = (event: DragStartEvent) => {
    const found = tasks.find((t) => t.id === event.active.id)
    setActiveTask(found ?? null)
  }

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveTask(null)
    const { active, over } = event
    if (!over) return

    const taskId = String(active.id)
    const targetStatusId = String(over.id)
    if (statuses.some((s) => s.id === targetStatusId)) {
      onMoveTask(taskId, targetStatusId)
    }
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="flex h-full gap-3 overflow-x-auto pb-2">
        {statuses.map((status) => (
          <KanbanColumn
            key={status.id}
            status={status}
            tasks={tasks.filter((t) => t.statusId === status.id)}
            milestoneMap={milestoneMap}
            onToggleComplete={onToggleComplete}
            onSelectTask={onSelectTask}
          />
        ))}
      </div>

      <DragOverlay>
        {activeTask ? (
          <KanbanCard
            task={activeTask}
            milestone={activeTask.milestoneId ? milestoneMap.get(activeTask.milestoneId) : undefined}
            onToggleComplete={onToggleComplete}
            onSelectTask={onSelectTask}
            isOverlay
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}
