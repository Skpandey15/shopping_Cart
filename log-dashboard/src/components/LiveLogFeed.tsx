import { useEffect, useRef } from 'react'
import { formatDistanceToNow } from 'date-fns'
import { useNavigate } from 'react-router-dom'
import { useDashboardStore } from '../store/dashboardStore'
import type { LogEvent, LogLevel } from '../types'
import { LevelBadge, ServiceBadge } from './ui/Badge'
import clsx from 'clsx'

interface Props {
  events?: LogEvent[]
  filterService?: string
  filterLevel?: LogLevel
  autoScroll?: boolean
  maxHeight?: string
}

const LEVEL_ROW_BG: Record<LogLevel, string> = {
  CRITICAL: 'bg-red-50 border-l-2 border-red-500',
  ERROR: 'bg-red-50/50 border-l-2 border-red-300',
  WARN: 'bg-amber-50/50 border-l-2 border-amber-300',
  INFO: 'bg-blue-50/30 border-l-2 border-blue-200',
  DEBUG: 'bg-gray-50/50 border-l-2 border-gray-200',
}

export function LiveLogFeed({ events, filterService, filterLevel, autoScroll = true, maxHeight = '420px' }: Props) {
  const liveLogEvents = useDashboardStore((s) => s.liveLogEvents)
  const bottomRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  const displayEvents = events ?? liveLogEvents

  const filtered = displayEvents.filter((e) => {
    if (filterService && e.service !== filterService) return false
    if (filterLevel && e.level !== filterLevel) return false
    return true
  })

  useEffect(() => {
    if (autoScroll && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [filtered.length, autoScroll])

  const handleTraceClick = (traceId: string) => {
    navigate(`/saga?traceId=${encodeURIComponent(traceId)}`)
  }

  if (filtered.length === 0) {
    return (
      <div className="flex items-center justify-center py-12 text-sm text-gray-400">
        No log events to display
      </div>
    )
  }

  return (
    <div
      className="overflow-y-auto font-mono text-xs"
      style={{ maxHeight }}
    >
      {filtered.map((event) => {
        const ts = (() => {
          try {
            return new Date(event.created_at).toLocaleTimeString()
          } catch {
            return event.created_at
          }
        })()

        return (
          <div
            key={event.id}
            className={clsx(
              'flex items-start gap-2 px-3 py-1.5 hover:bg-black/5 transition-colors',
              LEVEL_ROW_BG[event.level]
            )}
          >
            <span className="text-gray-400 flex-shrink-0 w-20 truncate" title={event.created_at}>
              {ts}
            </span>

            <div className="flex-shrink-0">
              <ServiceBadge service={event.service} />
            </div>

            <div className="flex-shrink-0">
              <LevelBadge level={event.level} />
            </div>

            <span className="text-gray-700 flex-1 min-w-0 break-all leading-relaxed">
              {event.message}
            </span>

            <div className="flex items-center gap-1.5 flex-shrink-0 ml-auto">
              {event.ai_label && (
                <span className="px-1.5 py-0.5 bg-violet-100 text-violet-600 rounded text-xs font-sans">
                  {event.ai_label}
                </span>
              )}
              {event.trace_id && (
                <button
                  onClick={() => handleTraceClick(event.trace_id!)}
                  className="px-1.5 py-0.5 bg-gray-100 hover:bg-gray-200 text-gray-500 rounded text-xs font-sans transition-colors truncate max-w-[120px]"
                  title={`View trace: ${event.trace_id}`}
                >
                  {event.trace_id.slice(0, 12)}…
                </button>
              )}
            </div>
          </div>
        )
      })}
      <div ref={bottomRef} />
    </div>
  )
}
