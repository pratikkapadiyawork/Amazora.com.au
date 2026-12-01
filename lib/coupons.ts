import { prisma } from '@/lib/db'

import { WELCOME_COUPON } from '@/lib/coupons-public'

/** Welcome coupon: 10% off a customer's first order (created by scripts/sync-catalog.ts on deploy). */
export { WELCOME_COUPON }

/** Coupons that only work when the email has never completed (paid) an order. */
export const FIRST_ORDER_COUPONS = new Set<string>([WELCOME_COUPON.code])

export function isFirstOrderCoupon(code: string) {
  return FIRST_ORDER_COUPONS.has(code.trim().toUpperCase())
}

/** true if this email already has a paid order (abandoned/unpaid checkouts don't count) */
export async function hasPaidOrder(email: string) {
  const n = await prisma.order.count({
    where: { email: { equals: email.trim(), mode: 'insensitive' }, paidAt: { not: null } },
  })
  return n > 0
}

export const FIRST_ORDER_MESSAGE = `${WELCOME_COUPON.code} is for first orders only, and this email already has an order with us.`
