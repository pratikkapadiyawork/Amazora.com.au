import 'server-only'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import {
  CONFIRM_SLA_HOURS, SHIP_SLA_HOURS, STAGES,
  type AdminOrder, type OrdersSummary, type Stage,
} from './stages'

export const SYDNEY = 'Australia/Sydney'
const sydneyDate = new Intl.DateTimeFormat('en-CA', { timeZone: SYDNEY, year: 'numeric', month: '2-digit', day: '2-digit' })
export const toSydneyDay = (d: Date) => sydneyDate.format(d) // YYYY-MM-DD

export function whereForStage(stage: Stage): Prisma.OrderWhereInput {
  switch (stage) {
    case 'pending':   return { status: 'PROCESSING', confirmedAt: null }
    case 'ready':     return { status: 'PROCESSING', confirmedAt: { not: null } }
    case 'shipped':   return { status: 'SHIPPED' }
    case 'delivered': return { status: 'DELIVERED' }
    case 'returned':  return { status: 'RETURNED' }
    case 'cancelled': return { status: 'CANCELLED', paidAt: { not: null } }
    case 'unpaid':    return { OR: [{ status: 'PENDING' }, { status: 'CANCELLED', paidAt: null }] }
  }
}

export function stageOf(o: { status: string; paidAt: Date | null; confirmedAt: Date | null }): Stage {
  switch (o.status) {
    case 'PROCESSING': return o.confirmedAt ? 'ready' : 'pending'
    case 'SHIPPED':    return 'shipped'
    case 'DELIVERED':  return 'delivered'
    case 'RETURNED':   return 'returned'
    case 'CANCELLED':  return o.paidAt ? 'cancelled' : 'unpaid'
    default:           return 'unpaid'
  }
}

export function searchWhere(q: string): Prisma.OrderWhereInput {
  const term = q.trim()
  if (!term) return {}
  const ci = { contains: term, mode: 'insensitive' as const }
  return {
    OR: [
      { orderNumber: ci },
      { shippingName: ci },
      { email: ci },
      { shippingPhone: { contains: term.replace(/\s+/g, '') } },
      { trackingNumber: ci },
      { shippingAddr: { path: ['postcode'], string_contains: term } },
      { shippingAddr: { path: ['city'], string_contains: term } },
      { items: { some: { name: ci } } },
    ],
  }
}

export const orderInclude = {
  items: { include: { product: { select: { slug: true, sku: true } } } },
} satisfies Prisma.OrderInclude

type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>

const iso = (d: Date | null) => (d ? d.toISOString() : null)

export function serialiseOrder(o: OrderRow): AdminOrder {
  const a = (o.shippingAddr ?? {}) as Record<string, string>
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    stage: stageOf(o),
    status: o.status,
    email: o.email,
    name: o.shippingName,
    phone: o.shippingPhone,
    address: {
      address1: a.address1 ?? '', address2: a.address2 ?? '',
      city: a.city ?? '', state: a.state ?? '', postcode: a.postcode ?? '',
    },
    shippingMethod: o.shippingMethod,
    subtotal: Number(o.subtotal),
    shippingCost: Number(o.shippingCost),
    discount: Number(o.discount),
    tax: Number(o.tax),
    total: Number(o.total),
    couponCode: o.couponCode,
    paymentMethod: o.paymentMethod,
    stripePaymentId: o.stripePaymentId,
    notes: o.notes,
    trackingNumber: o.trackingNumber,
    trackingUrl: o.trackingUrl,
    createdAt: o.createdAt.toISOString(),
    paidAt: iso(o.paidAt),
    confirmedAt: iso(o.confirmedAt),
    labelPrintedAt: iso(o.labelPrintedAt),
    shippedAt: iso(o.shippedAt),
    deliveredAt: iso(o.deliveredAt),
    updatedAt: o.updatedAt.toISOString(),
    items: o.items.map(i => ({
      id: i.id, productId: i.productId, slug: i.product?.slug ?? null, sku: i.product?.sku ?? null,
      name: i.name, image: i.image, price: Number(i.price), qty: i.qty, variant: i.variant,
    })),
    itemCount: o.items.reduce((n, i) => n + i.qty, 0),
  }
}

export async function getSummary(now = new Date()): Promise<OrdersSummary> {
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000)
  const since = new Date(now.getTime() - 15 * 86400_000)

  const [countList, overdueConfirm, overdueShip, labelsToPrint, recentPaid, latest] = await Promise.all([
    Promise.all(STAGES.map(s => prisma.order.count({ where: whereForStage(s) }))),
    prisma.order.count({ where: { ...whereForStage('pending'), paidAt: { lt: hoursAgo(CONFIRM_SLA_HOURS) } } }),
    prisma.order.count({ where: { status: 'PROCESSING', confirmedAt: { lt: hoursAgo(SHIP_SLA_HOURS) } } }),
    prisma.order.count({ where: { ...whereForStage('ready'), labelPrintedAt: null } }),
    prisma.order.findMany({
      where:  { paidAt: { gte: since }, status: { not: 'CANCELLED' } },
      select: { paidAt: true, total: true },
    }),
    prisma.order.findFirst({
      where:   { paidAt: { not: null } },
      orderBy: { paidAt: 'desc' },
      select:  { id: true, orderNumber: true, shippingName: true, total: true, paidAt: true },
    }),
  ])

  const counts = Object.fromEntries(STAGES.map((s, i) => [s, countList[i]])) as Record<Stage, number>

  // 14 Sydney calendar days, oldest first
  const days: string[] = []
  for (let i = 13; i >= 0; i--) days.push(toSydneyDay(new Date(now.getTime() - i * 86400_000)))
  const buckets = new Map(days.map(d => [d, { date: d, orders: 0, revenue: 0 }]))
  for (const o of recentPaid) {
    const b = buckets.get(toSydneyDay(o.paidAt!))
    if (b) { b.orders += 1; b.revenue += Number(o.total) }
  }
  const daily = days.map(d => {
    const b = buckets.get(d)!
    return { ...b, revenue: Math.round(b.revenue * 100) / 100 }
  })
  const sum = (list: typeof daily) => ({
    orders:  list.reduce((n, d) => n + d.orders, 0),
    revenue: Math.round(list.reduce((n, d) => n + d.revenue, 0) * 100) / 100,
  })

  return {
    counts,
    overdueConfirm,
    overdueShip,
    labelsToPrint,
    today: sum(daily.slice(-1)),
    week:  sum(daily.slice(-7)),
    daily,
    latestPaid: latest?.paidAt
      ? { id: latest.id, orderNumber: latest.orderNumber, name: latest.shippingName, total: Number(latest.total), paidAt: latest.paidAt.toISOString() }
      : null,
  }
}
