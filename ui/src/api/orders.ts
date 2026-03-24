import api from './axios'
import type { Order, CreateOrderRequest } from '../types'

export const ordersApi = {
  create: (req: CreateOrderRequest) =>
    api.post<Order>('/orders', req).then((r) => r.data),

  get: (orderId: string) =>
    api.get<Order>(`/orders/${orderId}`).then((r) => r.data),

  list: () =>
    api.get<Order[]>('/orders').then((r) => r.data),
}
