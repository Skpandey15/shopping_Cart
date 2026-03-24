import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { format } from 'date-fns'
import type { ErrorRateDataPoint } from '../types'
import { SERVICE_COLORS, SERVICES } from '../types'

interface Props {
  data: ErrorRateDataPoint[]
  timeRange?: number
}

interface ChartPoint {
  time: string
  displayTime: string
  [service: string]: string | number
}

function transformData(data: ErrorRateDataPoint[]): ChartPoint[] {
  const byTime = new Map<string, ChartPoint>()

  for (const point of data) {
    if (!byTime.has(point.time)) {
      const displayTime = (() => {
        try {
          return format(new Date(point.time), 'HH:mm')
        } catch {
          return point.time
        }
      })()
      byTime.set(point.time, { time: point.time, displayTime })
    }
    const existing = byTime.get(point.time)!
    existing[point.service] = Number((point.error_rate * 100).toFixed(2))
  }

  return Array.from(byTime.values()).sort(
    (a, b) => new Date(a.time).getTime() - new Date(b.time).getTime()
  )
}

const CUSTOM_COLORS: Record<string, string> = {
  'auth-service': '#7c3aed',
  'api-gateway': '#0891b2',
  'order-service': '#2563eb',
  'inventory-service': '#9333ea',
  'payment-service': '#059669',
}

interface CustomTooltipProps {
  active?: boolean
  payload?: Array<{ name: string; value: number; color: string }>
  label?: string
}

function CustomTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload?.length) return null

  return (
    <div className="bg-white border border-gray-200 shadow-lg rounded-lg p-3 text-xs min-w-[160px]">
      <p className="font-semibold text-gray-700 mb-2">{label}</p>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5">
            <span
              className="inline-block w-2.5 h-2.5 rounded-full flex-shrink-0"
              style={{ backgroundColor: entry.color }}
            />
            <span className="text-gray-600 truncate">{entry.name}</span>
          </span>
          <span className="font-mono font-semibold text-gray-800">{entry.value}%</span>
        </div>
      ))}
    </div>
  )
}

export function ErrorRateChart({ data }: Props) {
  const chartData = transformData(data)

  const servicesInData = [
    ...new Set(data.map((d) => d.service)),
  ]

  if (chartData.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 text-sm text-gray-400">
        No error rate data available
      </div>
    )
  }

  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={chartData} margin={{ top: 5, right: 10, left: -10, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
        <XAxis
          dataKey="displayTime"
          tick={{ fontSize: 11, fill: '#9ca3af' }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: '#9ca3af' }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v: number) => `${v}%`}
          domain={[0, 'auto']}
        />
        <Tooltip content={<CustomTooltip />} />
        <Legend
          wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
          formatter={(value) => <span style={{ color: '#6b7280' }}>{value}</span>}
        />
        {servicesInData.map((service) => (
          <Line
            key={service}
            type="monotone"
            dataKey={service}
            stroke={CUSTOM_COLORS[service] ?? SERVICE_COLORS[service] ?? '#6b7280'}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4 }}
            connectNulls
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  )
}

export { SERVICES }
