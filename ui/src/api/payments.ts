import api from './axios'
import type { Payment } from '../types'

export const paymentsApi = {
  list: () =>
    api.get<Payment[]>('/payments').then((r) => r.data),
  getByOrder: (orderId: string) =>
    api.get<Payment>(`/payments/order/${orderId}`).then((r) => r.data),
}
