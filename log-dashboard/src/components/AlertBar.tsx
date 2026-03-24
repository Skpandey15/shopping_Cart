import { X, AlertTriangle, AlertOctagon } from 'lucide-react'
import { useDashboardStore } from '../store/dashboardStore'
import clsx from 'clsx'

export function AlertBar() {
  const { recentAlerts, clearAlerts } = useDashboardStore()

  const criticalAlerts = recentAlerts.filter((a) => a.severity === 'CRITICAL')
  const highAlerts = recentAlerts.filter((a) => a.severity === 'HIGH')

  if (recentAlerts.length === 0) return null

  const topSeverity = criticalAlerts.length > 0 ? 'CRITICAL' : 'HIGH'
  const topAlert = criticalAlerts[0] ?? highAlerts[0]
  const totalCount = recentAlerts.length

  const isCritical = topSeverity === 'CRITICAL'

  return (
    <div
      className={clsx(
        'sticky top-0 z-50 flex items-center gap-3 px-4 py-2.5 text-white text-sm font-medium shadow-sm',
        isCritical ? 'bg-red-600' : 'bg-orange-500'
      )}
    >
      <div className={clsx('flex-shrink-0', isCritical && 'animate-pulse-fast')}>
        {isCritical ? (
          <AlertOctagon className="h-4 w-4" />
        ) : (
          <AlertTriangle className="h-4 w-4" />
        )}
      </div>

      <div className="flex items-center gap-2 flex-1 min-w-0">
        <span
          className={clsx(
            'px-1.5 py-0.5 text-xs font-bold rounded',
            isCritical ? 'bg-red-800' : 'bg-orange-700'
          )}
        >
          {totalCount} ALERT{totalCount > 1 ? 'S' : ''}
        </span>
        <span className="truncate">{topAlert.message}</span>
        {totalCount > 1 && (
          <span className="flex-shrink-0 text-white/70 text-xs">
            +{totalCount - 1} more
          </span>
        )}
      </div>

      <button
        onClick={clearAlerts}
        className={clsx(
          'flex-shrink-0 p-1 rounded transition-colors',
          isCritical ? 'hover:bg-red-700' : 'hover:bg-orange-600'
        )}
        aria-label="Dismiss alerts"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
