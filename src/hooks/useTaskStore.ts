import { useCallback, useEffect, useMemo, useState } from 'react'
import { taskApi } from '@/services/taskApi'
import type { Milestone, Project, SidebarView, Task, TaskStatus } from '@/types/task'

export function getTodayIsoDate(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function useTaskStore() {
  const [statuses, setStatuses] = useState<TaskStatus[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reloadData = useCallback(async () => {
    try {
      const data = await taskApi.loadInitialData()
      setStatuses(data.statuses)
      setProjects(data.projects ?? [])
      setMilestones(data.milestones ?? [])
      setTasks(data.tasks)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  useEffect(() => {
    let active = true
    taskApi
      .loadInitialData()
      .then((data) => {
        if (!active) return
        setStatuses(data.statuses)
        setProjects(data.projects ?? [])
        setMilestones(data.milestones ?? [])
        setTasks(data.tasks)
        setError(null)
      })
      .catch((err) => {
        if (!active) return
        setError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const sortedStatuses = useMemo(
    () => [...statuses].sort((a, b) => a.order - b.order),
    [statuses],
  )

  const defaultStatus = useMemo(
    () => sortedStatuses.find((s) => s.isDefault) ?? sortedStatuses[0],
    [sortedStatuses],
  )

  const addTask = useCallback(
    async (input: { title: string; statusId?: string; dueDate?: string | null; description?: string }) => {
      const title = input.title.trim()
      if (!title) return null

      try {
        const created = await taskApi.createTask({
          title,
          description: input.description,
          statusId: input.statusId ?? defaultStatus?.id,
          dueDate: input.dueDate ?? null,
        })
        setTasks((prev) => [...prev, created])
        setError(null)
        return created
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
        return null
      }
    },
    [defaultStatus],
  )

  const updateTask = useCallback(
    async (
      taskId: string,
      patch: Partial<
        Pick<Task, 'title' | 'description' | 'statusId' | 'projectId' | 'milestoneId' | 'dueDate'>
      >,
    ) => {
      try {
        const updated = await taskApi.updateTask(taskId, patch)
        setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)))
        setError(null)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      }
    },
    [],
  )

  const deleteTask = useCallback(async (taskId: string) => {
    setTasks((prev) => prev.filter((task) => task.id !== taskId))
    try {
      await taskApi.deleteTask(taskId)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const toggleCompleteTask = useCallback(async (taskId: string) => {
    try {
      const updated = await taskApi.toggleCompleteTask(taskId)
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)))
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const moveTaskToStatus = useCallback(
    async (taskId: string, nextStatusId: string, timeSpentMinutes?: number) => {
      const existing = tasks.find((t) => t.id === taskId)
      if (!existing || existing.statusId === nextStatusId) return

      const addedMinutes = Math.max(0, timeSpentMinutes ?? 0)
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                statusId: nextStatusId,
                totalMinutes: (t.totalMinutes ?? 0) + addedMinutes,
              }
            : t,
        ),
      )
      try {
        const updated = await taskApi.moveTaskToStatus(taskId, nextStatusId, timeSpentMinutes)
        setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)))
        setError(null)
      } catch (err) {
        setTasks((prev) => prev.map((t) => (t.id === taskId ? existing : t)))
        setError(err instanceof Error ? err.message : String(err))
      }
    },
    [tasks],
  )

  const restoreTask = useCallback(
    async (taskId: string, targetStatusId?: string | null) => {
      try {
        const updated = await taskApi.restoreTask(taskId, targetStatusId)
        setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)))
        setError(null)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      }
    },
    [],
  )

  const addManualTimeEntry = useCallback(
    async (taskId: string, statusId: string, minutes: number, spentDate?: string | null) => {
      try {
        const summary = await taskApi.addManualTimeEntry(taskId, statusId, minutes, spentDate)
        setTasks((prev) =>
          prev.map((t) => (t.id === taskId ? { ...t, totalMinutes: summary.totalMinutes } : t)),
        )
        setError(null)
        return summary
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
        return null
      }
    },
    [],
  )

  const addStatus = useCallback(async (name: string, color = '#64748b') => {
    const trimmed = name.trim()
    if (!trimmed) return
    try {
      const next = await taskApi.createStatus(trimmed, color)
      setStatuses(next)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const renameStatus = useCallback(async (statusId: string, name: string) => {
    const trimmed = name.trim()
    if (!trimmed) return
    try {
      const next = await taskApi.renameStatus(statusId, trimmed)
      setStatuses(next)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const updateStatusColor = useCallback(async (statusId: string, color: string) => {
    try {
      const next = await taskApi.updateStatusColor(statusId, color)
      setStatuses(next)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const setDefaultStatus = useCallback(async (statusId: string) => {
    try {
      const next = await taskApi.setDefaultStatus(statusId)
      setStatuses(next)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const reorderStatus = useCallback(async (statusId: string, direction: 'up' | 'down') => {
    try {
      const next = await taskApi.reorderStatus(statusId, direction)
      setStatuses(next)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const deleteStatus = useCallback(
    async (statusId: string) => {
      if (statuses.length <= 1) return
      try {
        const next = await taskApi.deleteStatus(statusId)
        setStatuses(next.statuses)
        setTasks(next.tasks)
        setError(null)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      }
    },
    [statuses.length],
  )

  const addProject = useCallback(
    async (name: string, color = '#6366f1', description?: string) => {
      const trimmed = name.trim()
      if (!trimmed) return
      try {
        const next = await taskApi.createProject(trimmed, color, description)
        setProjects(next)
        setError(null)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      }
    },
    [],
  )

  const renameProject = useCallback(async (projectId: string, name: string) => {
    const trimmed = name.trim()
    if (!trimmed) return
    try {
      const next = await taskApi.renameProject(projectId, trimmed)
      setProjects(next)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const deleteProject = useCallback(async (projectId: string) => {
    try {
      const next = await taskApi.deleteProject(projectId)
      setProjects(next.projects)
      setMilestones(next.milestones)
      setTasks(next.tasks)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const addMilestone = useCallback(
    async (
      name: string,
      color = '#6366f1',
      projectId?: string | null,
      dueDate?: string | null,
    ) => {
      const trimmed = name.trim()
      if (!trimmed) return
      try {
        const next = await taskApi.createMilestone(trimmed, color, projectId, dueDate)
        setMilestones(next)
        setError(null)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      }
    },
    [],
  )

  const renameMilestone = useCallback(async (milestoneId: string, name: string) => {
    const trimmed = name.trim()
    if (!trimmed) return
    try {
      const next = await taskApi.renameMilestone(milestoneId, trimmed)
      setMilestones(next)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const deleteMilestone = useCallback(async (milestoneId: string) => {
    try {
      const next = await taskApi.deleteMilestone(milestoneId)
      setMilestones(next.milestones)
      setTasks(next.tasks)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const updateTaskSubtaskCounts = useCallback(
    (taskId: string, totalDelta: number, completedDelta: number) => {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                subtaskTotal: Math.max(0, (t.subtaskTotal ?? 0) + totalDelta),
                subtaskCompleted: Math.max(0, (t.subtaskCompleted ?? 0) + completedDelta),
              }
            : t,
        ),
      )
    },
    [],
  )

  const filterTasks = useCallback(
    (view: SidebarView, searchQuery: string) => {
      const today = getTodayIsoDate()
      const query = searchQuery.trim().toLowerCase()

      return tasks.filter((task) => {
        if (view.type === 'completed') {
          if (!task.completedAt) return false
        } else {
          if (task.completedAt) return false
          if (view.type === 'today' && task.dueDate !== today) return false
          if (view.type === 'upcoming' && (!task.dueDate || task.dueDate <= today)) return false
          if (view.type === 'status' && task.statusId !== view.statusId) return false
          if (view.type === 'project' && task.projectId !== view.projectId) return false
          if (view.type === 'milestone' && task.milestoneId !== view.milestoneId) return false
        }

        if (query) {
          const matchesTitle = task.title.toLowerCase().includes(query)
          const matchesDesc = task.description.toLowerCase().includes(query)
          if (!matchesTitle && !matchesDesc) return false
        }

        return true
      })
    },
    [tasks],
  )

  const counts = useMemo(() => {
    const today = getTodayIsoDate()
    let myTasks = 0
    let todayCount = 0
    let upcomingCount = 0
    let completedCount = 0
    const byStatus: Record<string, number> = {}
    const byProject: Record<string, number> = {}
    const byMilestone: Record<string, number> = {}

    for (const task of tasks) {
      if (task.completedAt) {
        completedCount += 1
        continue
      }
      myTasks += 1
      byStatus[task.statusId] = (byStatus[task.statusId] ?? 0) + 1
      if (task.projectId) {
        byProject[task.projectId] = (byProject[task.projectId] ?? 0) + 1
      }
      if (task.milestoneId) {
        byMilestone[task.milestoneId] = (byMilestone[task.milestoneId] ?? 0) + 1
      }
      if (task.dueDate === today) todayCount += 1
      if (task.dueDate && task.dueDate > today) upcomingCount += 1
    }

    return {
      myTasks,
      today: todayCount,
      upcoming: upcomingCount,
      completed: completedCount,
      byStatus,
      byProject,
      byMilestone,
    }
  }, [tasks])

  return {
    statuses: sortedStatuses,
    projects,
    milestones,
    defaultStatus,
    tasks,
    counts,
    isLoading,
    error,
    addTask,
    updateTask,
    deleteTask,
    toggleCompleteTask,
    restoreTask,
    moveTaskToStatus,
    addManualTimeEntry,
    addStatus,
    renameStatus,
    updateStatusColor,
    setDefaultStatus,
    reorderStatus,
    deleteStatus,
    addProject,
    renameProject,
    deleteProject,
    addMilestone,
    renameMilestone,
    deleteMilestone,
    updateTaskSubtaskCounts,
    reloadData,
    filterTasks,
  }
}
