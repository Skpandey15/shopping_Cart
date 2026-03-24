export interface User {
  id: string
  email: string
  fullName: string
  role: string
}

export interface AuthResponse {
  accessToken: string
  refreshToken: string
  user?: User
}

export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED'
export type PaymentStatus = 'SUCCESS' | 'FAILED'

export interface OrderItem {
  productId: string
  quantity: number
  unitPrice: number
}

export interface Order {
  orderId: string
  customerId: string
  status: OrderStatus
  totalAmount: number
  items: OrderItem[]
  createdAt: string
}

export interface CreateOrderRequest {
  customerId: string
  totalAmount: number
  items: OrderItem[]
}

export interface ProductStock {
  productId: string
  name: string
  availableQty: number
  reservedQty: number
  updatedAt: string
}

export interface Payment {
  transactionId: string
  orderId: string
  customerId: string
  amount: number
  status: PaymentStatus
  failReason?: string
  createdAt: string
  updatedAt: string
}

export interface Product {
  id: string
  name: string
  description: string
  price: number
  image: string
  category: string
}
