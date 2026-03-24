import apiClient from './axios'
import type { ServiceHealthScore } from '../types'

export async function fetchAllHealthScores(): Promise<ServiceHealthScore[]> {
  const { data } = await apiClient.get<ServiceHealthScore[]>('/api/v1/health-scores')
  return data
}

export async function fetchServiceHealthScore(service: string): Promise<ServiceHealthScore> {
  const { data } = await apiClient.get<ServiceHealthScore>(`/api/v1/health-scores/${service}`)
  return data
}
