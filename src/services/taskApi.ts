import { invoke } from '@tauri-apps/api/core'
import type {
  Milestone,
  Project,
  StatusHistoryEntry,
  Subtask,
  Task,
  TaskHistory,
  TaskStatus,
} from '@/types/task'

export interface InitialData {
  statuses: TaskStatus[]
  projects: Project[]
  milestones: Milestone[]
  tasks: Task[]
}

interface FallbackData extends InitialData {
  histories?: StatusHistoryEntry[]
  subtasks?: Subtask[]
}

const STORAGE_KEY = 'todo-desktop-fallback-v1'

const DEFAULT_STATUSES: TaskStatus[] = [
  { id: 'status-todo', name: 'New', color: '#64748b', order: 0, isDefault: true },
  { id: 'status-in-progress', name: 'In Progress', color: '#3b82f6', order: 1, isDefault: false },
  { id: 'status-review', name: 'In Review', color: '#f59e0b', order: 2, isDefault: false },
]

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

function readLocalFallback(): FallbackData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as FallbackData
      if (Array.isArray(parsed.statuses) && parsed.statuses.length > 0 && Array.isArray(parsed.tasks)) {
        return {
          statuses: parsed.statuses,
          projects: Array.isArray(parsed.projects) ? parsed.projects : [],
          milestones: Array.isArray(parsed.milestones)
            ? parsed.milestones.map((m) => ({ ...m, projectId: m.projectId ?? null }))
            : [],
          tasks: parsed.tasks.map((t) => ({
            ...t,
            projectId: t.projectId ?? null,
            milestoneId: t.milestoneId ?? null,
            totalMinutes: t.totalMinutes ?? 0,
            subtaskTotal: t.subtaskTotal ?? 0,
            subtaskCompleted: t.subtaskCompleted ?? 0,
          })),
          histories: Array.isArray(parsed.histories) ? parsed.histories : [],
          subtasks: Array.isArray(parsed.subtasks) ? parsed.subtasks : [],
        }
      }
    }
  } catch {
    // ignore corrupted fallback storage
  }
  const initial: FallbackData = {
    statuses: DEFAULT_STATUSES,
    projects: [],
    milestones: [],
    tasks: [],
    histories: [],
    subtasks: [],
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(initial))
  return initial
}

