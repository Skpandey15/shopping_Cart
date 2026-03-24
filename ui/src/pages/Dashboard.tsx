import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ShoppingCart, TrendingUp, CheckCircle, XCircle, Clock, Package } from 'lucide-react'
import toast from 'react-hot-toast'
import { ordersApi } from '../api/orders'
import { inventoryApi } from '../api/inventory'
import { useAuthStore } from '../store/authStore'
import { orderStatusBadge } from '../components/ui/Badge'
import { PageSpinner } from '../components/ui/Spinner'
import type { Product } from '../types'
import { Link } from 'react-router-dom'

const PRODUCTS: Product[] = [
  { id: 'prod-001', name: 'Laptop Pro 15',      description: 'High-performance laptop for professionals', price: 1299.99, image: '💻', category: 'Electronics' },
  { id: 'prod-002', name: 'Wireless Mouse',      description: 'Ergonomic wireless mouse',                 price:   29.99, image: '🖱️', category: 'Accessories' },
  { id: 'prod-003', name: 'Mechanical Keyboard', description: 'Tactile mechanical keyboard',              price:   89.99, image: '⌨️', category: 'Accessories' },
  { id: 'prod-004', name: 'USB-C Hub',           description: '7-in-1 USB-C hub with 4K HDMI',           price:   49.99, image: '🔌', category: 'Accessories' },
  { id: 'prod-005', name: 'Monitor 27inch',      description: '4K IPS monitor 27" wide gamut',           price:  399.99, image: '🖥️', category: 'Electronics' },
]

