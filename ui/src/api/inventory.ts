import api from './axios'
import type { ProductStock } from '../types'

export const inventoryApi = {
  list: () =>
    api.get<ProductStock[]>('/inventory').then((r) => r.data),
  getStock: (productId: string) =>
    api.get<ProductStock>(`/inventory/${productId}`).then((r) => r.data),
  restock: (productId: string, quantity: number) =>
    api.patch<ProductStock>(`/inventory/${productId}/restock`, { quantity }).then((r) => r.data),
}