function writeLocalFallback(data: FallbackData): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export const taskApi = {
  async loadInitialData(): Promise<InitialData> {
    if (isTauriRuntime()) {
      return invoke<InitialData>('load_initial_data')
    }
    return readLocalFallback()
  },

  async createTask(input: {
    title: string
    description?: string
    statusId?: string
    dueDate?: string | null
  }): Promise<Task> {
    if (isTauriRuntime()) {
      return invoke<Task>('create_task', { input })
    }
    const data = readLocalFallback()
    const now = new Date().toISOString()
    const defaultStatus = data.statuses.find((s) => s.isDefault) ?? data.statuses[0]
    const task: Task = {
      id: makeId('task'),
      title: input.title.trim(),
      description: input.description?.trim() ?? '',
      statusId: input.statusId ?? defaultStatus.id,
      projectId: null,
      milestoneId: null,
      dueDate: input.dueDate ?? null,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
      order: data.tasks.reduce((max, t) => Math.max(max, t.order), -1) + 1,
      totalMinutes: 0,
      subtaskTotal: 0,
      subtaskCompleted: 0,
    }
    data.tasks.push(task)
    data.histories = [
      ...(data.histories ?? []),
      {
        id: makeId('hist'),
        taskId: task.id,
        fromStatusId: null,
        toStatusId: task.statusId,
        timeSpentMinutes: 0,
        changedAt: now,
      },
    ]
    writeLocalFallback(data)
    return task
  },

  async updateTask(
    taskId: string,
    patch: {
      title?: string
      description?: string
      statusId?: string
      projectId?: string | null
      milestoneId?: string | null
      dueDate?: string | null
    },
  ): Promise<Task> {
    if (isTauriRuntime()) {
      return invoke<Task>('update_task', { taskId, input: patch })
    }
    const data = readLocalFallback()
    const now = new Date().toISOString()
    let updated: Task | null = null
    data.tasks = data.tasks.map((t) => {
      if (t.id !== taskId) return t
      updated = { ...t, ...patch, updatedAt: now }
      return updated
    })
    writeLocalFallback(data)
    if (!updated) throw new Error('Task not found')
    return updated
  },

  async moveTaskToStatus(
    taskId: string,
    nextStatusId: string,
    timeSpentMinutes?: number,
  ): Promise<Task> {
    if (isTauriRuntime()) {
      return invoke<Task>('move_task_to_status', {
        taskId,
        nextStatusId,
        timeSpentMinutes: timeSpentMinutes ?? null,
      })
    }
    const minutes = Math.max(0, timeSpentMinutes ?? 0)
    const data = readLocalFallback()
    const now = new Date().toISOString()
    let updated: Task | null = null
    let prevStatusId: string | null = null
    data.tasks = data.tasks.map((t) => {
      if (t.id !== taskId) return t
      prevStatusId = t.statusId
      updated = {
        ...t,
        statusId: nextStatusId,
        updatedAt: now,
        totalMinutes: (t.totalMinutes ?? 0) + (t.statusId !== nextStatusId ? minutes : 0),
      }
      return updated
    })
    if (updated && prevStatusId && prevStatusId !== nextStatusId) {
      data.histories = [
        ...(data.histories ?? []),
        {
          id: makeId('hist'),
          taskId,
          fromStatusId: prevStatusId,
          toStatusId: nextStatusId,
          timeSpentMinutes: minutes,
          changedAt: now,
        },
      ]
    }
    writeLocalFallback(data)
    if (!updated) throw new Error('Task not found')
    return updated
  },

  async restoreTask(taskId: string, targetStatusId?: string | null): Promise<Task> {
    if (isTauriRuntime()) {
      return invoke<Task>('restore_task', {
        taskId,
        targetStatusId: targetStatusId ?? null,
      })
    }
    const data = readLocalFallback()
    const now = new Date().toISOString()
    let updated: Task | null = null
    let prevStatusId: string | null = null
    data.tasks = data.tasks.map((t) => {
      if (t.id !== taskId) return t
      prevStatusId = t.statusId
      const nextStatusId = targetStatusId ?? t.statusId
      updated = { ...t, completedAt: null, statusId: nextStatusId, updatedAt: now }
      return updated
    })
    if (updated && prevStatusId && targetStatusId && targetStatusId !== prevStatusId) {
      data.histories = [
        ...(data.histories ?? []),
        {
          id: makeId('hist'),
          taskId,
          fromStatusId: prevStatusId,
          toStatusId: targetStatusId,
          timeSpentMinutes: 0,
          changedAt: now,
        },
      ]
    }
    writeLocalFallback(data)
    if (!updated) throw new Error('Task not found')
    return updated
  },

  async getTaskHistory(taskId: string): Promise<TaskHistory> {
    if (isTauriRuntime()) {
      return invoke<TaskHistory>('get_task_history', { taskId })
    }
    const data = readLocalFallback()
    const history = (data.histories ?? [])
      .filter((h) => h.taskId === taskId)
      .sort((a, b) => b.changedAt.localeCompare(a.changedAt))
    const totals = new Map<string, number>()
    let totalMinutes = 0
    for (const entry of history) {
      if (entry.timeSpentMinutes > 0) {
        totalMinutes += entry.timeSpentMinutes
        const sid = entry.fromStatusId ?? entry.toStatusId
        if (sid) totals.set(sid, (totals.get(sid) ?? 0) + entry.timeSpentMinutes)
      }
    }
    const byStatus = data.statuses
      .filter((s) => (totals.get(s.id) ?? 0) > 0)
      .map((s) => ({ statusId: s.id, minutes: totals.get(s.id)! }))
    return { taskId, totalMinutes, byStatus, history }
  },

  async addManualTimeEntry(
    taskId: string,
    statusId: string,
    minutes: number,
    spentDate?: string | null,
  ): Promise<TaskHistory> {
    if (isTauriRuntime()) {
      return invoke<TaskHistory>('add_manual_time_entry', {
        taskId,
        statusId,
        minutes,
        spentDate: spentDate ?? null,
      })
    }
    const data = readLocalFallback()
    const changedAt = spentDate ? `${spentDate}T12:00:00.000Z` : new Date().toISOString()
    data.histories = [
      ...(data.histories ?? []),
      {
        id: makeId('hist'),
        taskId,
        fromStatusId: statusId,
        toStatusId: statusId,
        timeSpentMinutes: minutes,
        changedAt,
      },
    ]
    data.tasks = data.tasks.map((t) =>
      t.id === taskId ? { ...t, totalMinutes: (t.totalMinutes ?? 0) + minutes } : t,
    )
    writeLocalFallback(data)
    return this.getTaskHistory(taskId)
  },

  async toggleCompleteTask(taskId: string): Promise<Task> {
    if (isTauriRuntime()) {
      return invoke<Task>('toggle_complete_task', { taskId })
    }
    const data = readLocalFallback()
    const now = new Date().toISOString()
    let updated: Task | null = null
    data.tasks = data.tasks.map((t) => {
      if (t.id !== taskId) return t
      updated = { ...t, completedAt: t.completedAt ? null : now, updatedAt: now }
      return updated
    })
    writeLocalFallback(data)
    if (!updated) throw new Error('Task not found')
    return updated
  },

  async deleteTask(taskId: string): Promise<void> {
    if (isTauriRuntime()) {
      return invoke<void>('delete_task', { taskId })
    }
    const data = readLocalFallback()
    data.tasks = data.tasks.filter((t) => t.id !== taskId)
    writeLocalFallback(data)
  },

  async createStatus(name: string, color: string): Promise<TaskStatus[]> {
    if (isTauriRuntime()) {
      return invoke<TaskStatus[]>('create_status', { name, color })
    }
    const data = readLocalFallback()
    const ordered = [...data.statuses].sort((a, b) => a.order - b.order)
    const status: TaskStatus = {
      id: makeId('status'),
      name: name.trim(),
      color,
      order: ordered.length,
      isDefault: false,
    }
    ordered.push(status)
    data.statuses = ordered.map((s, idx) => ({ ...s, order: idx }))
    writeLocalFallback(data)
    return data.statuses
  },

  async renameStatus(statusId: string, name: string): Promise<TaskStatus[]> {
    if (isTauriRuntime()) {
      return invoke<TaskStatus[]>('rename_status', { statusId, name })
    }
    const data = readLocalFallback()
    data.statuses = data.statuses.map((s) => (s.id === statusId ? { ...s, name: name.trim() } : s))
    writeLocalFallback(data)
    return data.statuses
  },

  async updateStatusColor(statusId: string, color: string): Promise<TaskStatus[]> {
    if (isTauriRuntime()) {
      return invoke<TaskStatus[]>('update_status_color', { statusId, color })
    }
    const data = readLocalFallback()
    data.statuses = data.statuses.map((s) => (s.id === statusId ? { ...s, color } : s))
    writeLocalFallback(data)
    return data.statuses
  },

  async setDefaultStatus(statusId: string): Promise<TaskStatus[]> {
    if (isTauriRuntime()) {
      return invoke<TaskStatus[]>('set_default_status', { statusId })
    }
    const data = readLocalFallback()
    data.statuses = data.statuses.map((s) => ({ ...s, isDefault: s.id === statusId }))
    writeLocalFallback(data)
    return data.statuses
  },

  async reorderStatus(statusId: string, direction: 'up' | 'down'): Promise<TaskStatus[]> {
    if (isTauriRuntime()) {
      return invoke<TaskStatus[]>('reorder_status', { statusId, direction })
    }
    if (statusId === 'status-todo') {
      throw new Error("First status ('New') cannot be reordered")
    }
    const data = readLocalFallback()
    const ordered = [...data.statuses].sort((a, b) => a.order - b.order)
    const idx = ordered.findIndex((s) => s.id === statusId)
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1
    if (idx > 1 && direction === 'up') {
      const [moved] = ordered.splice(idx, 1)
      ordered.splice(targetIdx, 0, moved)
    } else if (idx !== -1 && direction === 'down' && idx < ordered.length - 1) {
      const [moved] = ordered.splice(idx, 1)
      ordered.splice(targetIdx, 0, moved)
    }
    data.statuses = ordered.map((s, order) => ({ ...s, order }))
    writeLocalFallback(data)
    return data.statuses
  },

  async deleteStatus(statusId: string): Promise<InitialData> {
    if (isTauriRuntime()) {
      return invoke<InitialData>('delete_status', { statusId })
    }
    if (statusId === 'status-todo') {
      throw new Error("First status ('New') cannot be deleted")
    }
    const data = readLocalFallback()
    if (data.statuses.length <= 1) return data
    const fallback = data.statuses.find((s) => s.id !== statusId && s.isDefault) ?? data.statuses.find((s) => s.id !== statusId)!
    data.tasks = data.tasks.map((t) => (t.statusId === statusId ? { ...t, statusId: fallback.id } : t))
    const remaining = data.statuses.filter((s) => s.id !== statusId)
    const hasDefault = remaining.some((s) => s.isDefault)
    data.statuses = remaining
      .sort((a, b) => a.order - b.order)
      .map((s, idx) => ({ ...s, order: idx, isDefault: hasDefault ? s.isDefault : idx === 0 }))
    writeLocalFallback(data)
    return data
  },

  async createProject(name: string, color: string, description?: string): Promise<Project[]> {
    if (isTauriRuntime()) {
      return invoke<Project[]>('create_project', {
        name,
        color,
        description: description ?? null,
      })
    }
    const data = readLocalFallback()
    const project: Project = {
      id: makeId('project'),
      name: name.trim(),
      color,
      description: description?.trim() ?? '',
      order: data.projects.length,
    }
    data.projects = [...data.projects, project]
    writeLocalFallback(data)
    return data.projects
  },

  async renameProject(projectId: string, name: string): Promise<Project[]> {
    if (isTauriRuntime()) {
      return invoke<Project[]>('rename_project', { projectId, name })
    }
    const data = readLocalFallback()
    data.projects = data.projects.map((p) =>
      p.id === projectId ? { ...p, name: name.trim() } : p,
    )
    writeLocalFallback(data)
    return data.projects
  },

  async deleteProject(projectId: string): Promise<InitialData> {
    if (isTauriRuntime()) {
      return invoke<InitialData>('delete_project', { projectId })
    }
    const data = readLocalFallback()
    data.projects = data.projects.filter((p) => p.id !== projectId)
    data.milestones = data.milestones.map((m) =>
      m.projectId === projectId ? { ...m, projectId: null } : m,
    )
    data.tasks = data.tasks.map((t) =>
      t.projectId === projectId ? { ...t, projectId: null } : t,
    )
    writeLocalFallback(data)
    return data
  },

  async createMilestone(
    name: string,
    color: string,
    projectId?: string | null,
    dueDate?: string | null,
  ): Promise<Milestone[]> {
    if (isTauriRuntime()) {
      return invoke<Milestone[]>('create_milestone', {
        name,
        color,
        projectId: projectId ?? null,
        dueDate: dueDate ?? null,
      })
    }
    const data = readLocalFallback()
    const milestone: Milestone = {
      id: makeId('milestone'),
      name: name.trim(),
      color,
      projectId: projectId ?? null,
      dueDate: dueDate ?? null,
      order: data.milestones.length,
    }
    data.milestones = [...data.milestones, milestone]
    writeLocalFallback(data)
    return data.milestones
  },

  async renameMilestone(milestoneId: string, name: string): Promise<Milestone[]> {
    if (isTauriRuntime()) {
      return invoke<Milestone[]>('rename_milestone', { milestoneId, name })
    }
    const data = readLocalFallback()
    data.milestones = data.milestones.map((m) =>
      m.id === milestoneId ? { ...m, name: name.trim() } : m,
    )
    writeLocalFallback(data)
    return data.milestones
  },

  async deleteMilestone(milestoneId: string): Promise<InitialData> {
    if (isTauriRuntime()) {
      return invoke<InitialData>('delete_milestone', { milestoneId })
    }
    const data = readLocalFallback()
    data.milestones = data.milestones.filter((m) => m.id !== milestoneId)
    data.tasks = data.tasks.map((t) =>
      t.milestoneId === milestoneId ? { ...t, milestoneId: null } : t,
    )
    writeLocalFallback(data)
    return data
  },

  async getTaskSubtasks(taskId: string): Promise<Subtask[]> {
    if (isTauriRuntime()) {
      return invoke<Subtask[]>('get_task_subtasks', { taskId })
    }
    const data = readLocalFallback()
    return (data.subtasks ?? []).filter((s) => s.taskId === taskId).sort((a, b) => a.order - b.order)
  },

  async createSubtask(taskId: string, title: string): Promise<Subtask> {
    if (isTauriRuntime()) {
      return invoke<Subtask>('create_subtask', { taskId, title })
    }
    const data = readLocalFallback()
    const existing = (data.subtasks ?? []).filter((s) => s.taskId === taskId)
    const subtask: Subtask = {
      id: makeId('subtask'),
      taskId,
      title: title.trim(),
      isCompleted: false,
      order: existing.length,
    }
    data.subtasks = [...(data.subtasks ?? []), subtask]
    data.tasks = data.tasks.map((t) =>
      t.id === taskId ? { ...t, subtaskTotal: (t.subtaskTotal ?? 0) + 1 } : t,
    )
    writeLocalFallback(data)
    return subtask
  },

  async toggleSubtask(subtaskId: string): Promise<Subtask> {
    if (isTauriRuntime()) {
      return invoke<Subtask>('toggle_subtask', { subtaskId })
    }
    const data = readLocalFallback()
    let updated: Subtask | null = null
    data.subtasks = (data.subtasks ?? []).map((s) => {
      if (s.id !== subtaskId) return s
      updated = { ...s, isCompleted: !s.isCompleted }
      return updated
    })
    if (!updated) throw new Error('Subtask not found')
    const delta = (updated as Subtask).isCompleted ? 1 : -1
    const taskId = (updated as Subtask).taskId
    data.tasks = data.tasks.map((t) =>
      t.id === taskId ? { ...t, subtaskCompleted: Math.max(0, (t.subtaskCompleted ?? 0) + delta) } : t,
    )
    writeLocalFallback(data)
    return updated
  },

  async renameSubtask(subtaskId: string, title: string): Promise<Subtask> {
    if (isTauriRuntime()) {
      return invoke<Subtask>('rename_subtask', { subtaskId, title })
    }
    const data = readLocalFallback()
    let updated: Subtask | null = null
    data.subtasks = (data.subtasks ?? []).map((s) => {
      if (s.id !== subtaskId) return s
      updated = { ...s, title: title.trim() }
      return updated
    })
    if (!updated) throw new Error('Subtask not found')
    writeLocalFallback(data)
    return updated
  },

  async deleteSubtask(subtaskId: string): Promise<void> {
    if (isTauriRuntime()) {
      return invoke<void>('delete_subtask', { subtaskId })
    }
    const data = readLocalFallback()
    const target = (data.subtasks ?? []).find((s) => s.id === subtaskId)
    data.subtasks = (data.subtasks ?? []).filter((s) => s.id !== subtaskId)
    if (target) {
      data.tasks = data.tasks.map((t) =>
        t.id === target.taskId
          ? {
              ...t,
              subtaskTotal: Math.max(0, (t.subtaskTotal ?? 0) - 1),
              subtaskCompleted: target.isCompleted
                ? Math.max(0, (t.subtaskCompleted ?? 0) - 1)
                : (t.subtaskCompleted ?? 0),
            }
          : t,
      )
    }
    writeLocalFallback(data)
  },
}
