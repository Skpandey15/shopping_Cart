import { useState } from 'react'
import type { HeatmapData } from '../types'
import clsx from 'clsx'

interface Props {
  data: HeatmapData[]
}

function getHeatColor(count: number, max: number): string {
  if (count === 0 || max === 0) return 'bg-gray-100'
  const ratio = count / max
  if (ratio < 0.2) return 'bg-yellow-100'
  if (ratio < 0.4) return 'bg-yellow-300'
  if (ratio < 0.6) return 'bg-orange-300'
  if (ratio < 0.8) return 'bg-orange-500'
  return 'bg-red-500'
}

function getTextColor(count: number, max: number): string {
  if (count === 0 || max === 0) return 'text-gray-400'
  const ratio = count / max
  if (ratio < 0.6) return 'text-gray-700'
  return 'text-white'
}

export function ErrorHeatmap({ data }: Props) {
  const [tooltip, setTooltip] = useState<{
    visible: boolean
    x: number
    y: number
    service: string
    hour: string
    count: number
  } | null>(null)

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 text-sm text-gray-400">
        No heatmap data available
      </div>
    )
  }

  const services = [...new Set(data.map((d) => d.service))].sort()
  const hours = [...new Set(data.map((d) => d.hour))].sort()
  const maxCount = Math.max(...data.map((d) => d.error_count), 1)

  const getCount = (service: string, hour: string): number => {
    return data.find((d) => d.service === service && d.hour === hour)?.error_count ?? 0
  }

  const formatHour = (hour: string): string => {
    try {
      const h = parseInt(hour, 10)
      return `${h.toString().padStart(2, '0')}:00`
    } catch {
      return hour
    }
  }

  return (
    <div className="relative overflow-x-auto">
      <div className="inline-block min-w-full">
        {/* Header row (hours) */}
        <div className="flex">
          <div className="w-28 flex-shrink-0" />
          {hours.map((hour) => (
            <div
              key={hour}
              className="flex-1 min-w-[40px] text-center text-xs text-gray-400 pb-1 font-mono"
            >
              {formatHour(hour)}
            </div>
          ))}
        </div>

        {/* Service rows */}
        {services.map((service) => (
          <div key={service} className="flex items-center mb-1">
            <div className="w-28 flex-shrink-0 text-xs text-gray-600 font-medium pr-2 truncate">
              {service.replace('-service', '').replace('api-', 'api-')}
            </div>
            {hours.map((hour) => {
              const count = getCount(service, hour)
              return (
                <div
                  key={hour}
                  className={clsx(
                    'flex-1 min-w-[40px] h-8 mx-0.5 rounded flex items-center justify-center cursor-default transition-opacity hover:opacity-80',
                    getHeatColor(count, maxCount)
                  )}
                  onMouseEnter={(e) => {
                    setTooltip({
                      visible: true,
                      x: e.clientX,
                      y: e.clientY,
                      service,
                      hour: formatHour(hour),
                      count,
                    })
                  }}
                  onMouseLeave={() => setTooltip(null)}
                >
                  {count > 0 && (
                    <span
                      className={clsx('text-xs font-semibold', getTextColor(count, maxCount))}
                    >
                      {count > 999 ? '999+' : count}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        ))}

        {/* Legend */}
        <div className="flex items-center gap-2 mt-3 text-xs text-gray-500">
          <span>Low</span>
          <div className="flex gap-0.5">
            {['bg-gray-100', 'bg-yellow-100', 'bg-yellow-300', 'bg-orange-300', 'bg-orange-500', 'bg-red-500'].map(
              (c) => (
                <div key={c} className={clsx('w-5 h-3 rounded-sm', c)} />
              )
            )}
          </div>
          <span>High</span>
        </div>
      </div>

      {/* Tooltip */}
      {tooltip?.visible && (
        <div
          className="fixed z-50 bg-gray-900 text-white text-xs rounded-lg px-3 py-2 pointer-events-none shadow-lg"
          style={{ left: tooltip.x + 12, top: tooltip.y - 40 }}
        >
          <p className="font-semibold">{tooltip.service}</p>
          <p>{tooltip.hour}</p>
          <p className="text-gray-300">{tooltip.count} errors</p>
        </div>
      )}
    </div>
  )
}
