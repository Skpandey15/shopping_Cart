import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Search, GitBranch, Clock, Activity } from 'lucide-react'
import { fetchTraceEvents } from '../api/events'
import { SagaTimeline } from '../components/SagaTimeline'
import { Spinner } from '../components/ui/Spinner'
import { EmptyState } from '../components/ui/EmptyState'
import { formatDistanceToNow } from 'date-fns'
import clsx from 'clsx'

export function SagaView() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [inputValue, setInputValue] = useState(searchParams.get('traceId') ?? '')
  const [traceId, setTraceId] = useState(searchParams.get('traceId') ?? '')

  useEffect(() => {
    const urlTraceId = searchParams.get('traceId')
    if (urlTraceId && urlTraceId !== traceId) {
      setInputValue(urlTraceId)
      setTraceId(urlTraceId)
    }
  }, [searchParams, traceId])

  const {
    data: events,
    isLoading,
    error,
    isFetching,
  } = useQuery({
    queryKey: ['trace-events', traceId],
    queryFn: () => fetchTraceEvents(traceId),
    enabled: traceId.trim().length > 0,
    retry: false,
  })

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const val = inputValue.trim()
    if (!val) return
    setTraceId(val)
    setSearchParams({ traceId: val })
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSearch(e as unknown as React.FormEvent)
  }

  const services = events ? [...new Set(events.map((e) => e.service))] : []
  const hasErrors = events?.some((e) => e.level === 'ERROR' || e.level === 'CRITICAL')

  const startTime = events?.length
    ? new Date(Math.min(...events.map((e) => new Date(e.created_at).getTime())))
    : null
  const endTime = events?.length
    ? new Date(Math.max(...events.map((e) => new Date(e.created_at).getTime())))
    : null
  const durationMs =
    startTime && endTime ? endTime.getTime() - startTime.getTime() : null

  return (
    <div className="p-6 max-w-screen-lg mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-xl font-bold text-gray-900">Saga View</h1>
        <p className="text-sm text-gray-500 mt-1">
          Trace distributed transactions across microservices
        </p>
      </div>

      {/* Search */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 mb-5">
        <form onSubmit={handleSearch}>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Search by Trace ID or Order ID
          </label>
          <div className="flex gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="e.g. trace-abc123 or order-xyz456"
                className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <button
              type="submit"
              disabled={!inputValue.trim() || isFetching}
              className="px-5 py-2.5 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {isFetching ? <Spinner size="sm" /> : <Search className="h-4 w-4" />}
              {isFetching ? 'Searching...' : 'Search'}
            </button>
          </div>
        </form>
      </div>

      {/* Loading */}
      {isLoading && (
        <div className="flex items-center justify-center py-16">
          <Spinner size="lg" />
        </div>
      )}

      {/* Error / Not found */}
      {error && !isLoading && (
        <div className="bg-white border border-gray-200 rounded-xl">
          <EmptyState
            icon={GitBranch}
            title="Trace not found"
            description={`No log events found for trace ID: "${traceId}". Try a different trace ID.`}
          />
        </div>
      )}

      {/* No search yet */}
      {!traceId && !isLoading && (
        <div className="bg-white border border-gray-200 rounded-xl">
          <EmptyState
            icon={GitBranch}
            title="Enter a trace ID to explore"
            description="Search by trace ID to visualize the full saga flow across all microservices."
          />
        </div>
      )}

      {/* Results */}
      {events && !isLoading && events.length > 0 && (
        <div className="space-y-5">
          {/* Trace summary */}
          <div className="bg-white border border-gray-200 rounded-xl p-5">
            <div className="flex flex-wrap items-start gap-4">
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wide font-semibold mb-1">
                  Trace ID
                </p>
                <p className="text-sm font-mono text-gray-800 break-all">{traceId}</p>
              </div>

              <div className="flex flex-wrap gap-6 ml-auto text-sm">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-gray-400" />
                  <span className="text-gray-500">Events:</span>
                  <span className="font-semibold text-gray-800">{events.length}</span>
                </div>
                <div className="flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-gray-400" />
                  <span className="text-gray-500">Services:</span>
                  <span className="font-semibold text-gray-800">{services.length}</span>
                </div>
                {durationMs !== null && (
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-gray-400" />
                    <span className="text-gray-500">Duration:</span>
                    <span className="font-semibold text-gray-800">{durationMs}ms</span>
                  </div>
                )}
                {hasErrors && (
                  <span className="px-2.5 py-1 bg-red-100 text-red-700 text-xs font-semibold rounded-full">
                    Contains Errors
                  </span>
                )}
              </div>
            </div>

            {/* Service pills */}
            <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-gray-100">
              <span className="text-xs text-gray-400 self-center">Spans:</span>
              {services.map((svc) => (
                <span
                  key={svc}
                  className="px-2.5 py-1 bg-gray-100 text-gray-700 text-xs rounded-full font-medium"
                >
                  {svc}
                </span>
              ))}
            </div>
          </div>

          {/* Timeline */}
          <div className="bg-white border border-gray-200 rounded-xl p-5">
            <h2 className="text-sm font-semibold text-gray-900 mb-5 flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-gray-400" />
              Event Timeline
            </h2>
            <SagaTimeline events={events} />
          </div>
        </div>
      )}
    </div>
  )
}
