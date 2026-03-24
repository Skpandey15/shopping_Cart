import { useState, useCallback } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Sidebar } from './Sidebar'
import { Navbar } from './Navbar'
import { AlertBar } from '../AlertBar'
import { useWebSocket } from '../../hooks/useWebSocket'

export function Layout() {
  const [lastRefresh, setLastRefresh] = useState<Date | null>(new Date())
  const [isRefreshing, setIsRefreshing] = useState(false)
  const queryClient = useQueryClient()

  // Initialize WebSocket connection at layout level
  useWebSocket()

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true)
    await queryClient.invalidateQueries()
    setLastRefresh(new Date())
    setTimeout(() => setIsRefreshing(false), 600)
  }, [queryClient])

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      <Sidebar />

      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <Navbar
          lastRefresh={lastRefresh}
          onRefresh={handleRefresh}
          isRefreshing={isRefreshing}
        />
        <AlertBar />

        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
