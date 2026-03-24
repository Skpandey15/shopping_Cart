import apiClient from './axios'
import type { Insight, InsightFilters, PaginatedResponse } from '../types'

export async function fetchInsights(
  filters: InsightFilters = {}
): Promise<PaginatedResponse<Insight>> {
  const params = new URLSearchParams()
  if (filters.service) params.set('service', filters.service)
  if (filters.severity) params.set('severity', filters.severity)
  if (filters.category) params.set('category', filters.category)
  if (filters.is_active !== undefined) params.set('is_active', String(filters.is_active))
  if (filters.limit !== undefined) params.set('limit', String(filters.limit))
  if (filters.offset !== undefined) params.set('offset', String(filters.offset))

  const { data } = await apiClient.get<PaginatedResponse<Insight>>(
    `/api/v1/insights?${params.toString()}`
  )
  return data
}

export async function fetchInsightById(id: string): Promise<Insight> {
  const { data } = await apiClient.get<Insight>(`/api/v1/insights/${id}`)
  return data
}

export async function resolveInsight(id: string): Promise<Insight> {
  const { data } = await apiClient.post<Insight>(`/api/v1/insights/${id}/resolve`)
  return data
}

export async function fetchActiveInsights(): Promise<Insight[]> {
  const { data } = await apiClient.get<Insight[]>('/api/v1/insights/active')
  return data
}

export async function fetchInsightSummary(): Promise<{ summary: string; generated_at: string }> {
  const { data } = await apiClient.get<{ summary: string; generated_at: string }>(
    '/api/v1/insights/summary'
  )
  return data
}
