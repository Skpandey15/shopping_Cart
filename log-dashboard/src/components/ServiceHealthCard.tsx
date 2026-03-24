import { useNavigate } from 'react-router-dom'
import { formatDistanceToNow } from 'date-fns'
import type { ServiceHealthScore } from '../types'
import { StatusBadge } from './ui/Badge'
import clsx from 'clsx'

interface Props {
  score: ServiceHealthScore
}

function HealthCircle({ value, status }: { value: number; status: ServiceHealthScore['status'] }) {
  const radius = 34
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (value / 100) * circumference

  const colorMap = {
    HEALTHY: { stroke: '#22c55e', text: 'text-green-600' },
    DEGRADED: { stroke: '#f59e0b', text: 'text-yellow-600' },
    CRITICAL: { stroke: '#ef4444', text: 'text-red-600' },
  }

  const { stroke, text } = colorMap[status]

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width="80" height="80" className="-rotate-90">
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke="#e5e7eb"
          strokeWidth="6"
        />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke={stroke}
          strokeWidth="6"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-700"
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className={clsx('text-lg font-bold', text)}>{Math.round(value)}</span>
      </div>
    </div>
  )
}

function getServiceShortName(service: string): string {
  const map: Record<string, string> = {
    'auth-service': 'Auth',
    'api-gateway': 'Gateway',
    'order-service': 'Orders',
    'inventory-service': 'Inventory',
    'payment-service': 'Payment',
  }
  return map[service] ?? service
}

export function ServiceHealthCard({ score }: Props) {
  const navigate = useNavigate()

  const handleClick = () => {
    navigate(`/incidents?service=${encodeURIComponent(score.service)}`)
  }

  const lastAnalyzed = (() => {
    try {
      return formatDistanceToNow(new Date(score.last_analysis_at), { addSuffix: true })
    } catch {
      return 'recently'
    }
  })()

  const errorRatePct = (score.error_rate * 100).toFixed(1)

  return (
    <div
      className="bg-white border border-gray-200 rounded-xl p-5 cursor-pointer hover:shadow-md hover:border-gray-300 transition-all duration-200"
      onClick={handleClick}
      title={`Click to view incidents for ${score.service}`}
    >
      <div className="flex flex-col items-center text-center">
        <HealthCircle value={score.health_score} status={score.status} />

        <h3 className="mt-2 text-sm font-semibold text-gray-900">
          {getServiceShortName(score.service)}
        </h3>
        <p className="text-xs text-gray-400 mb-2 truncate max-w-full">{score.service}</p>

        <StatusBadge status={score.status} />

        <div className="mt-3 w-full grid grid-cols-2 gap-2 text-xs">
          <div className="bg-gray-50 rounded-lg p-2">
            <p className="text-gray-400">Error Rate</p>
            <p className="font-semibold text-gray-700">{errorRatePct}%</p>
          </div>
          <div className="bg-gray-50 rounded-lg p-2">
            <p className="text-gray-400">Events</p>
            <p className="font-semibold text-gray-700">
              {score.total_events.toLocaleString()}
            </p>
          </div>
        </div>

        <p className="mt-2 text-xs text-gray-400" title={score.last_analysis_at}>
          {lastAnalyzed}
        </p>
      </div>
    </div>
  )
}
