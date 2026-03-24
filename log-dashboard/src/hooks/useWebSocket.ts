import { useEffect, useRef, useCallback, useState } from 'react'
import { useDashboardStore } from '../store/dashboardStore'
import type { WebSocketMessage, Insight, ServiceHealthScore, LogEvent } from '../types'

// Derive WebSocket URL dynamically: wss://host/log-api or ws://host/log-api
// This works on any host/port without hardcoding, routing through Traefik
const WS_URL =
  import.meta.env.VITE_WS_URL ??
  `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/log-api`
const MAX_BACKOFF = 30000

export function useWebSocket() {
  const wsRef = useRef<WebSocket | null>(null)
  const backoffRef = useRef(1000)
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mountedRef = useRef(true)
  const [lastMessage, setLastMessage] = useState<WebSocketMessage | null>(null)

  const { addInsight, updateHealthScore, addAlert, addLogEvent, setConnected } = useDashboardStore()

  const handleMessage = useCallback(
    (event: MessageEvent<string>) => {
      try {
        const msg = JSON.parse(event.data) as WebSocketMessage
        setLastMessage(msg)

        switch (msg.type) {
          case 'insight': {
            const insight = msg.payload as Insight
            addInsight(insight)
            if (insight.severity === 'CRITICAL' || insight.severity === 'HIGH') {
              addAlert({ message: insight.title, severity: insight.severity })
            }
            break
          }
          case 'health_update': {
            updateHealthScore(msg.payload as ServiceHealthScore)
            break
          }
          case 'alert': {
            const alert = msg.payload as { message: string; severity: import('../types').Severity }
            addAlert({ message: alert.message, severity: alert.severity })
            break
          }
          case 'log_event': {
            addLogEvent(msg.payload as LogEvent)
            break
          }
        }
      } catch {
        // Ignore parse errors from non-JSON messages
      }
    },
    [addInsight, updateHealthScore, addAlert, addLogEvent]
  )

  const connect = useCallback(() => {
    if (!mountedRef.current) return
    if (wsRef.current?.readyState === WebSocket.OPEN) return

    try {
      const ws = new WebSocket(`${WS_URL}/ws/live`)
      wsRef.current = ws

      ws.onopen = () => {
        if (!mountedRef.current) return
        backoffRef.current = 1000
        setConnected(true)
      }

      ws.onmessage = handleMessage

      ws.onerror = () => {
        // onclose will handle reconnect
      }

      ws.onclose = () => {
        if (!mountedRef.current) return
        setConnected(false)
        wsRef.current = null

        const delay = backoffRef.current
        backoffRef.current = Math.min(backoffRef.current * 2, MAX_BACKOFF)

        reconnectTimerRef.current = setTimeout(() => {
          if (mountedRef.current) connect()
        }, delay)
      }
    } catch {
      setConnected(false)
      const delay = backoffRef.current
      backoffRef.current = Math.min(backoffRef.current * 2, MAX_BACKOFF)
      reconnectTimerRef.current = setTimeout(() => {
        if (mountedRef.current) connect()
      }, delay)
    }
  }, [handleMessage, setConnected])

  useEffect(() => {
    mountedRef.current = true
    connect()

    return () => {
      mountedRef.current = false
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current)
      if (wsRef.current) {
        wsRef.current.onclose = null
        wsRef.current.close()
        wsRef.current = null
      }
      setConnected(false)
    }
  }, [connect, setConnected])

  const isConnected = useDashboardStore((s) => s.isConnected)

  return { isConnected, lastMessage }
}
