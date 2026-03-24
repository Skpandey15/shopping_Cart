import { formatDistanceToNow } from 'date-fns'
import { Bot, CheckCircle2, Clock, Zap } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { fetchAnalysisSummaries } from '../api/analytics'
import { LoadingSkeleton } from './ui/Spinner'
import clsx from 'clsx'

function WindowBadge({ minutes }: { minutes: number }) {
  const labels: Record<number, string> = {
    5: '5 min',
    15: '15 min',
    60: '1 hour',
    360: '6 hours',
    1440: '24 hours',
  }
  const label = labels[minutes] ?? `${minutes} min`
  return (
    <span className="px-2 py-0.5 text-xs font-semibold bg-violet-100 text-violet-700 rounded-full">
      {label} window
    </span>
  )
}

export function AISummaryPanel() {
  const { data: summaries, isLoading, error } = useQuery({
    queryKey: ['analysis-summaries'],
    queryFn: fetchAnalysisSummaries,
    refetchInterval: 60000,
  })

  const latest = summaries?.[0]

  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden h-full">
      {/* Header */}
      <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
        <div className="p-2 bg-violet-50 rounded-lg">
          <Bot className="h-5 w-5 text-violet-600" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-gray-900">AI Analysis</h2>
          <p className="text-xs text-gray-400">Powered by GPT-4o</p>
        </div>
        <div className="ml-auto flex items-center gap-1.5 px-2 py-1 bg-gray-50 border border-gray-200 rounded-full text-xs text-gray-500">
          <Zap className="h-3 w-3 text-yellow-500" />
          GPT-4o
        </div>
      </div>

      {/* Body */}
      <div className="px-5 py-4">
        {isLoading && (
          <div className="space-y-3">
            <LoadingSkeleton lines={3} />
            <LoadingSkeleton lines={2} />
          </div>
        )}

        {error && (
          <div className="text-sm text-red-500 bg-red-50 rounded-lg p-3">
            Failed to load AI summary
          </div>
        )}

        {!isLoading && !error && !latest && (
          <div className="text-sm text-gray-400 text-center py-6">
            No analysis summaries available yet
          </div>
        )}

        {latest && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 flex-wrap">
              <WindowBadge minutes={latest.window_minutes} />
              <span className="text-xs text-gray-400 flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {(() => {
                  try {
                    return formatDistanceToNow(new Date(latest.created_at), { addSuffix: true })
                  } catch {
                    return latest.created_at
                  }
                })()}
              </span>

              <div className="ml-auto flex items-center gap-2 text-xs">
                {latest.critical_count > 0 && (
                  <span className="px-1.5 py-0.5 bg-red-100 text-red-700 rounded font-semibold">
                    {latest.critical_count} critical
                  </span>
                )}
                {latest.high_count > 0 && (
                  <span className="px-1.5 py-0.5 bg-orange-100 text-orange-700 rounded font-semibold">
                    {latest.high_count} high
                  </span>
                )}
              </div>
            </div>

            <p className="text-sm text-gray-700 leading-relaxed">{latest.summary_text}</p>

            {latest.key_findings.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                  Key Findings
                </p>
                <ul className="space-y-1.5">
                  {latest.key_findings.map((finding, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                      <CheckCircle2 className="h-4 w-4 text-green-500 flex-shrink-0 mt-0.5" />
                      <span>{finding}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="pt-2 border-t border-gray-100 text-xs text-gray-400">
              Analyzed {latest.total_events_analyzed.toLocaleString()} events across{' '}
              {latest.services_analyzed.length} services
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
