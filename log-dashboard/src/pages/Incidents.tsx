import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { Filter, AlertTriangle } from 'lucide-react'
import { fetchInsights } from '../api/insights'
import { InsightCard } from '../components/InsightCard'
import { CardSkeleton } from '../components/ui/Spinner'
import { EmptyState } from '../components/ui/EmptyState'
import type { Severity, Category } from '../types'
import { SERVICES } from '../types'
import clsx from 'clsx'

const SEVERITIES: Severity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']
const CATEGORIES: Category[] = [
  'SAGA_FAILURE',
  'ERROR_SPIKE',
  'ANOMALY',
  'PERFORMANCE',
  'SECURITY',
  'INFO',
]
const PAGE_SIZE = 20

export function Incidents() {
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()

  const [service, setService] = useState<string>(searchParams.get('service') ?? '')
  const [severity, setSeverity] = useState<string>('')
  const [category, setCategory] = useState<string>('')
  const [isActive, setIsActive] = useState<boolean | undefined>(true)
  const [page, setPage] = useState(0)

  const { data, isLoading, error } = useQuery({
    queryKey: ['insights', { service, severity, category, isActive, page }],
    queryFn: () =>
      fetchInsights({
        service: service || undefined,
        severity: (severity as Severity) || undefined,
        category: (category as Category) || undefined,
        is_active: isActive,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      }),
  })

  const totalPages = data ? Math.ceil(data.total / PAGE_SIZE) : 0

  const handleServiceChange = (val: string) => {
    setService(val)
    setPage(0)
    if (val) {
      setSearchParams({ service: val })
    } else {
      setSearchParams({})
    }
  }

  const selectClass =
    'px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent'

  return (
    <div className="p-6 max-w-screen-xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-xl font-bold text-gray-900">Incidents</h1>
        <p className="text-sm text-gray-500 mt-1">
          AI-detected anomalies, errors, and saga failures
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 mb-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-sm font-medium text-gray-500">
            <Filter className="h-4 w-4" />
            Filters
          </div>

          <select
            value={service}
            onChange={(e) => handleServiceChange(e.target.value)}
            className={selectClass}
          >
            <option value="">All Services</option>
            {SERVICES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={severity}
            onChange={(e) => {
              setSeverity(e.target.value)
              setPage(0)
            }}
            className={selectClass}
          >
            <option value="">All Severities</option>
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value)
              setPage(0)
            }}
            className={selectClass}
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.replace('_', ' ')}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setIsActive(true)
                setPage(0)
              }}
              className={clsx(
                'px-3 py-2 text-sm rounded-lg font-medium transition-colors',
                isActive === true
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              )}
            >
              Active
            </button>
            <button
              onClick={() => {
                setIsActive(false)
                setPage(0)
              }}
              className={clsx(
                'px-3 py-2 text-sm rounded-lg font-medium transition-colors',
                isActive === false
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              )}
            >
              Resolved
            </button>
            <button
              onClick={() => {
                setIsActive(undefined)
                setPage(0)
              }}
              className={clsx(
                'px-3 py-2 text-sm rounded-lg font-medium transition-colors',
                isActive === undefined
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              )}
            >
              All
            </button>
          </div>

          {(service || severity || category) && (
            <button
              onClick={() => {
                setService('')
                setSeverity('')
                setCategory('')
                setIsActive(true)
                setPage(0)
                setSearchParams({})
              }}
              className="ml-auto text-sm text-gray-400 hover:text-gray-600 transition-colors"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Results count */}
      {!isLoading && data && (
        <p className="text-sm text-gray-500 mb-4">
          Showing {data.items.length} of {data.total} incidents
        </p>
      )}

      {/* Error state */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl p-4 mb-4">
          Failed to load incidents. Please try again.
        </div>
      )}

      {/* Incidents list */}
      <div className="space-y-3">
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => <CardSkeleton key={i} />)
          : (data?.items ?? []).map((insight) => (
              <InsightCard
                key={insight.id}
                insight={insight}
                onResolve={() => {
                  void queryClient.invalidateQueries({ queryKey: ['insights'] })
                }}
              />
            ))}
      </div>

      {/* Empty state */}
      {!isLoading && !error && (data?.items ?? []).length === 0 && (
        <div className="bg-white border border-gray-200 rounded-xl">
          <EmptyState
            icon={AlertTriangle}
            title="No incidents found"
            description="No incidents match the current filters."
          />
        </div>
      )}

      {/* Pagination */}
      {!isLoading && totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-6">
          <button
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={page === 0}
            className="px-4 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Previous
          </button>
          <span className="text-sm text-gray-500">
            Page {page + 1} of {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            disabled={page >= totalPages - 1}
            className="px-4 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Next
          </button>
        </div>
      )}
    </div>
  )
}
