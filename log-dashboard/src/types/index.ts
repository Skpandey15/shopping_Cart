export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'
export type Category = 'SAGA_FAILURE' | 'ERROR_SPIKE' | 'ANOMALY' | 'PERFORMANCE' | 'SECURITY' | 'INFO'
export type ServiceStatus = 'HEALTHY' | 'DEGRADED' | 'CRITICAL'
export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL'

export interface Insight {
  id: string
  service: string | null
  severity: Severity
  category: Category
  title: string
  summary: string
  root_cause: string | null
  suggestion: string | null
  affected_trace_ids: string[]
  raw_event_count: number
  time_window_start: string
  time_window_end: string
  is_active: boolean
  resolved_at: string | null
  created_at: string
}

export interface ServiceHealthScore {
  service: string
  health_score: number
  error_rate: number
  warn_rate: number
  total_events: number
  error_count: number
  status: ServiceStatus
  last_analysis_at: string
}

export interface LogEvent {
  id: string
  service: string
  level: LogLevel
  message: string
  trace_id: string | null
  exception_class: string | null
  ai_label: string | null
  created_at: string
}

export interface AnalysisSummary {
  id: string
  window_minutes: number
  summary_text: string
  key_findings: string[]
  services_analyzed: string[]
  total_events_analyzed: number
  critical_count: number
  high_count: number
  created_at: string
}

export interface ErrorRateDataPoint {
  time: string
  service: string
  error_rate: number
  total: number
  errors: number
}

export interface HeatmapData {
  service: string
  hour: string
  error_count: number
}

export interface WebSocketMessage {
  type: 'insight' | 'health_update' | 'alert' | 'log_event'
  payload: Insight | ServiceHealthScore | LogEvent | { message: string; severity: Severity }
}

export interface PaginatedResponse<T> {
  items: T[]
  total: number
  limit: number
  offset: number
}

export interface TopError {
  message: string
  service: string
  count: number
  last_occurrence: string
}

export interface InsightFilters {
  service?: string
  severity?: Severity
  category?: Category
  is_active?: boolean
  limit?: number
  offset?: number
}

export interface LogEventFilters {
  service?: string
  level?: LogLevel
  trace_id?: string
  limit?: number
  offset?: number
}

export const SERVICES = [
  'auth-service',
  'api-gateway',
  'order-service',
  'inventory-service',
  'payment-service',
] as const

export type Service = (typeof SERVICES)[number]

export const SERVICE_COLORS: Record<string, string> = {
  'auth-service': '#7c3aed',
  'api-gateway': '#0891b2',
  'order-service': '#2563eb',
  'inventory-service': '#9333ea',
  'payment-service': '#059669',
}

export const SEVERITY_COLORS: Record<Severity, string> = {
  CRITICAL: '#dc2626',
  HIGH: '#ea580c',
  MEDIUM: '#ca8a04',
  LOW: '#2563eb',
}

export const LEVEL_COLORS: Record<LogLevel, string> = {
  CRITICAL: '#dc2626',
  ERROR: '#ef4444',
  WARN: '#f59e0b',
  INFO: '#3b82f6',
  DEBUG: '#6b7280',
}
