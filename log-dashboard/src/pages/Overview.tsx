import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { AlertTriangle, Activity, Server, ShieldAlert } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { fetchActiveInsights } from '../api/insights'
import { fetchAllHealthScores } from '../api/health'
import { fetchErrorRates, fetchTopErrors } from '../api/analytics'
import { useDashboardStore } from '../store/dashboardStore'
import { ServiceHealthCard } from '../components/ServiceHealthCard'
import { InsightCard } from '../components/InsightCard'
import { AISummaryPanel } from '../components/AISummaryPanel'
import { ErrorRateChart } from '../components/ErrorRateChart'
import { StatCard, StatCardSkeleton } from '../components/ui/StatCard'
import { HealthCardSkeleton, CardSkeleton } from '../components/ui/Spinner'
import { EmptyState } from '../components/ui/EmptyState'
import { SERVICES } from '../types'

const REFRESH_INTERVAL = 30000

export function Overview() {
  const queryClient = useQueryClient()
  const { setActiveInsights, setHealthScores } = useDashboardStore()

  const { data: activeInsights, isLoading: loadingInsights } = useQuery({
    queryKey: ['active-insights'],
    queryFn: fetchActiveInsights,
    refetchInterval: REFRESH_INTERVAL,
  })

  const { data: healthScores, isLoading: loadingHealth } = useQuery({
    queryKey: ['health-scores'],
    queryFn: fetchAllHealthScores,
    refetchInterval: REFRESH_INTERVAL,
  })

  const { data: errorRates, isLoading: loadingRates } = useQuery({
    queryKey: ['error-rates', 30],
    queryFn: () => fetchErrorRates(30, 5),
    refetchInterval: REFRESH_INTERVAL,
  })

  const { data: topErrors, isLoading: loadingTopErrors } = useQuery({
    queryKey: ['top-errors'],
    queryFn: () => fetchTopErrors(undefined, 60),
    refetchInterval: REFRESH_INTERVAL,
  })

  // Sync to store
  useEffect(() => {
    if (activeInsights) setActiveInsights(activeInsights)
  }, [activeInsights, setActiveInsights])

  useEffect(() => {
    if (healthScores) setHealthScores(healthScores)
  }, [healthScores, setHealthScores])

  const criticalCount = activeInsights?.filter((i) => i.severity === 'CRITICAL').length ?? 0
  const highCount = activeInsights?.filter((i) => i.severity === 'HIGH').length ?? 0
  const totalActive = activeInsights?.length ?? 0
  const recentInsights = activeInsights?.slice(0, 5) ?? []

  return (
    <div className="p-6 space-y-6 max-w-screen-2xl mx-auto">
      {/* Stats Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {loadingInsights ? (
          Array.from({ length: 4 }).map((_, i) => <StatCardSkeleton key={i} />)
        ) : (
          <>
            <StatCard
              title="Active Incidents"
              value={totalActive}
              icon={AlertTriangle}
              iconBg="bg-orange-50"
              iconColor="text-orange-500"
            />
            <StatCard
              title="Critical"
              value={criticalCount}
              icon={ShieldAlert}
              iconBg="bg-red-50"
              iconColor="text-red-500"
            />
            <StatCard
              title="High Severity"
              value={highCount}
              icon={Activity}
              iconBg="bg-yellow-50"
              iconColor="text-yellow-600"
            />
            <StatCard
              title="Services Monitored"
              value={SERVICES.length}
              icon={Server}
              iconBg="bg-blue-50"
              iconColor="text-blue-600"
            />
          </>
        )}
      </div>

      {/* Service Health Grid */}
      <section>
        <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-3">
          Service Health
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {loadingHealth
            ? Array.from({ length: 5 }).map((_, i) => <HealthCardSkeleton key={i} />)
            : (healthScores ?? []).map((score) => (
                <ServiceHealthCard key={score.service} score={score} />
              ))}
          {!loadingHealth && (healthScores ?? []).length === 0 && (
            <div className="col-span-5 text-center py-8 text-sm text-gray-400">
              No health data available
            </div>
          )}
        </div>
      </section>

      {/* AI Summary + Top Errors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <AISummaryPanel />

        {/* Top Errors */}
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100">
            <h2 className="text-sm font-semibold text-gray-900">Top Errors (1h)</h2>
          </div>
          <div className="divide-y divide-gray-100">
            {loadingTopErrors ? (
              <div className="p-5 space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="animate-pulse flex gap-3">
                    <div className="h-3 bg-gray-200 rounded flex-1" />
                    <div className="h-3 bg-gray-200 rounded w-10" />
                  </div>
                ))}
              </div>
            ) : (topErrors ?? []).length === 0 ? (
              <EmptyState
                description="No errors in the last hour"
                className="py-8"
              />
            ) : (
              (topErrors ?? []).slice(0, 6).map((err, idx) => (
                <div key={idx} className="flex items-start gap-3 px-5 py-3 hover:bg-gray-50 transition-colors">
                  <span className="text-xs font-bold text-gray-400 w-4 flex-shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-700 truncate font-medium">{err.message}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-gray-400">{err.service}</span>
                      <span className="text-xs text-gray-300">·</span>
                      <span className="text-xs text-gray-400">
                        {err.last_occurrence
                          ? formatDistanceToNow(new Date(err.last_occurrence), { addSuffix: true })
                          : 'recently'}
                      </span>
                    </div>
                  </div>
                  <span className="flex-shrink-0 text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                    {err.count}x
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Error Rate Chart + Recent Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Error Rate Chart */}
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100">
            <h2 className="text-sm font-semibold text-gray-900">Error Rate (30 min)</h2>
          </div>
          <div className="p-4">
            {loadingRates ? (
              <div className="h-52 animate-pulse bg-gray-100 rounded-lg" />
            ) : (
              <ErrorRateChart data={errorRates ?? []} timeRange={30} />
            )}
          </div>
        </div>

        {/* Recent Insights */}
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100">
            <h2 className="text-sm font-semibold text-gray-900">Recent Incidents</h2>
          </div>
          <div className="p-4 space-y-3 overflow-y-auto max-h-80">
            {loadingInsights ? (
              Array.from({ length: 3 }).map((_, i) => <CardSkeleton key={i} />)
            ) : recentInsights.length === 0 ? (
              <EmptyState
                icon={AlertTriangle}
                title="No active incidents"
                description="All systems are operating normally."
                className="py-6"
              />
            ) : (
              recentInsights.map((insight) => (
                <InsightCard key={insight.id} insight={insight} />
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
