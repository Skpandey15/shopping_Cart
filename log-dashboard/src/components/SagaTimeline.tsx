import type { LogEvent } from '../types'
import { LevelBadge } from './ui/Badge'
import clsx from 'clsx'

interface Props {
  events: LogEvent[]
}

const SERVICE_COLORS: Record<string, { dot: string; line: string; bg: string; label: string }> = {
  'order-service': {
    dot: 'bg-blue-500',
    line: 'bg-blue-200',
    bg: 'bg-blue-50',
    label: 'text-blue-700',
  },
  'inventory-service': {
    dot: 'bg-purple-500',
    line: 'bg-purple-200',
    bg: 'bg-purple-50',
    label: 'text-purple-700',
  },
  'payment-service': {
    dot: 'bg-emerald-500',
    line: 'bg-emerald-200',
    bg: 'bg-emerald-50',
    label: 'text-emerald-700',
  },
  'auth-service': {
    dot: 'bg-violet-500',
    line: 'bg-violet-200',
    bg: 'bg-violet-50',
    label: 'text-violet-700',
  },
  'api-gateway': {
    dot: 'bg-cyan-500',
    line: 'bg-cyan-200',
    bg: 'bg-cyan-50',
    label: 'text-cyan-700',
  },
}

const DEFAULT_COLOR = {
  dot: 'bg-gray-400',
  line: 'bg-gray-200',
  bg: 'bg-gray-50',
  label: 'text-gray-700',
}

export function SagaTimeline({ events }: Props) {
  const sorted = [...events].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  )

  const hasError = (event: LogEvent) =>
    event.level === 'ERROR' || event.level === 'CRITICAL'

  return (
    <div className="space-y-0">
      {sorted.map((event, idx) => {
        const colors = SERVICE_COLORS[event.service] ?? DEFAULT_COLOR
        const isError = hasError(event)
        const ts = (() => {
          try {
            return new Date(event.created_at).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })
          } catch {
            return event.created_at
          }
        })()

        return (
          <div key={event.id} className="flex gap-4">
            {/* Timeline spine */}
            <div className="flex flex-col items-center w-10 flex-shrink-0">
              <div
                className={clsx(
                  'w-3 h-3 rounded-full ring-2 ring-white flex-shrink-0 mt-3',
                  isError ? 'bg-red-500 ring-red-200' : colors.dot
                )}
              />
              {idx < sorted.length - 1 && (
                <div className={clsx('w-0.5 flex-1 mt-0.5', colors.line)} />
              )}
            </div>

            {/* Event card */}
            <div
              className={clsx(
                'flex-1 mb-3 rounded-lg border p-3 text-sm',
                isError
                  ? 'bg-red-50 border-red-200'
                  : `${colors.bg} border-gray-200`
              )}
            >
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <span
                  className={clsx(
                    'text-xs font-semibold px-2 py-0.5 rounded',
                    colors.bg,
                    colors.label
                  )}
                >
                  {event.service}
                </span>
                <LevelBadge level={event.level} />
                <span className="text-xs text-gray-400 ml-auto font-mono">{ts}</span>
              </div>

              <p className="text-gray-800 text-sm leading-relaxed">{event.message}</p>

              {event.exception_class && (
                <p className="mt-1.5 text-xs font-mono text-red-600 bg-red-100 px-2 py-1 rounded">
                  {event.exception_class}
                </p>
              )}

              {event.ai_label && (
                <div className="mt-1.5">
                  <span className="px-2 py-0.5 bg-violet-100 text-violet-600 text-xs rounded font-medium">
                    AI: {event.ai_label}
                  </span>
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