function StatCard({ title, value, icon: Icon, color }: { title: string; value: number; icon: React.ElementType; color: string }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${color}`}>
        <Icon size={22} className="text-white" />
      </div>
      <div>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
        <p className="text-sm text-gray-500">{title}</p>
      </div>
    </div>
  )
}

function PlaceOrderModal({
  product,
  stock,
  onClose,
  onPlaced,
}: {
  product: Product
  stock: number
  onClose: () => void
  onPlaced: (orderId: string) => void
}) {
  const user = useAuthStore((s) => s.user)
  const [qty, setQty] = useState(1)
  const mutation = useMutation({
    mutationFn: ordersApi.create,
    onSuccess: (order) => {
      toast.success(`Order placed! ID: ${order.orderId}`)
      onPlaced(order.orderId)
      onClose()
    },
    onError: (err: any) => toast.error(err.response?.data?.message ?? 'Failed to place order'),
  })

  const total = product.price * qty

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
        <h2 className="text-lg font-bold text-gray-900 mb-4">Place Order</h2>
        <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl mb-4">
          <span className="text-4xl">{product.image}</span>
          <div>
            <p className="font-semibold text-gray-900">{product.name}</p>
            <p className="text-sm text-gray-500">${product.price.toFixed(2)} / unit</p>
            <p className="text-xs text-green-600 mt-0.5">{stock} in stock</p>
          </div>
        </div>

        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-1">Quantity</label>
          <input
            type="number"
            min={1}
            max={stock}
            value={qty}
            onChange={(e) => setQty(Math.min(stock, Math.max(1, parseInt(e.target.value) || 1)))}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>

        <div className="bg-brand-50 rounded-lg p-3 mb-5 flex justify-between items-center">
          <span className="text-sm text-gray-700">Total</span>
          <span className="font-bold text-brand-700 text-lg">${total.toFixed(2)}</span>
        </div>

        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 border border-gray-300 text-gray-700 py-2.5 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() =>
              mutation.mutate({
                customerId: user?.id ?? user?.email ?? 'CUST-001',
                totalAmount: total,
                items: [{ productId: product.id, quantity: qty, unitPrice: product.price }],
              })
            }
            disabled={mutation.isPending}
            className="flex-1 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white py-2.5 rounded-lg text-sm font-semibold transition-colors"
          >
            {mutation.isPending ? 'Placing…' : 'Confirm Order'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Dashboard() {
  const queryClient = useQueryClient()
  const [selected, setSelected] = useState<Product | null>(null)
  const [recentOrderIds, setRecentOrderIds] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('recentOrders') ?? '[]') } catch { return [] }
  })

  const stockQueries = useQuery({
    queryKey: ['stocks'],
    queryFn: () => Promise.all(PRODUCTS.map((p) => inventoryApi.getStock(p.id))),
  })

  const recentOrderQueries = useQuery({
    queryKey: ['recentOrders', recentOrderIds],
    queryFn: () => Promise.all(recentOrderIds.slice(0, 5).map((id) => ordersApi.get(id))),
    enabled: recentOrderIds.length > 0,
  })

  const orders = recentOrderQueries.data ?? []
  const confirmed = orders.filter((o) => o.status === 'CONFIRMED').length
  const cancelled = orders.filter((o) => o.status === 'CANCELLED').length
  const pending   = orders.filter((o) => o.status === 'PENDING').length

  const handlePlaced = (orderId: string) => {
    const updated = [orderId, ...recentOrderIds].slice(0, 20)
    setRecentOrderIds(updated)
    localStorage.setItem('recentOrders', JSON.stringify(updated))
    queryClient.invalidateQueries({ queryKey: ['recentOrders'] })
  }

  const stockMap: Record<string, number> = {}
  stockQueries.data?.forEach((s) => { stockMap[s.productId] = s.availableQty })

  if (stockQueries.isLoading) return <PageSpinner />

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-900">Dashboard</h2>
        <p className="text-sm text-gray-500 mt-0.5">Browse products and track your orders</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Orders"    value={orders.length} icon={TrendingUp}  color="bg-brand-600" />
        <StatCard title="Confirmed"       value={confirmed}     icon={CheckCircle} color="bg-green-500" />
        <StatCard title="Cancelled"       value={cancelled}     icon={XCircle}     color="bg-red-500"   />
        <StatCard title="Pending"         value={pending}       icon={Clock}       color="bg-yellow-500"/>
      </div>

      {/* Products */}
      <div>
        <h3 className="text-base font-semibold text-gray-900 mb-3 flex items-center gap-2">
          <Package size={18} className="text-brand-600" /> Product Catalog
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {PRODUCTS.map((p) => {
            const stock = stockMap[p.id] ?? 0
            return (
              <div key={p.id} className="bg-white border border-gray-200 rounded-xl p-5 hover:shadow-md transition-shadow">
                <div className="text-4xl mb-3">{p.image}</div>
                <span className="text-xs font-medium text-brand-600 bg-brand-50 px-2 py-0.5 rounded-full">{p.category}</span>
                <h4 className="font-semibold text-gray-900 mt-2">{p.name}</h4>
                <p className="text-xs text-gray-500 mt-1">{p.description}</p>
                <div className="flex items-center justify-between mt-3">
                  <span className="text-lg font-bold text-gray-900">${p.price.toFixed(2)}</span>
                  <span className={`text-xs font-medium ${stock > 0 ? 'text-green-600' : 'text-red-500'}`}>
                    {stock > 0 ? `${stock} in stock` : 'Out of stock'}
                  </span>
                </div>
                <button
                  disabled={stock === 0}
                  onClick={() => setSelected(p)}
                  className="mt-3 w-full flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed text-white text-sm font-semibold py-2 rounded-lg transition-colors"
                >
                  <ShoppingCart size={15} />
                  {stock > 0 ? 'Buy Now' : 'Out of Stock'}
                </button>
              </div>
            )
          })}
        </div>
      </div>

      {/* Recent Orders */}
      {orders.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-semibold text-gray-900">Recent Orders</h3>
            <Link to="/orders" className="text-sm text-brand-600 hover:underline">View all</Link>
          </div>
          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Order ID</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Amount</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {orders.map((o) => (
                  <tr key={o.orderId} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <Link to={`/orders/${o.orderId}`} className="text-brand-600 hover:underline font-mono text-xs">
                        {o.orderId.slice(0, 8)}…
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-medium">${o.totalAmount.toFixed(2)}</td>
                    <td className="px-4 py-3">{orderStatusBadge(o.status)}</td>
                    <td className="px-4 py-3 text-gray-500 text-xs">{new Date(o.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Place order modal */}
      {selected && (
        <PlaceOrderModal
          product={selected}
          stock={stockMap[selected.id] ?? 0}
          onClose={() => setSelected(null)}
          onPlaced={handlePlaced}
        />
      )}
    </div>
  )
}
