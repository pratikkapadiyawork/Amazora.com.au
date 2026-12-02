import { prisma } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { priceCartFromDatabase } from '@/lib/checkout-pricing'
import { FIRST_ORDER_MESSAGE, hasPaidOrder, isFirstOrderCoupon } from '@/lib/coupons'

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ valid: false, message: 'Invalid request' }, { status: 400 })
  }
  const { code, items, shipping, email } = body as Record<string, unknown> as {
    code?: unknown; items?: { productId: string; qty: number; variant?: string }[]; shipping?: string; email?: unknown
  }
  if (typeof code !== 'string' || code.length > 40) {
    return NextResponse.json({ valid: false, message: 'No coupon code provided' })
  }


  const priced = await priceCartFromDatabase(
    items ?? [],
    shipping ?? 'standard',
  )
  if (!priced.ok) {
    return NextResponse.json({ valid: false, message: priced.error })
  }

  const subtotal = priced.order.subtotal

  const coupon = await prisma.coupon.findUnique({
    where: { code: code.trim().toUpperCase() },
  })

  if (!coupon || !coupon.isActive) {
    return NextResponse.json({ valid: false, message: 'Invalid coupon code' })
  }

  if (coupon.expiresAt && coupon.expiresAt < new Date()) {
    return NextResponse.json({ valid: false, message: 'This coupon has expired' })
  }

  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    return NextResponse.json({ valid: false, message: 'This coupon has reached its usage limit' })
  }

  if (isFirstOrderCoupon(coupon.code) && typeof email === 'string' && email.trim() && await hasPaidOrder(email as string)) {
    return NextResponse.json({ valid: false, message: FIRST_ORDER_MESSAGE })
  }

  const minOrder = coupon.minOrder ? Number(coupon.minOrder) : null
  if (minOrder !== null && subtotal < minOrder) {
    return NextResponse.json({
      valid:   false,
      message: `Minimum order of A$${minOrder.toFixed(2)} required for this coupon`,
    })
  }

  const value    = Number(coupon.value)
  const discount =
    coupon.type === 'PERCENTAGE'
      ? subtotal * (value / 100)
      : Math.min(value, subtotal)

  // the cart stores a percentage for 'pct' coupons and dollars for 'fixed' ones; `amount` is the saving now
  return NextResponse.json({
    valid:    true,
    discount: coupon.type === 'PERCENTAGE' ? value : Math.round(discount * 100) / 100,
    amount:   Math.round(discount * 100) / 100,
    type:     coupon.type === 'PERCENTAGE' ? 'pct' : 'fixed',
    note:     isFirstOrderCoupon(coupon.code) ? 'First order only — checked against your email at payment.' : undefined,
  })
}
