import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, RefreshCw, ShoppingBag, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { ordersApi } from '../api/orders'
import { inventoryApi } from '../api/inventory'
import { useAuthStore } from '../store/authStore'
import { orderStatusBadge } from '../components/ui/Badge'
import { PageSpinner } from '../components/ui/Spinner'
import type { Product } from '../types'

/* ── Shared product catalogue (must match inventory DB product_ids) ──────── */
const PRODUCTS: Product[] = [
  { id: 'prod-001', name: 'Laptop Pro 15',      description: 'High-performance laptop',       price: 1299.99, image: '💻', category: 'Electronics' },
  { id: 'prod-002', name: 'Wireless Mouse',      description: 'Ergonomic wireless mouse',      price:   29.99, image: '🖱️', category: 'Accessories' },
  { id: 'prod-003', name: 'Mechanical Keyboard', description: 'Tactile mechanical keyboard',   price:   89.99, image: '⌨️', category: 'Accessories' },
  { id: 'prod-004', name: 'USB-C Hub',           description: '7-in-1 USB-C hub',              price:   49.99, image: '🔌', category: 'Accessories' },
  { id: 'prod-005', name: 'Monitor 27inch',      description: '4K IPS 27" monitor',           price:  399.99, image: '🖥️', category: 'Electronics' },
]

