/**
 * Fulfilment stages for /admin/orders (client-safe: no Prisma imports).
 *
 *   Unpaid ─(Stripe payment succeeds)→ Pending ─(Confirm)→ Ready to ship ─(Mark shipped)→ Shipped ─(Mark delivered)→ Delivered
 *                                         └─(Cancel)→ Cancelled            Shipped/Delivered ─(Mark returned)→ Returned
 *
 * Stage is derived from the existing Order.status plus paidAt / confirmedAt:
 *   pending   PROCESSING, not confirmed      (paid by Stripe webhook, waiting for the seller)
 *   ready     PROCESSING, confirmed          (label can be downloaded)
 *   shipped   SHIPPED
 *   delivered DELIVERED
 *   returned  RETURNED
 *   cancelled CANCELLED and paid             (seller cancelled a paid order — refund in Stripe)
 *   unpaid    PENDING, or CANCELLED unpaid   (checkout started, payment never completed / failed)
 */

export const STAGES = ['pending', 'ready', 'shipped', 'delivered', 'cancelled', 'returned', 'unpaid'] as const
export type Stage = (typeof STAGES)[number]

export const STAGE_META: Record<Stage, { label: string; hint: string; empty: string }> = {
  pending:   { label: 'Pending',       hint: 'Paid orders waiting for you to confirm',        empty: 'No orders waiting. New paid orders land here automatically.' },
  ready:     { label: 'Ready to ship', hint: 'Confirmed: download labels, pack and hand over', empty: 'Nothing to pack. Confirm pending orders to move them here.' },
  shipped:   { label: 'Shipped',       hint: 'With the carrier',                               empty: 'No orders in transit.' },
  delivered: { label: 'Delivered',     hint: 'Completed orders',                               empty: 'No delivered orders yet.' },
  cancelled: { label: 'Cancelled',     hint: 'Paid orders you cancelled',                      empty: 'No cancelled orders.' },
  returned:  { label: 'Returned',      hint: 'Sent back by the customer',                      empty: 'No returns.' },
  unpaid:    { label: 'Unpaid',        hint: 'Checkouts where payment never went through',     empty: 'No unpaid checkouts.' },
}

export const ACTIONS = ['confirm', 'unconfirm', 'cancel', 'ship', 'unship', 'deliver', 'return', 'tracking', 'note'] as const
export type OrderAction = (typeof ACTIONS)[number]

/** Hours after payment before a pending order is flagged as overdue to confirm. */
export const CONFIRM_SLA_HOURS = 24
/** Hours after confirmation before a ready order is flagged as overdue to ship. */
export const SHIP_SLA_HOURS = 48

export interface AdminOrderItem {
  id: string
  productId: string
  slug: string | null
  sku: string | null
  name: string
  image: string
  price: number
  qty: number
  variant: string | null
}

export interface AdminOrder {
  id: string
  orderNumber: string
  stage: Stage
  status: string
  email: string
  name: string
  phone: string | null
  address: { address1: string; address2: string; city: string; state: string; postcode: string }
  shippingMethod: string
  subtotal: number
  shippingCost: number
  discount: number
  tax: number
  total: number
  couponCode: string | null
  paymentMethod: string | null
  stripePaymentId: string | null
  notes: string | null
  trackingNumber: string | null
  trackingUrl: string | null
  createdAt: string
  paidAt: string | null
  confirmedAt: string | null
  labelPrintedAt: string | null
  shippedAt: string | null
  deliveredAt: string | null
  updatedAt: string
  items: AdminOrderItem[]
  itemCount: number
}

export interface OrdersSummary {
  counts: Record<Stage, number>
  overdueConfirm: number
  overdueShip: number
  labelsToPrint: number
  today: { orders: number; revenue: number }
  week: { orders: number; revenue: number }
  /** Paid orders per day for the last 14 days (Sydney time), oldest first */
  daily: { date: string; orders: number; revenue: number }[]
  /** Newest paid order — the dashboard uses it to announce new orders */
  latestPaid: { id: string; orderNumber: string; name: string; total: number; paidAt: string } | null
}

export interface OrdersResponse {
  orders: AdminOrder[]
  total: number
  page: number
  pageSize: number
  summary: OrdersSummary
  serverTime: string
}

export function auspostTrackingUrl(trackingNumber: string) {
  return `https://auspost.com.au/mypost/track/details/${encodeURIComponent(trackingNumber.trim())}`
}

export function formatAud(n: number) {
  return new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', minimumFractionDigits: 2 }).format(n)
}
