import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  AlertTriangle,
  Activity,
  GitBranch,
  BarChart3,
  ArrowLeft,
  Terminal,
} from 'lucide-react'
import { useDashboardStore } from '../../store/dashboardStore'
import clsx from 'clsx'

interface NavItem {
  to: string
  icon: React.ElementType
  label: string
  badge?: number
}

export function Sidebar() {
  const activeInsights = useDashboardStore((s) => s.activeInsights)
  const criticalCount = activeInsights.filter((i) => i.severity === 'CRITICAL' && i.is_active).length

  const navItems: NavItem[] = [
    {
      to: '/overview',
      icon: LayoutDashboard,
      label: 'Overview',
    },
    {
      to: '/incidents',
      icon: AlertTriangle,
      label: 'Incidents',
      badge: criticalCount > 0 ? criticalCount : undefined,
    },
    {
      to: '/live-feed',
      icon: Activity,
      label: 'Live Feed',
    },
    {
      to: '/saga',
      icon: GitBranch,
      label: 'Saga View',
    },
    {
      to: '/analytics',
      icon: BarChart3,
      label: 'Analytics',
    },
  ]

  return (
    <aside className="w-56 bg-sidebar text-white flex flex-col flex-shrink-0 h-screen">
      {/* Logo area */}
      <div className="h-14 flex items-center gap-2.5 px-4 border-b border-white/10 flex-shrink-0">
        <div className="p-1.5 bg-blue-500/20 rounded-lg">
          <Terminal className="h-4 w-4 text-blue-400" />
        </div>
        <div>
          <p className="text-sm font-bold text-white leading-tight">Log Intel</p>
          <p className="text-xs text-white/40">AI-Powered</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-4 px-2 space-y-0.5 overflow-y-auto">
        <p className="text-xs font-semibold text-white/30 uppercase tracking-wider px-3 pb-2">
          Monitoring
        </p>
        {navItems.map(({ to, icon: Icon, label, badge }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                isActive
                  ? 'bg-white/10 text-white'
                  : 'text-white/60 hover:bg-white/5 hover:text-white/90'
              )
            }
          >
            <Icon className="h-4 w-4 flex-shrink-0" />
            <span className="flex-1 truncate">{label}</span>
            {badge !== undefined && badge > 0 && (
              <span className="flex-shrink-0 min-w-[18px] h-4.5 px-1 bg-red-500 text-white text-xs font-bold rounded-full flex items-center justify-center">
                {badge > 99 ? '99+' : badge}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Bottom section */}
      <div className="p-2 border-t border-white/10">
        <a
          href="/"
          className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-white/40 hover:text-white/70 hover:bg-white/5 transition-colors"
        >
          <ArrowLeft className="h-4 w-4 flex-shrink-0" />
          <span>Main App</span>
        </a>
      </div>
    </aside>
  )
}
