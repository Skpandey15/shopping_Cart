import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Package, RefreshCw, Plus, Minus, X, TrendingUp } from 'lucide-react'
import toast from 'react-hot-toast'
import { inventoryApi } from '../api/inventory'
import { PageSpinner } from '../components/ui/Spinner'
import type { ProductStock } from '../types'

const PRODUCT_META: Record<string, { image: string; threshold: number }> = {
  'prod-001': { image: '💻', threshold: 5  },
  'prod-002': { image: '🖱️', threshold: 10 },
  'prod-003': { image: '⌨️', threshold: 10 },
  'prod-004': { image: '🔌', threshold: 8  },
  'prod-005': { image: '🖥️', threshold: 5  },
}

function stockColor(qty: number, threshold: number) {
  if (qty === 0)        return 'bg-red-50 border-red-200 text-red-700'
  if (qty <= threshold) return 'bg-yellow-50 border-yellow-200 text-yellow-700'
  return 'bg-green-50 border-green-200 text-green-700'
}
function stockLabel(qty: number, threshold: number) {
  if (qty === 0)        return 'Out of Stock'
  if (qty <= threshold) return 'Low Stock'
  return 'In Stock'
}

/* ── Restock Modal ───────────────────────────────────────────────────────── */
function RestockModal({ product, onClose }: { product: ProductStock; onClose: () => void }) {
  const [qty, setQty] = useState(10)
  const queryClient = useQueryClient()
  const meta = PRODUCT_META[product.productId] ?? { image: '📦', threshold: 10 }

  const mutation = useMutation({
    mutationFn: () => inventoryApi.restock(product.productId, qty),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      toast.success(`Restocked ${product.name} +${qty} units`)
      onClose()
    },
    onError: () => toast.error('Restock failed'),
  })

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-bold text-gray-900">Restock Product</h2>
          <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-lg">
            <X size={18} className="text-gray-500" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* product info */}
          <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl">
            <span className="text-4xl">{meta.image}</span>
            <div>
              <p className="font-semibold text-gray-900">{product.name}</p>
              <p className="text-xs text-gray-400 font-mono">{product.productId}</p>
              <p className="text-sm text-gray-600 mt-1">
                Current stock: <span className="font-bold">{product.availableQty}</span>
                {product.reservedQty > 0 && (
                  <span className="ml-2 text-orange-500">({product.reservedQty} reserved)</span>
                )}
              </p>
            </div>
          </div>

          {/* quantity selector */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3">
              Units to Add
            </label>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setQty(Math.max(1, qty - 10))}
                className="p-2.5 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
              >
                <Minus size={16} />
              </button>
              <input
                type="number"
                min={1}
                max={9999}
                value={qty}
                onChange={(e) => setQty(Math.max(1, parseInt(e.target.value) || 1))}
                className="flex-1 text-center border border-gray-300 rounded-lg px-3 py-2.5 text-lg font-bold focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              <button
                onClick={() => setQty(Math.min(9999, qty + 10))}
                className="p-2.5 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
              >
                <Plus size={16} />
              </button>
            </div>
            {/* quick presets */}
            <div className="flex gap-2 mt-3">
              {[10, 25, 50, 100].map((n) => (
                <button
                  key={n}
                  onClick={() => setQty(n)}
                  className={`flex-1 text-sm py-1.5 rounded-lg border transition-colors ${
                    qty === n
                      ? 'border-brand-500 bg-brand-50 text-brand-700 font-medium'
                      : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  +{n}
                </button>
              ))}
            </div>
          </div>

          {/* after restock preview */}
          <div className="bg-brand-50 rounded-xl p-4">
            <p className="text-xs text-gray-500 mb-1">After restock</p>
            <p className="text-2xl font-bold text-brand-700">
              {product.availableQty + qty}
              <span className="text-sm font-normal text-brand-500 ml-2">units available</span>
            </p>
          </div>
        </div>

        <div className="flex gap-3 px-6 pb-6">
          <button
            onClick={onClose}
            className="flex-1 border border-gray-300 text-gray-700 py-2.5 rounded-xl text-sm font-medium hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending}
            className="flex-1 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors flex items-center justify-center gap-2"
          >
            <TrendingUp size={15} />
            {mutation.isPending ? 'Restocking…' : `Add ${qty} Units`}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ── Inventory Page ──────────────────────────────────────────────────────── */
export default function Inventory() {
  const [restockProduct, setRestockProduct] = useState<ProductStock | null>(null)

  const { data: products = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ['inventory'],
    queryFn: inventoryApi.list,
    refetchInterval: 15_000,
  })

  if (isLoading) return <PageSpinner />

  const totalStock = products.reduce((s, p) => s + p.availableQty, 0)
  const lowStock   = products.filter((p) => {
    const t = PRODUCT_META[p.productId]?.threshold ?? 10
    return p.availableQty > 0 && p.availableQty <= t
  }).length
  const outOfStock = products.filter((p) => p.availableQty === 0).length

  return (
    <div className="space-y-5">
      {/* header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Inventory</h2>
          <p className="text-sm text-gray-500 mt-0.5">Manage stock levels — click Restock to add units</p>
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
          <p className="text-2xl font-bold text-gray-900">{totalStock}</p>
          <p className="text-xs text-gray-500 mt-1">Total Units</p>
        </div>
        <div className={`border rounded-xl p-4 text-center ${lowStock > 0 ? 'bg-yellow-50 border-yellow-200' : 'bg-white border-gray-200'}`}>
          <p className={`text-2xl font-bold ${lowStock > 0 ? 'text-yellow-700' : 'text-gray-900'}`}>{lowStock}</p>
          <p className="text-xs text-gray-500 mt-1">Low Stock</p>
        </div>
        <div className={`border rounded-xl p-4 text-center ${outOfStock > 0 ? 'bg-red-50 border-red-200' : 'bg-white border-gray-200'}`}>
          <p className={`text-2xl font-bold ${outOfStock > 0 ? 'text-red-700' : 'text-gray-900'}`}>{outOfStock}</p>
          <p className="text-xs text-gray-500 mt-1">Out of Stock</p>
        </div>
      </div>

      {/* product cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {products.map((p) => {
          const meta      = PRODUCT_META[p.productId] ?? { image: '📦', threshold: 10 }
          const total     = p.availableQty + p.reservedQty
          const barWidth  = total > 0 ? Math.min(100, (p.availableQty / Math.max(total, 100)) * 100) : 0
          return (
            <div key={p.productId} className="bg-white border border-gray-200 rounded-xl p-5 flex flex-col gap-4">
              {/* top row */}
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-3xl">{meta.image}</span>
                  <div>
                    <h3 className="font-semibold text-gray-900 text-sm">{p.name}</h3>
                    <p className="text-xs text-gray-400 font-mono">{p.productId}</p>
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${stockColor(p.availableQty, meta.threshold)}`}>
                  <Package size={10} />
                  {stockLabel(p.availableQty, meta.threshold)}
                </span>
              </div>

              {/* stock numbers */}
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Available</span>
                  <span className="font-bold text-gray-900">{p.availableQty}</span>
                </div>
                {p.reservedQty > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">Reserved</span>
                    <span className="font-medium text-orange-600">{p.reservedQty}</span>
                  </div>
                )}
                <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      p.availableQty === 0
                        ? 'bg-red-400'
                        : p.availableQty <= meta.threshold
                        ? 'bg-yellow-400'
                        : 'bg-green-400'
                    }`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
                <p className="text-xs text-gray-400">
                  Last updated {new Date(p.updatedAt).toLocaleTimeString()}
                </p>
              </div>

              {/* restock button */}
              <button
                onClick={() => setRestockProduct(p)}
                className="w-full flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold py-2 rounded-lg transition-colors"
              >
                <Plus size={15} />
                Restock
              </button>
            </div>
          )
        })}
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-700">
        <strong>Note:</strong> Stock decrements when inventory-service reserves items during a saga (ORDER_CREATED). Stock is restored via compensation when payment fails (INVENTORY_RELEASED).
      </div>

      {restockProduct && (
        <RestockModal product={restockProduct} onClose={() => setRestockProduct(null)} />
      )}
    </div>
  )
}
