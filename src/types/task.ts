export interface TaskStatus {
  id: string
  name: string
  color: string
  order: number
  isDefault: boolean
}

export interface StatusHistoryEntry {
  id: string
  taskId: string
  fromStatusId: string | null
  toStatusId: string | null
  timeSpentMinutes: number
  changedAt: string
}

export interface StatusTimeSummary {
  statusId: string
  minutes: number
}

export interface TaskHistory {
  taskId: string
  totalMinutes: number
  byStatus: StatusTimeSummary[]
  history: StatusHistoryEntry[]
}

export interface Project {
  id: string
  name: string
  color: string
  description: string
  order: number
}

export interface Milestone {
  id: string
  name: string
  color: string
  projectId: string | null
  dueDate: string | null
  order: number
}

export interface Subtask {
  id: string
  taskId: string
  title: string
  isCompleted: boolean
  order: number
}

export interface Task {
  id: string
  title: string
  description: string
  statusId: string
  projectId: string | null
  milestoneId: string | null
  dueDate: string | null
  completedAt: string | null
  createdAt: string
  updatedAt: string
  order: number
  totalMinutes: number
  subtaskTotal: number
  subtaskCompleted: number
}

export type ViewMode = 'list' | 'kanban'

export type SidebarView =
  | { type: 'dashboard' }
  | { type: 'my-tasks' }
  | { type: 'today' }
  | { type: 'upcoming' }
  | { type: 'completed' }
  | { type: 'status'; statusId: string }
  | { type: 'project'; projectId: string }
  | { type: 'milestone'; milestoneId: string }
