import { create } from 'zustand'
import type { Insight, ServiceHealthScore, LogEvent, Severity } from '../types'

interface AlertItem {
  message: string
  severity: Severity
  timestamp: string
}

interface DashboardState {
  activeInsights: Insight[]
  healthScores: ServiceHealthScore[]
  recentAlerts: AlertItem[]
  liveLogEvents: LogEvent[]
  isConnected: boolean

  // Actions
  addInsight: (insight: Insight) => void
  updateHealthScore: (score: ServiceHealthScore) => void
  addAlert: (alert: Omit<AlertItem, 'timestamp'>) => void
  addLogEvent: (event: LogEvent) => void
  setConnected: (connected: boolean) => void
  clearAlerts: () => void
  setActiveInsights: (insights: Insight[]) => void
  setHealthScores: (scores: ServiceHealthScore[]) => void
  resolveInsightInStore: (id: string) => void
}

export const useDashboardStore = create<DashboardState>((set) => ({
  activeInsights: [],
  healthScores: [],
  recentAlerts: [],
  liveLogEvents: [],
  isConnected: false,

  addInsight: (insight) =>
    set((state) => {
      const exists = state.activeInsights.some((i) => i.id === insight.id)
      if (exists) {
        return {
          activeInsights: state.activeInsights.map((i) =>
            i.id === insight.id ? insight : i
          ),
        }
      }
      return {
        activeInsights: [insight, ...state.activeInsights].slice(0, 50),
      }
    }),

  updateHealthScore: (score) =>
    set((state) => {
      const exists = state.healthScores.some((s) => s.service === score.service)
      if (exists) {
        return {
          healthScores: state.healthScores.map((s) =>
            s.service === score.service ? score : s
          ),
        }
      }
      return {
        healthScores: [...state.healthScores, score],
      }
    }),

  addAlert: (alert) =>
    set((state) => ({
      recentAlerts: [
        { ...alert, timestamp: new Date().toISOString() },
        ...state.recentAlerts,
      ].slice(0, 20),
    })),

  addLogEvent: (event) =>
    set((state) => ({
      liveLogEvents: [event, ...state.liveLogEvents].slice(0, 200),
    })),

  setConnected: (connected) => set({ isConnected: connected }),

  clearAlerts: () => set({ recentAlerts: [] }),

  setActiveInsights: (insights) => set({ activeInsights: insights }),

  setHealthScores: (scores) => set({ healthScores: scores }),

  resolveInsightInStore: (id) =>
    set((state) => ({
      activeInsights: state.activeInsights.map((i) =>
        i.id === id
          ? { ...i, is_active: false, resolved_at: new Date().toISOString() }
          : i
      ),
    })),
}))
