import { useState } from 'react'
import { formatDistanceToNow } from 'date-fns'
import {
  ChevronDown,
  ChevronUp,
  CheckCircle,
  Clock,
  AlertTriangle,
  Lightbulb,
  Activity,
} from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { resolveInsight } from '../api/insights'
import { useDashboardStore } from '../store/dashboardStore'
import type { Insight } from '../types'
import { SeverityBadge, CategoryBadge, ServiceBadge } from './ui/Badge'
import toast from 'react-hot-toast'
import clsx from 'clsx'

interface Props {
  insight: Insight
  onResolve?: (id: string) => void
}

const SEVERITY_BORDER: Record<Insight['severity'], string> = {
  CRITICAL: 'border-l-red-500',
  HIGH: 'border-l-orange-500',
  MEDIUM: 'border-l-yellow-500',
  LOW: 'border-l-blue-500',
}

export function InsightCard({ insight, onResolve }: Props) {
  const [expanded, setExpanded] = useState(false)
  const queryClient = useQueryClient()
  const { resolveInsightInStore } = useDashboardStore()

  const resolveMutation = useMutation({
    mutationFn: () => resolveInsight(insight.id),
    onSuccess: () => {
      toast.success('Incident resolved')
      resolveInsightInStore(insight.id)
      void queryClient.invalidateQueries({ queryKey: ['insights'] })
      void queryClient.invalidateQueries({ queryKey: ['active-insights'] })
      onResolve?.(insight.id)
    },
    onError: () => {
      toast.error('Failed to resolve incident')
    },
  })

  const createdAt = (() => {
    try {
      return formatDistanceToNow(new Date(insight.created_at), { addSuffix: true })
    } catch {
      return insight.created_at
    }
  })()

  const windowStart = (() => {
    try {
      return new Date(insight.time_window_start).toLocaleTimeString()
    } catch {
      return insight.time_window_start
    }
  })()

  const windowEnd = (() => {
    try {
      return new Date(insight.time_window_end).toLocaleTimeString()
    } catch {
      return insight.time_window_end
    }
  })()

  const hasDetails = insight.root_cause ?? insight.suggestion

  return (
    <div
      className={clsx(
        'bg-white border border-gray-200 border-l-4 rounded-xl overflow-hidden transition-shadow hover:shadow-md',
        SEVERITY_BORDER[insight.severity]
      )}
    >
      {/* Header */}
      <div className="px-5 pt-4 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              <SeverityBadge severity={insight.severity} />
              <CategoryBadge category={insight.category} />
              {insight.service && <ServiceBadge service={insight.service} />}
              {!insight.is_active && (
                <span className="inline-flex items-center px-2 py-0.5 text-xs bg-gray-100 text-gray-500 rounded">
                  Resolved
                </span>
              )}
            </div>
            <h3 className="text-sm font-semibold text-gray-900 leading-snug">{insight.title}</h3>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {insight.is_active && (
              <button
                onClick={() => resolveMutation.mutate()}
                disabled={resolveMutation.isPending}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-green-700 bg-green-50 hover:bg-green-100 border border-green-200 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <CheckCircle className="h-3.5 w-3.5" />
                {resolveMutation.isPending ? 'Resolving...' : 'Resolve'}
              </button>
            )}
          </div>
        </div>

        <p className="text-sm text-gray-600 leading-relaxed">{insight.summary}</p>
      </div>

      {/* Expandable section */}
      {hasDetails && (
        <>
          <div
            className="px-5 pb-1"
            style={{
              maxHeight: expanded ? '500px' : '0',
              overflow: 'hidden',
              transition: 'max-height 0.3s ease-out',
            }}
          >
            {insight.root_cause && (
              <div className="py-3 border-t border-gray-100">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-orange-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                      Root Cause
                    </p>
                    <p className="text-sm text-gray-700">{insight.root_cause}</p>
                  </div>
                </div>
              </div>
            )}
            {insight.suggestion && (
              <div className="py-3 border-t border-gray-100">
                <div className="flex items-start gap-2">
                  <Lightbulb className="h-4 w-4 text-yellow-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                      Suggestion
                    </p>
                    <p className="text-sm text-gray-700">{insight.suggestion}</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            onClick={() => setExpanded((e) => !e)}
            className="w-full px-5 py-2 flex items-center justify-center gap-1 text-xs text-gray-500 hover:text-gray-700 hover:bg-gray-50 transition-colors border-t border-gray-100"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                Hide details
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                Show root cause &amp; suggestion
              </>
            )}
          </button>
        </>
      )}

      {/* Footer */}
      <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 flex flex-wrap items-center gap-3 text-xs text-gray-400">
        <span className="flex items-center gap-1">
          <Activity className="h-3.5 w-3.5" />
          {insight.raw_event_count.toLocaleString()} events
        </span>
        <span className="flex items-center gap-1">
          <Clock className="h-3.5 w-3.5" />
          {windowStart} – {windowEnd}
        </span>
        <span className="ml-auto" title={insight.created_at}>
          {createdAt}
        </span>
      </div>
    </div>
  )
}
