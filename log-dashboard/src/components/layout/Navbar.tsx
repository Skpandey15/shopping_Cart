import { RefreshCw, Wifi, WifiOff } from 'lucide-react'
import { format } from 'date-fns'
import { useDashboardStore } from '../../store/dashboardStore'
import clsx from 'clsx'

interface Props {
  lastRefresh: Date | null
  onRefresh: () => void
  isRefreshing?: boolean
}

export function Navbar({ lastRefresh, onRefresh, isRefreshing }: Props) {
  const isConnected = useDashboardStore((s) => s.isConnected)

  return (
    <header className="h-14 bg-white border-b border-gray-200 flex items-center justify-between px-6 flex-shrink-0">
      <div className="flex items-center gap-3">
        <h1 className="text-base font-bold text-gray-900 tracking-tight">
          Log Intelligence
        </h1>
        <span className="hidden sm:inline-block px-2 py-0.5 text-xs bg-blue-50 text-blue-600 border border-blue-100 rounded-full font-medium">
          Dashboard
        </span>
      </div>

      <div className="flex items-center gap-4">
        {/* WebSocket status */}
        <div className="flex items-center gap-1.5 text-xs">
          <div
            className={clsx(
              'w-2 h-2 rounded-full flex-shrink-0',
              isConnected ? 'bg-green-500 animate-pulse' : 'bg-red-400'
            )}
          />
          <span className={clsx('font-medium hidden sm:block', isConnected ? 'text-green-600' : 'text-red-500')}>
            {isConnected ? 'Live' : 'Disconnected'}
          </span>
          {isConnected ? (
            <Wifi className="h-3.5 w-3.5 text-green-500" />
          ) : (
            <WifiOff className="h-3.5 w-3.5 text-red-400" />
          )}
        </div>

        {/* Last refresh */}
        {lastRefresh && (
          <span className="hidden md:block text-xs text-gray-400">
            Updated {format(lastRefresh, 'HH:mm:ss')}
          </span>
        )}

        {/* Refresh button */}
        <button
          onClick={onRefresh}
          disabled={isRefreshing}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
        >
          <RefreshCw className={clsx('h-3.5 w-3.5', isRefreshing && 'animate-spin')} />
          <span className="hidden sm:block">Refresh</span>
        </button>
      </div>
    </header>
  )
}
