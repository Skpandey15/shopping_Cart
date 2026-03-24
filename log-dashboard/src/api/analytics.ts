import apiClient from './axios'
import type { AnalysisSummary, ErrorRateDataPoint, HeatmapData, TopError } from '../types'

export async function fetchErrorRates(
  minutes = 30,
  bucketMinutes = 5
): Promise<ErrorRateDataPoint[]> {
  const { data } = await apiClient.get<ErrorRateDataPoint[]>(
    `/api/v1/analytics/error-rates?minutes=${minutes}&bucket_minutes=${bucketMinutes}`
  )
  return data
}

export async function fetchTopErrors(service?: string, minutes = 60): Promise<TopError[]> {
  const params = new URLSearchParams()
  if (service) params.set('service', service)
  params.set('minutes', String(minutes))

  const { data } = await apiClient.get<TopError[]>(
    `/api/v1/analytics/top-errors?${params.toString()}`
  )
  return data
}

export async function fetchAnalysisSummaries(): Promise<AnalysisSummary[]> {
  const { data } = await apiClient.get<AnalysisSummary[]>('/api/v1/analytics/summaries')
  return data
}

export async function fetchHeatmap(): Promise<HeatmapData[]> {
  const { data } = await apiClient.get<HeatmapData[]>('/api/v1/analytics/heatmap')
  return data
}
