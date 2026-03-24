import { Check, X, Clock } from 'lucide-react'
import type { Order, Payment } from '../types'

interface Step {
  label: string
  description: string
  status: 'done' | 'failed' | 'pending' | 'skipped'
}

function buildSteps(order: Order, payment?: Payment): Step[] {
  const { status } = order
  const payStatus = payment?.status

  if (status === 'CONFIRMED') {
    return [
      { label: 'Order Created',        description: 'Order received and saved',           status: 'done' },
      { label: 'Inventory Reserved',   description: 'Stock locked for fulfilment',        status: 'done' },
      { label: 'Payment Processed',    description: `Amount $${order.totalAmount.toFixed(2)} charged`, status: 'done' },
      { label: 'Order Confirmed',      description: 'Saga completed successfully',        status: 'done' },
    ]
  }

  if (status === 'CANCELLED' && payStatus === 'FAILED') {
    return [
      { label: 'Order Created',        description: 'Order received and saved',           status: 'done' },
      { label: 'Inventory Reserved',   description: 'Stock locked for fulfilment',        status: 'done' },
      { label: 'Payment Failed',       description: 'Payment declined — compensating',   status: 'failed' },
      { label: 'Inventory Released',   description: 'Stock restored (compensation)',      status: 'done' },
      { label: 'Order Cancelled',      description: 'Saga rolled back',                  status: 'failed' },
    ]
  }

  if (status === 'CANCELLED' && !payment) {
    return [
      { label: 'Order Created',        description: 'Order received and saved',           status: 'done' },
      { label: 'Inventory Reservation Failed', description: 'Insufficient stock',        status: 'failed' },
      { label: 'Payment',              description: 'Skipped — never reached',           status: 'skipped' },
      { label: 'Order Cancelled',      description: 'Saga rolled back immediately',      status: 'failed' },
    ]
  }

  // PENDING
  return [
    { label: 'Order Created',          description: 'Waiting for inventory reservation', status: 'done' },
    { label: 'Inventory Reservation',  description: 'In progress…',                     status: 'pending' },
    { label: 'Payment Processing',     description: 'Waiting…',                         status: 'pending' },
    { label: 'Order Confirmation',     description: 'Waiting…',                         status: 'pending' },
  ]
}

function StepIcon({ status }: { status: Step['status'] }) {
  if (status === 'done')    return <Check size={14} className="text-white" />
  if (status === 'failed')  return <X size={14} className="text-white" />
  if (status === 'pending') return <Clock size={14} className="text-gray-500" />
  return <span className="text-xs text-gray-400">—</span>
}

function stepCircle(status: Step['status']) {
  const base = 'w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0'
  if (status === 'done')    return `${base} bg-green-500`
  if (status === 'failed')  return `${base} bg-red-500`
  if (status === 'pending') return `${base} bg-gray-100 border-2 border-gray-300`
  return `${base} bg-gray-100 border-2 border-dashed border-gray-300`
}

function connector(status: Step['status']) {
  if (status === 'done')   return 'bg-green-300'
  if (status === 'failed') return 'bg-red-300'
  return 'bg-gray-200'
}

export function SagaTimeline({ order, payment }: { order: Order; payment?: Payment }) {
  const steps = buildSteps(order, payment)
  return (
    <div className="py-2">
      {steps.map((step, i) => (
        <div key={i} className="flex gap-4">
          <div className="flex flex-col items-center">
            <div className={stepCircle(step.status)}>
              <StepIcon status={step.status} />
            </div>
            {i < steps.length - 1 && (
              <div className={`w-0.5 h-8 mt-1 ${connector(steps[i + 1].status)}`} />
            )}
          </div>
          <div className="pb-6">
            <p className={`text-sm font-semibold ${
              step.status === 'failed'  ? 'text-red-700' :
              step.status === 'done'   ? 'text-gray-900' :
              step.status === 'skipped'? 'text-gray-400' :
              'text-gray-500'
            }`}>{step.label}</p>
            <p className="text-xs text-gray-500 mt-0.5">{step.description}</p>
          </div>
        </div>
      ))}
    </div>
  )
}
