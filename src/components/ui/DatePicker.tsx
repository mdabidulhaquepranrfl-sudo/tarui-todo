import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface DatePickerProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  align?: 'left' | 'right'
  openDirection?: 'up' | 'down'
  allowClear?: boolean
  ariaLabel?: string
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

function parseIsoDate(iso: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return { year, month, day }
}

function formatDisplayDdMmYyyy(iso: string): string {
  const parsed = parseIsoDate(iso)
  if (!parsed) return ''
  const dd = String(parsed.day).padStart(2, '0')
  const mm = String(parsed.month).padStart(2, '0')
  return `${dd}/${mm}/${parsed.year}`
}

function toIsoDate(year: number, month: number, day: number): string {
  const mm = String(month).padStart(2, '0')
  const dd = String(day).padStart(2, '0')
  return `${year}-${mm}-${dd}`
}

function getTodayIso(): string {
  const now = new Date()
  return toIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

export function DatePicker({
  value,
  onChange,
  placeholder = 'dd/mm/yyyy',
  className,
  align = 'left',
  openDirection = 'down',
  allowClear = true,
  ariaLabel,
}: DatePickerProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const parsedValue = useMemo(() => parseIsoDate(value), [value])
  const todayIso = getTodayIso()
  const todayParsed = useMemo(() => parseIsoDate(todayIso)!, [todayIso])

  const [viewYear, setViewYear] = useState(() => parsedValue?.year ?? todayParsed.year)
  const [viewMonth, setViewMonth] = useState(() => parsedValue?.month ?? todayParsed.month)

  useEffect(() => {
    if (!open) return
    const target = parsedValue ?? todayParsed
    setViewYear(target.year)
    setViewMonth(target.month)
  }, [open, parsedValue, todayParsed])

  useEffect(() => {
    if (!open) return
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    window.addEventListener('mousedown', onMouseDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const calendarDays = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth - 1, 1).getDay()
    const daysInMonth = new Date(viewYear, viewMonth, 0).getDate()
    const cells: Array<{ day: number | null; iso: string | null }> = []

    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ day: null, iso: null })
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, iso: toIsoDate(viewYear, viewMonth, d) })
    }
    return cells
  }, [viewYear, viewMonth])

  const goPrevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12)
      setViewYear((y) => y - 1)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const goNextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1)
      setViewYear((y) => y + 1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const displayText = formatDisplayDdMmYyyy(value)

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'flex h-8 w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-border bg-background px-2.5 text-xs transition-colors hover:border-ring/70 focus:border-ring focus:outline-none',
          open && 'border-ring',
          className,
        )}
      >
        <span className="flex items-center gap-1.5 truncate">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className={cn('tabular-nums', displayText ? 'text-foreground' : 'text-muted-foreground')}>
            {displayText || placeholder}
          </span>
        </span>

        {allowClear && displayText && (
          <span
            role="button"
            tabIndex={-1}
            title="Clear date"
            onClick={(e) => {
              e.stopPropagation()
              onChange('')
              setOpen(false)
            }}
            className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-3 w-3" />
          </span>
        )}
      </button>

      {open && (
        <div
          className={cn(
            'absolute z-[80] w-64 rounded-xl border border-border bg-popover p-3 shadow-2xl',
            openDirection === 'up' ? 'bottom-full mb-1.5' : 'top-full mt-1.5',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          <div className="mb-2.5 flex items-center justify-between">
            <button
              type="button"
              onClick={goPrevMonth}
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <span className="text-xs font-semibold text-foreground">
              {MONTHS[viewMonth - 1]} {viewYear}
            </span>

            <button
              type="button"
              onClick={goNextMonth}
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-medium text-muted-foreground">
            {WEEKDAYS.map((wd) => (
              <span key={wd} className="py-1">
                {wd}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {calendarDays.map((cell, idx) => {
              if (!cell.day || !cell.iso) {
                return <span key={`empty-${idx}`} className="h-7" />
              }
              const isSelected = cell.iso === value
              const isToday = cell.iso === todayIso
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    onChange(cell.iso!)
                    setOpen(false)
                  }}
                  className={cn(
                    'flex h-7 items-center justify-center rounded-md text-xs tabular-nums transition-colors',
                    isSelected
                      ? 'bg-primary font-semibold text-primary-foreground'
                      : isToday
                        ? 'border border-primary/50 bg-primary/10 font-medium text-primary hover:bg-primary/20'
                        : 'text-foreground hover:bg-accent',
                  )}
                >
                  {cell.day}
                </button>
              )
            })}
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-border pt-2">
            <button
              type="button"
              onClick={() => {
                onChange(todayIso)
                setOpen(false)
              }}
              className="rounded px-2 py-1 text-[11px] font-medium text-primary hover:bg-primary/10"
            >
              Today
            </button>
            {allowClear && value && (
              <button
                type="button"
                onClick={() => {
                  onChange('')
                  setOpen(false)
                }}
                className="rounded px-2 py-1 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
