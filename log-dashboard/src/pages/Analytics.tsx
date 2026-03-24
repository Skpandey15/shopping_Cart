import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { BarChart3, Clock, CheckCircle2, Bot, TrendingUp } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { fetchErrorRates, fetchTopErrors, fetchAnalysisSummaries, fetchHeatmap } from '../api/analytics'
import { ErrorRateChart } from '../components/ErrorRateChart'
import { ErrorHeatmap } from '../components/ErrorHeatmap'
import { EmptyState } from '../components/ui/EmptyState'
import { SERVICES } from '../types'
import clsx from 'clsx'

type TimeRange = 15 | 30 | 60 | 360 | 1440

const TIME_RANGES: { label: string; value: TimeRange; bucket: number }[] = [
  { label: '15 min', value: 15, bucket: 1 },
  { label: '30 min', value: 30, bucket: 5 },
  { label: '1 hour', value: 60, bucket: 5 },
  { label: '6 hours', value: 360, bucket: 30 },
  { label: '24 hours', value: 1440, bucket: 60 },
]

function WindowLabel({ minutes }: { minutes: number }) {
  const labels: Record<number, string> = {
    5: '5 min',
    15: '15 min',
    60: '1 hour',
    360: '6 hours',
    1440: '24 hours',
  }
  return (
    <span className="px-2 py-0.5 text-xs font-semibold bg-violet-100 text-violet-700 rounded-full">
      {labels[minutes] ?? `${minutes} min`}
    </span>
  )
}

