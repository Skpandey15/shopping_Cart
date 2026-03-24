import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CreditCard, RefreshCw, CheckCircle, XCircle } from 'lucide-react'
import { paymentsApi } from '../api/payments'
import { PageSpinner } from '../components/ui/Spinner'
import type { Payment } from '../types'

type FilterStatus = 'ALL' | 'SUCCESS' | 'FAILED'

function StatusBadge({ status }: { status: Payment['status'] }) {
  if (status === 'SUCCESS') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-green-50 border border-green-200 text-green-700">
        <CheckCircle size={11} />
        Success
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-red-50 border border-red-200 text-red-700">
      <XCircle size={11} />
      Failed
    </span>
  )
}

export default function Payments() {
  const [filter, setFilter] = useState<FilterStatus>('ALL')

  const { data: payments = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ['payments'],
    queryFn: paymentsApi.list,
    refetchInterval: 5_000,
  })

  if (isLoading) return <PageSpinner />

  const filtered = filter === 'ALL' ? payments : payments.filter((p) => p.status === filter)

  const counts = {
    ALL:     payments.length,
    SUCCESS: payments.filter((p) => p.status === 'SUCCESS').length,
    FAILED:  payments.filter((p) => p.status === 'FAILED').length,
  }

  const totalRevenue = payments
    .filter((p) => p.status === 'SUCCESS')
    .reduce((sum, p) => sum + Number(p.amount), 0)

  const sorted = [...filtered].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  )

  return (
    <div className="space-y-5">
      {/* header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Payments</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            All payment transactions processed by the saga
          </p>
        </div>
        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="flex items-center gap-2 text-sm border border-gray-300 px-3 py-1.5 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-colors"
        >
          <RefreshCw size={15} className={isFetching ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* summary stats */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white border border-gray-200 rounded-xl p-4 text-center">
          <p className="text-2xl font-bold text-gray-900">{counts.ALL}</p>
          <p className="text-xs text-gray-500 mt-1">Total Transactions</p>
        </div>
        <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-center">
          <p className="text-2xl font-bold text-green-700">${totalRevenue.toFixed(2)}</p>
          <p className="text-xs text-gray-500 mt-1">Total Revenue</p>
        </div>
        <div className={`border rounded-xl p-4 text-center ${counts.FAILED > 0 ? 'bg-red-50 border-red-200' : 'bg-white border-gray-200'}`}>
          <p className={`text-2xl font-bold ${counts.FAILED > 0 ? 'text-red-700' : 'text-gray-900'}`}>
            {counts.SUCCESS > 0 ? Math.round((counts.SUCCESS / counts.ALL) * 100) : 0}%
          </p>
          <p className="text-xs text-gray-500 mt-1">Success Rate</p>
        </div>
      </div>

      {/* filter tabs */}
      <div className="flex gap-1 p-1 bg-gray-100 rounded-lg w-fit">
        {(['ALL', 'SUCCESS', 'FAILED'] as FilterStatus[]).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
              filter === s ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            {s}
            <span className={`ml-1.5 text-xs px-1.5 py-0.5 rounded-full ${
              filter === s ? 'bg-brand-100 text-brand-700' : 'bg-gray-200 text-gray-500'
            }`}>
              {counts[s]}
            </span>
          </button>
        ))}
      </div>

      {/* table */}
      {sorted.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <CreditCard size={40} className="mx-auto mb-3 opacity-40" />
          <p className="font-medium">No payment transactions yet</p>
          <p className="text-sm mt-1">Payments are created automatically when an order is placed</p>
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Transaction ID</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Order ID</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Customer</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Amount</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Status</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Date</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sorted.map((p) => (
                <tr key={p.transactionId} className="hover:bg-gray-50 transition-colors">
                  <td className="px-5 py-3 font-mono text-xs text-gray-500">
                    {p.transactionId.slice(0, 8)}…
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-gray-500">
                    {p.orderId.slice(0, 8)}…
                  </td>
                  <td className="px-5 py-3 text-gray-700 text-xs">{p.customerId}</td>
                  <td className="px-5 py-3 font-semibold text-gray-900">${Number(p.amount).toFixed(2)}</td>
                  <td className="px-5 py-3"><StatusBadge status={p.status} /></td>
                  <td className="px-5 py-3 text-gray-500 text-xs">
                    {new Date(p.createdAt).toLocaleString()}
                  </td>
                  <td className="px-5 py-3 text-xs text-red-500 max-w-[160px] truncate" title={p.failReason ?? ''}>
                    {p.failReason ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-700">
        <strong>How payments work:</strong> When an order is created, the saga auto-processes payment.
        Payments fail if <code className="bg-blue-100 px-1 rounded">customerId = FAIL_PAYMENT</code> or if
        the order total exceeds <code className="bg-blue-100 px-1 rounded">$1,000</code>.
        Failed payments trigger automatic stock compensation.
      </div>
    </div>
  )
}
