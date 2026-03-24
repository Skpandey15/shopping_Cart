import { useParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Package, CreditCard, Clock } from 'lucide-react'
import { ordersApi } from '../api/orders'
import { paymentsApi } from '../api/payments'
import { orderStatusBadge, paymentStatusBadge } from '../components/ui/Badge'
import { PageSpinner } from '../components/ui/Spinner'
import { SagaTimeline } from '../components/SagaTimeline'

export default function OrderDetail() {
  const { orderId } = useParams<{ orderId: string }>()

  const orderQ = useQuery({
    queryKey: ['order', orderId],
    queryFn: () => ordersApi.get(orderId!),
    refetchInterval: (query) => (query.state.data?.status === 'PENDING' ? 2000 : false),
    enabled: !!orderId,
  })

  const paymentQ = useQuery({
    queryKey: ['payment', orderId],
    queryFn: () => paymentsApi.getByOrder(orderId!),
    enabled: !!orderId && orderQ.data?.status !== 'PENDING',
    retry: false,
  })

  if (orderQ.isLoading) return <PageSpinner />
  if (orderQ.isError) return (
    <div className="text-center py-16 text-red-500">
      <p>Order not found.</p>
      <Link to="/orders" className="text-brand-600 hover:underline text-sm mt-2 block">← Back to orders</Link>
    </div>
  )

  const order = orderQ.data!
  const payment = paymentQ.data

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/orders" className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
          <ArrowLeft size={18} className="text-gray-600" />
        </Link>
        <div>
          <h2 className="text-xl font-bold text-gray-900">Order Details</h2>
          <p className="text-xs font-mono text-gray-400 mt-0.5">{order.orderId}</p>
        </div>
        <div className="ml-auto">{orderStatusBadge(order.status)}</div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Order info */}
        <div className="bg-white border border-gray-200 rounded-xl p-5">
          <h3 className="font-semibold text-gray-900 flex items-center gap-2 mb-4">
            <Package size={16} className="text-brand-600" /> Order Info
          </h3>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-gray-500">Customer ID</dt>
              <dd className="font-medium">{order.customerId}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Total Amount</dt>
              <dd className="font-bold text-lg">${order.totalAmount.toFixed(2)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Created</dt>
              <dd>{new Date(order.createdAt).toLocaleString()}</dd>
            </div>
            <div className="flex justify-between items-center">
              <dt className="text-gray-500">Status</dt>
              <dd>{orderStatusBadge(order.status)}</dd>
            </div>
          </dl>

          {/* Items */}
          <div className="mt-4 pt-4 border-t border-gray-100">
            <p className="text-xs font-medium text-gray-500 uppercase mb-2">Items</p>
            <div className="space-y-1">
              {order.items?.map((item, i) => (
                <div key={i} className="flex justify-between text-sm">
                  <span className="text-gray-700">{item.productId} × {item.quantity}</span>
                  <span className="font-medium">${(item.unitPrice * item.quantity).toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Payment info */}
        <div className="bg-white border border-gray-200 rounded-xl p-5">
          <h3 className="font-semibold text-gray-900 flex items-center gap-2 mb-4">
            <CreditCard size={16} className="text-brand-600" /> Payment
          </h3>
          {order.status === 'PENDING' ? (
            <div className="flex items-center gap-2 text-yellow-600 text-sm">
              <Clock size={16} className="animate-pulse" />
              <span>Processing payment…</span>
            </div>
          ) : payment ? (
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-gray-500">Payment ID</dt>
                <dd className="font-mono text-xs">{payment.transactionId.slice(0, 12)}…</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Amount</dt>
                <dd className="font-bold">${payment.amount.toFixed(2)}</dd>
              </div>
              <div className="flex justify-between items-center">
                <dt className="text-gray-500">Status</dt>
                <dd>{paymentStatusBadge(payment.status)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Processed</dt>
                <dd>{new Date(payment.createdAt).toLocaleString()}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-gray-500">
              {order.status === 'CANCELLED'
                ? 'Payment was not charged (inventory failed before payment step).'
                : 'No payment record found.'}
            </p>
          )}
        </div>
      </div>

      {/* Saga Timeline */}
      <div className="bg-white border border-gray-200 rounded-xl p-5">
        <h3 className="font-semibold text-gray-900 mb-4">Saga Event Timeline</h3>
        <SagaTimeline order={order} payment={payment} />
        {order.status === 'PENDING' && (
          <p className="text-xs text-yellow-600 mt-2 flex items-center gap-1">
            <Clock size={12} className="animate-pulse" /> Auto-refreshing every 2s…
          </p>
        )}
      </div>
    </div>
  )
}
