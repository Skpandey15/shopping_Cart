import { useState, useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Activity, Trash2, PauseCircle, PlayCircle, Wifi, WifiOff } from 'lucide-react'
import { fetchLogEvents } from '../api/events'
import { useDashboardStore } from '../store/dashboardStore'
import { LiveLogFeed } from '../components/LiveLogFeed'
import { LevelBadge, ServiceBadge } from '../components/ui/Badge'
import { formatDistanceToNow } from 'date-fns'
import { useNavigate } from 'react-router-dom'
import type { LogLevel } from '../types'
import { SERVICES } from '../types'
import clsx from 'clsx'

const LOG_LEVELS: LogLevel[] = ['CRITICAL', 'ERROR', 'WARN', 'INFO', 'DEBUG']
const LEVEL_ROW_BG: Record<LogLevel, string> = {
  CRITICAL: 'bg-red-50 border-l-2 border-red-500',
  ERROR: 'bg-red-50/50 border-l-2 border-red-300',
  WARN: 'bg-amber-50/50 border-l-2 border-amber-300',
  INFO: 'bg-blue-50/30 border-l-2 border-blue-200',
  DEBUG: 'bg-gray-50/50 border-l-2 border-gray-200',
}

export function LiveFeed() {
  const [filterService, setFilterService] = useState('')
  const [filterLevel, setFilterLevel] = useState<LogLevel | ''>('')
  const [autoScroll, setAutoScroll] = useState(true)

  const { liveLogEvents, isConnected, addLogEvent } = useDashboardStore((s) => ({
    liveLogEvents: s.liveLogEvents,
    isConnected: s.isConnected,
    addLogEvent: s.addLogEvent,
  }))

  const bottomRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  // Seed initial events from REST while WS connects
  const { data: initialEvents } = useQuery({
    queryKey: ['log-events-initial'],
    queryFn: () => fetchLogEvents({ limit: 100 }),
    staleTime: Infinity,
  })

  useEffect(() => {
    if (initialEvents && liveLogEvents.length === 0) {
      initialEvents.items.forEach(addLogEvent)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEvents])

  useEffect(() => {
    if (autoScroll && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [liveLogEvents.length, autoScroll])

  const filtered = liveLogEvents.filter((e) => {
    if (filterService && e.service !== filterService) return false
    if (filterLevel && e.level !== filterLevel) return false
    return true
  })

  const handleTraceClick = (traceId: string) => {
    navigate(`/saga?traceId=${encodeURIComponent(traceId)}`)
  }

  const handleClear = () => {
    useDashboardStore.setState({ liveLogEvents: [] })
  }

  const selectClass =
    'px-3 py-1.5 text-sm border border-gray-200 rounded-lg bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500'

  return (
    <div className="p-6 max-w-screen-2xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-4 mb-5">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Live Feed</h1>
          <p className="text-sm text-gray-500 mt-0.5">Real-time log stream from all services</p>
        </div>

        <div className="ml-auto flex items-center gap-2">
          {/* Connection status */}
          <div
            className={clsx(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border',
              isConnected
                ? 'bg-green-50 text-green-700 border-green-200'
                : 'bg-red-50 text-red-600 border-red-200'
            )}
          >
            <div
              className={clsx(
                'w-1.5 h-1.5 rounded-full',
                isConnected ? 'bg-green-500 animate-pulse' : 'bg-red-400'
              )}
            />
            {isConnected ? 'Live' : 'Disconnected'}
            {isConnected ? (
              <Wifi className="h-3.5 w-3.5" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" />
            )}
          </div>

          {/* Auto scroll toggle */}
          <button
            onClick={() => setAutoScroll((v) => !v)}
            className={clsx(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors',
              autoScroll
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
            )}
          >
            {autoScroll ? (
              <PauseCircle className="h-3.5 w-3.5" />
            ) : (
              <PlayCircle className="h-3.5 w-3.5" />
            )}
            {autoScroll ? 'Auto-scroll On' : 'Auto-scroll Off'}
          </button>

          {/* Clear */}
          <button
            onClick={handleClear}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-50 text-gray-600 border border-gray-200 hover:bg-gray-100 transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 mb-4 flex flex-wrap items-center gap-3">
        <select
          value={filterService}
          onChange={(e) => setFilterService(e.target.value)}
          className={selectClass}
        >
          <option value="">All Services</option>
          {SERVICES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          value={filterLevel}
          onChange={(e) => setFilterLevel(e.target.value as LogLevel | '')}
          className={selectClass}
        >
          <option value="">All Levels</option>
          {LOG_LEVELS.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>

        <span className="ml-auto text-xs text-gray-400">
          {filtered.length} / {liveLogEvents.length} events shown
        </span>
      </div>

      {/* Log feed */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-gray-100 bg-gray-50">
          <Activity className="h-3.5 w-3.5 text-gray-400" />
          <span className="text-xs font-mono text-gray-500 font-semibold">TIMESTAMP</span>
          <span className="text-xs font-mono text-gray-500 font-semibold ml-16">SERVICE</span>
          <span className="text-xs font-mono text-gray-500 font-semibold ml-4">LEVEL</span>
          <span className="text-xs font-mono text-gray-500 font-semibold ml-6">MESSAGE</span>
        </div>

        <div
          className="overflow-y-auto"
          style={{ maxHeight: 'calc(100vh - 340px)', minHeight: '300px' }}
        >
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-sm text-gray-400">
              <Activity className="h-8 w-8 mb-2 text-gray-300" />
              <p>Waiting for log events...</p>
              {!isConnected && (
                <p className="text-xs mt-1 text-red-400">WebSocket disconnected</p>
              )}
            </div>
          ) : (
            filtered.map((event) => {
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
                    'flex items-start gap-3 px-4 py-1.5 hover:bg-black/5 transition-colors font-mono text-xs',
                    LEVEL_ROW_BG[event.level]
                  )}
                >
                  <span
                    className="text-gray-400 flex-shrink-0 w-20 truncate"
                    title={event.created_at}
                  >
                    {ts}
                  </span>
                  <div className="flex-shrink-0 w-28">
                    <ServiceBadge service={event.service} />
                  </div>
                  <div className="flex-shrink-0 w-20">
                    <LevelBadge level={event.level} />
                  </div>
                  <span className="text-gray-700 flex-1 min-w-0 break-all leading-relaxed font-sans text-xs">
                    {event.message}
                  </span>
                  <div className="flex items-center gap-1.5 flex-shrink-0 ml-auto">
                    {event.ai_label && (
                      <span className="px-1.5 py-0.5 bg-violet-100 text-violet-600 rounded text-xs font-sans whitespace-nowrap">
                        {event.ai_label}
                      </span>
                    )}
                    {event.trace_id && (
                      <button
                        onClick={() => handleTraceClick(event.trace_id!)}
                        className="px-1.5 py-0.5 bg-gray-100 hover:bg-gray-200 text-gray-500 rounded text-xs font-mono transition-colors truncate max-w-[100px]"
                        title={`View saga trace: ${event.trace_id}`}
                      >
                        {event.trace_id.slice(0, 10)}…
                      </button>
                    )}
                  </div>
                </div>
              )
            })
          )}
          <div ref={bottomRef} />
        </div>
      </div>
    </div>
  )
}