/* ── Create Order Modal ──────────────────────────────────────────────────── */
function CreateOrderModal({ onClose }: { onClose: () => void }) {
  const user = useAuthStore((s) => s.user)
  const queryClient = useQueryClient()
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [qty, setQty] = useState(1)

  const stockQueries = useQuery({
    queryKey: ['stocks-order'],
    queryFn: () => Promise.all(PRODUCTS.map((p) => inventoryApi.getStock(p.id))),
  })

  const stockMap: Record<string, number> = {}
  stockQueries.data?.forEach((s) => { stockMap[s.productId] = s.availableQty })

  const mutation = useMutation({
    mutationFn: ordersApi.create,
    onSuccess: (order) => {
      /* persist order ID so the list survives page refresh */
      const stored: string[] = JSON.parse(localStorage.getItem('recentOrders') ?? '[]')
      localStorage.setItem('recentOrders', JSON.stringify([order.orderId, ...stored].slice(0, 50)))
      queryClient.invalidateQueries({ queryKey: ['orders'] })
      toast.success(`Order placed — ID: ${order.orderId.slice(0, 8)}…`)
      onClose()
    },
    onError: (err: any) => toast.error(err.response?.data?.message ?? 'Failed to place order'),
  })

  const total = selectedProduct ? selectedProduct.price * qty : 0

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg">
        {/* header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-bold text-gray-900">New Order</h2>
          <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-lg">
            <X size={18} className="text-gray-500" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {/* product picker */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Select Product</label>
            {stockQueries.isLoading ? (
              <p className="text-sm text-gray-400">Loading stock…</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {PRODUCTS.map((p) => {
                  const stock = stockMap[p.id] ?? 0
                  const chosen = selectedProduct?.id === p.id
                  return (
                    <button
                      key={p.id}
                      disabled={stock === 0}
                      onClick={() => { setSelectedProduct(p); setQty(1) }}
                      className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-colors
                        ${chosen
                          ? 'border-brand-500 bg-brand-50'
                          : stock === 0
                            ? 'border-gray-100 bg-gray-50 opacity-50 cursor-not-allowed'
                            : 'border-gray-200 hover:border-brand-300 hover:bg-gray-50'
                        }`}
                    >
                      <span className="text-2xl">{p.image}</span>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm text-gray-900 truncate">{p.name}</p>
                        <p className="text-xs text-gray-500">{p.description}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-semibold text-sm">${p.price.toFixed(2)}</p>
                        <p className={`text-xs ${stock > 0 ? 'text-green-600' : 'text-red-500'}`}>
                          {stock > 0 ? `${stock} left` : 'Out of stock'}
                        </p>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* quantity + total */}
          {selectedProduct && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Quantity</label>
                <input
                  type="number"
                  min={1}
                  max={stockMap[selectedProduct.id] ?? 1}
                  value={qty}
                  onChange={(e) =>
                    setQty(Math.min(stockMap[selectedProduct.id] ?? 1, Math.max(1, parseInt(e.target.value) || 1)))
                  }
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
              <div className="bg-brand-50 rounded-xl p-4 flex justify-between items-center">
                <div>
                  <p className="text-xs text-gray-500">Order Total</p>
                  <p className="text-2xl font-bold text-brand-700">${total.toFixed(2)}</p>
                </div>
                <div className="text-right text-sm text-gray-600">
                  <p>{selectedProduct.name}</p>
                  <p className="text-xs">{qty} × ${selectedProduct.price.toFixed(2)}</p>
                </div>
              </div>
            </>
          )}
        </div>

        {/* footer */}
        <div className="flex gap-3 px-6 pb-6">
          <button
            onClick={onClose}
            className="flex-1 border border-gray-300 text-gray-700 py-2.5 rounded-xl text-sm font-medium hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            disabled={!selectedProduct || mutation.isPending}
            onClick={() => {
              if (!selectedProduct) return
              mutation.mutate({
                customerId: user?.id ?? '',
                totalAmount: total,
                items: [{ productId: selectedProduct.id, quantity: qty, unitPrice: selectedProduct.price }],
              })
            }}
            className="flex-1 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors"
          >
            {mutation.isPending ? 'Placing…' : 'Place Order'}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ── Orders Page ─────────────────────────────────────────────────────────── */
type FilterStatus = 'ALL' | 'PENDING' | 'CONFIRMED' | 'CANCELLED'

export default function Orders() {
  const [filter, setFilter] = useState<FilterStatus>('ALL')
  const [showCreate, setShowCreate] = useState(false)

  const { data: orders = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ['orders'],
    queryFn: ordersApi.list,
    /* poll while any order is still pending */
    refetchInterval: (query) =>
      query.state.data?.some((o) => o.status === 'PENDING') ? 3000 : false,
  })

  const filtered = filter === 'ALL' ? orders : orders.filter((o) => o.status === filter)

  const counts = {
    ALL: orders.length,
    PENDING:   orders.filter((o) => o.status === 'PENDING').length,
    CONFIRMED: orders.filter((o) => o.status === 'CONFIRMED').length,
    CANCELLED: orders.filter((o) => o.status === 'CANCELLED').length,
  }

  if (isLoading) return <PageSpinner />

  return (
    <div className="space-y-5">
      {/* header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Orders</h2>
          <p className="text-sm text-gray-500 mt-0.5">{orders.length} total orders</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="flex items-center gap-2 text-sm border border-gray-300 px-3 py-1.5 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-colors"
          >
            <RefreshCw size={15} className={isFetching ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 text-sm bg-brand-600 hover:bg-brand-700 text-white px-4 py-1.5 rounded-lg font-semibold transition-colors"
          >
            <Plus size={15} />
            New Order
          </button>
        </div>
      </div>

      {/* filter tabs */}
      <div className="flex gap-1 p-1 bg-gray-100 rounded-lg w-fit">
        {(['ALL', 'PENDING', 'CONFIRMED', 'CANCELLED'] as const).map((s) => (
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
      {filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <ShoppingBag size={40} className="mx-auto mb-3 opacity-40" />
          <p className="font-medium">No orders found</p>
          <button
            onClick={() => setShowCreate(true)}
            className="mt-3 text-sm text-brand-600 hover:underline font-medium"
          >
            + Place your first order
          </button>
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Order ID</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Items</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Amount</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Status</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Date</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered
                .slice()
                .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                .map((o) => {
                  const productNames = o.items
                    ?.map((item) => PRODUCTS.find((p) => p.id === item.productId)?.name ?? item.productId)
                    .join(', ')
                  return (
                    <tr key={o.orderId} className="hover:bg-gray-50 transition-colors">
                      <td className="px-5 py-3 font-mono text-xs text-gray-600">
                        {o.orderId.slice(0, 8)}…
                      </td>
                      <td className="px-5 py-3 text-gray-700 max-w-[200px] truncate" title={productNames}>
                        {productNames || '—'}
                      </td>
                      <td className="px-5 py-3 font-semibold text-gray-900">${o.totalAmount.toFixed(2)}</td>
                      <td className="px-5 py-3">{orderStatusBadge(o.status)}</td>
                      <td className="px-5 py-3 text-gray-500 text-xs">
                        {new Date(o.createdAt).toLocaleString()}
                      </td>
                      <td className="px-5 py-3">
                        <Link
                          to={`/orders/${o.orderId}`}
                          className="text-brand-600 hover:underline text-xs font-medium"
                        >
                          View →
                        </Link>
                      </td>
                    </tr>
                  )
                })}
            </tbody>
          </table>
        </div>
      )}

      {showCreate && <CreateOrderModal onClose={() => setShowCreate(false)} />}
    </div>
  )
}
