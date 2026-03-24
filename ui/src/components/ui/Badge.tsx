type Variant = 'success' | 'error' | 'warning' | 'info' | 'default'

const styles: Record<Variant, string> = {
  success: 'bg-green-100 text-green-700',
  error:   'bg-red-100 text-red-700',
  warning: 'bg-yellow-100 text-yellow-700',
  info:    'bg-blue-100 text-blue-700',
  default: 'bg-gray-100 text-gray-700',
}

export function Badge({ label, variant = 'default' }: { label: string; variant?: Variant }) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${styles[variant]}`}>
      {label}
    </span>
  )
}

export function orderStatusBadge(status: string) {
  const map: Record<string, Variant> = {
    CONFIRMED: 'success',
    CANCELLED: 'error',
    PENDING:   'warning',
  }
  return <Badge label={status} variant={map[status] ?? 'default'} />
}

export function paymentStatusBadge(status: string) {
  return <Badge label={status} variant={status === 'SUCCESS' ? 'success' : 'error'} />
}
