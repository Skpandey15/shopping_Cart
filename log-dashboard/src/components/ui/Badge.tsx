import clsx from 'clsx'
import type { Severity, Category, LogLevel, ServiceStatus } from '../../types'

interface SeverityBadgeProps {
  severity: Severity
  size?: 'sm' | 'md'
}

export function SeverityBadge({ severity, size = 'md' }: SeverityBadgeProps) {
  const classes: Record<Severity, string> = {
    CRITICAL: 'bg-red-100 text-red-700 border border-red-300',
    HIGH: 'bg-orange-100 text-orange-700 border border-orange-300',
    MEDIUM: 'bg-yellow-100 text-yellow-700 border border-yellow-300',
    LOW: 'bg-blue-100 text-blue-700 border border-blue-300',
  }

  return (
    <span
      className={clsx(
        'inline-flex items-center font-semibold rounded-full',
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-0.5 text-xs',
        classes[severity]
      )}
    >
      {severity}
    </span>
  )
}

interface CategoryBadgeProps {
  category: Category
}

export function CategoryBadge({ category }: CategoryBadgeProps) {
  const classes: Record<Category, string> = {
    SAGA_FAILURE: 'bg-purple-100 text-purple-700',
    ERROR_SPIKE: 'bg-red-100 text-red-600',
    ANOMALY: 'bg-orange-100 text-orange-600',
    PERFORMANCE: 'bg-blue-100 text-blue-600',
    SECURITY: 'bg-pink-100 text-pink-700',
    INFO: 'bg-gray-100 text-gray-600',
  }

  const labels: Record<Category, string> = {
    SAGA_FAILURE: 'Saga Failure',
    ERROR_SPIKE: 'Error Spike',
    ANOMALY: 'Anomaly',
    PERFORMANCE: 'Performance',
    SECURITY: 'Security',
    INFO: 'Info',
  }

  return (
    <span
      className={clsx(
        'inline-flex items-center px-2 py-0.5 text-xs font-medium rounded',
        classes[category]
      )}
    >
      {labels[category]}
    </span>
  )
}

interface LevelBadgeProps {
  level: LogLevel
}

export function LevelBadge({ level }: LevelBadgeProps) {
  const classes: Record<LogLevel, string> = {
    CRITICAL: 'bg-red-600 text-white',
    ERROR: 'bg-red-100 text-red-700 border border-red-300',
    WARN: 'bg-amber-100 text-amber-700 border border-amber-300',
    INFO: 'bg-blue-100 text-blue-700 border border-blue-300',
    DEBUG: 'bg-gray-100 text-gray-600 border border-gray-200',
  }

  return (
    <span
      className={clsx(
        'inline-flex items-center px-1.5 py-0.5 text-xs font-mono font-semibold rounded',
        classes[level]
      )}
    >
      {level}
    </span>
  )
}

interface ServiceBadgeProps {
  service: string
}

const SERVICE_BADGE_COLORS: Record<string, string> = {
  'auth-service': 'bg-violet-100 text-violet-700',
  'api-gateway': 'bg-cyan-100 text-cyan-700',
  'order-service': 'bg-blue-100 text-blue-700',
  'inventory-service': 'bg-purple-100 text-purple-700',
  'payment-service': 'bg-emerald-100 text-emerald-700',
}

export function ServiceBadge({ service }: ServiceBadgeProps) {
  const colorClass = SERVICE_BADGE_COLORS[service] ?? 'bg-gray-100 text-gray-700'
  return (
    <span
      className={clsx(
        'inline-flex items-center px-2 py-0.5 text-xs font-medium rounded',
        colorClass
      )}
    >
      {service}
    </span>
  )
}

interface StatusBadgeProps {
  status: ServiceStatus
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const classes: Record<ServiceStatus, string> = {
    HEALTHY: 'bg-green-100 text-green-700',
    DEGRADED: 'bg-yellow-100 text-yellow-700',
    CRITICAL: 'bg-red-100 text-red-700',
  }

  return (
    <span
      className={clsx(
        'inline-flex items-center px-2 py-0.5 text-xs font-semibold rounded-full',
        classes[status]
      )}
    >
      {status}
    </span>
  )
}