export function Analytics() {
  const [timeRange, setTimeRange] = useState<TimeRange>(30)
  const [topErrorService, setTopErrorService] = useState('')

  const selectedRange = TIME_RANGES.find((r) => r.value === timeRange)!

  const { data: errorRates, isLoading: loadingRates } = useQuery({
    queryKey: ['error-rates', timeRange, selectedRange.bucket],
    queryFn: () => fetchErrorRates(timeRange, selectedRange.bucket),
    refetchInterval: 30000,
  })

  const { data: topErrors, isLoading: loadingTopErrors } = useQuery({
    queryKey: ['top-errors', topErrorService, timeRange],
    queryFn: () => fetchTopErrors(topErrorService || undefined, timeRange),
    refetchInterval: 30000,
  })

  const { data: summaries, isLoading: loadingSummaries } = useQuery({
    queryKey: ['analysis-summaries'],
    queryFn: fetchAnalysisSummaries,
    refetchInterval: 60000,
  })

  const { data: heatmap, isLoading: loadingHeatmap } = useQuery({
    queryKey: ['heatmap'],
    queryFn: fetchHeatmap,
    refetchInterval: 60000,
  })

  const btnClass = (active: boolean) =>
    clsx(
      'px-3 py-1.5 text-sm rounded-lg font-medium transition-colors',
      active ? 'bg-blue-600 text-white shadow-sm' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
    )

  const selectClass =
    'px-3 py-1.5 text-sm border border-gray-200 rounded-lg bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500'

  return (
    <div className="p-6 max-w-screen-2xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Analytics</h1>
          <p className="text-sm text-gray-500 mt-1">Error trends, heatmaps, and AI summaries</p>
        </div>

        {/* Time range selector */}
        <div className="flex items-center gap-1 bg-gray-100 rounded-xl p-1">
          {TIME_RANGES.map((range) => (
            <button
              key={range.value}
              onClick={() => setTimeRange(range.value)}
              className={btnClass(timeRange === range.value)}
            >
              {range.label}
            </button>
          ))}
        </div>
      </div>

      {/* Error Rate Chart */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
          <TrendingUp className="h-4 w-4 text-gray-400" />
          <h2 className="text-sm font-semibold text-gray-900">
            Error Rate by Service ({selectedRange.label})
          </h2>
        </div>
        <div className="p-5">
          {loadingRates ? (
            <div className="h-56 animate-pulse bg-gray-100 rounded-lg" />
          ) : (errorRates ?? []).length === 0 ? (
            <EmptyState description="No error rate data for this time range" className="py-8" />
          ) : (
            <ErrorRateChart data={errorRates ?? []} timeRange={timeRange} />
          )}
        </div>
      </div>

      {/* Heatmap */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
          <BarChart3 className="h-4 w-4 text-gray-400" />
          <h2 className="text-sm font-semibold text-gray-900">Error Heatmap (by Hour)</h2>
        </div>
        <div className="p-5">
          {loadingHeatmap ? (
            <div className="h-40 animate-pulse bg-gray-100 rounded-lg" />
          ) : (heatmap ?? []).length === 0 ? (
            <EmptyState description="No heatmap data available" className="py-8" />
          ) : (
            <ErrorHeatmap data={heatmap ?? []} />
          )}
        </div>
      </div>

      {/* Top Errors + AI Summaries */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Top Errors */}
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-semibold text-gray-900">Top Errors</h2>
            <select
              value={topErrorService}
              onChange={(e) => setTopErrorService(e.target.value)}
              className={clsx(selectClass, 'ml-auto')}
            >
              <option value="">All Services</option>
              {SERVICES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="divide-y divide-gray-100">
            {loadingTopErrors ? (
              <div className="p-5 space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="animate-pulse flex gap-3">
                    <div className="h-3 bg-gray-200 rounded flex-1" />
                    <div className="h-3 bg-gray-200 rounded w-12" />
                  </div>
                ))}
              </div>
            ) : (topErrors ?? []).length === 0 ? (
              <EmptyState description="No errors in this time range" className="py-8" />
            ) : (
              (topErrors ?? []).slice(0, 10).map((err, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 px-5 py-3 hover:bg-gray-50 transition-colors"
                >
                  <span className="text-xs font-bold text-gray-300 w-5 flex-shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-800 font-medium line-clamp-2">
                      {err.message}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-gray-400">{err.service}</span>
                      <span className="text-gray-300">·</span>
                      <span className="text-xs text-gray-400 flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {err.last_occurrence
                          ? formatDistanceToNow(new Date(err.last_occurrence), { addSuffix: true })
                          : 'recently'}
                      </span>
                    </div>
                  </div>
                  <span className="flex-shrink-0 text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                    {err.count.toLocaleString()}x
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* AI Analysis Summaries */}
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
            <Bot className="h-4 w-4 text-violet-500" />
            <h2 className="text-sm font-semibold text-gray-900">AI Analysis Summaries</h2>
            <span className="ml-auto text-xs text-gray-400 flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-yellow-400 rounded-full" />
              GPT-4o
            </span>
          </div>

          <div className="divide-y divide-gray-100 overflow-y-auto max-h-[480px]">
            {loadingSummaries ? (
              <div className="p-5 space-y-4">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="animate-pulse space-y-2">
                    <div className="h-4 bg-gray-200 rounded w-1/3" />
                    <div className="h-3 bg-gray-200 rounded w-full" />
                    <div className="h-3 bg-gray-200 rounded w-5/6" />
                  </div>
                ))}
              </div>
            ) : (summaries ?? []).length === 0 ? (
              <EmptyState
                icon={Bot}
                description="No analysis summaries available yet"
                className="py-8"
              />
            ) : (
              (summaries ?? []).map((summary) => (
                <div key={summary.id} className="px-5 py-4 hover:bg-gray-50 transition-colors">
                  <div className="flex items-center gap-2 mb-2">
                    <WindowLabel minutes={summary.window_minutes} />
                    <span className="text-xs text-gray-400">
                      {formatDistanceToNow(new Date(summary.created_at), { addSuffix: true })}
                    </span>
                    <div className="ml-auto flex gap-1.5 text-xs">
                      {summary.critical_count > 0 && (
                        <span className="px-1.5 py-0.5 bg-red-100 text-red-700 rounded font-semibold">
                          {summary.critical_count}C
                        </span>
                      )}
                      {summary.high_count > 0 && (
                        <span className="px-1.5 py-0.5 bg-orange-100 text-orange-700 rounded font-semibold">
                          {summary.high_count}H
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-gray-700 leading-relaxed line-clamp-3">
                    {summary.summary_text}
                  </p>
                  {summary.key_findings.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {summary.key_findings.slice(0, 3).map((f, i) => (
                        <li key={i} className="flex items-start gap-1.5 text-xs text-gray-600">
                          <CheckCircle2 className="h-3.5 w-3.5 text-green-500 flex-shrink-0 mt-0.5" />
                          {f}
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-2 text-xs text-gray-400">
                    {summary.total_events_analyzed.toLocaleString()} events · {summary.services_analyzed.length} services
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
