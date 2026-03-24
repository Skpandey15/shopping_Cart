import apiClient from './axios'
import type { LogEvent, LogEventFilters, PaginatedResponse } from '../types'

export async function fetchLogEvents(
  filters: LogEventFilters = {}
): Promise<PaginatedResponse<LogEvent>> {
  const params = new URLSearchParams()
  if (filters.service) params.set('service', filters.service)
  if (filters.level) params.set('level', filters.level)
  if (filters.trace_id) params.set('trace_id', filters.trace_id)
  if (filters.limit !== undefined) params.set('limit', String(filters.limit))
  if (filters.offset !== undefined) params.set('offset', String(filters.offset))

  const { data } = await apiClient.get<PaginatedResponse<LogEvent>>(
    `/api/v1/log-events?${params.toString()}`
  )
  return data
}

export async function fetchTraceEvents(traceId: string): Promise<LogEvent[]> {
  const { data } = await apiClient.get<LogEvent[]>(`/api/v1/log-events/trace/${traceId}`)
  return data
}

export async function fetchLogEventStats(): Promise<{
  total: number
  by_level: Record<string, number>
  by_service: Record<string, number>
}> {
  const { data } = await apiClient.get<{
    total: number
    by_level: Record<string, number>
    by_service: Record<string, number>
  }>('/api/v1/log-events/stats')
  return data
}
