import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/db'
import { stripe } from '@/lib/stripe'
import { requireAdmin } from '@/lib/admin-auth'

export const dynamic = 'force-dynamic'

const Body = z.object({ ids: z.array(z.string()).max(50).optional() })

/**
 * POST /api/admin/orders/reconcile — "Check payments with Stripe".
 * Safety net for a missed or delayed Stripe webhook: looks up unpaid checkouts from the last 7 days
 * (or the given ids) and moves any whose PaymentIntent has succeeded into Pending, exactly as the
 * webhook would. Read-only on Stripe's side.
 */
export async function POST(req: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied

  const parsed = Body.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  const { ids } = parsed.data

  const candidates = await prisma.order.findMany({
    where: {
      status: 'PENDING',
      paidAt: null,
      stripePaymentId: { not: null },
      ...(ids?.length ? { id: { in: ids } } : { createdAt: { gte: new Date(Date.now() - 7 * 86400_000) } }),
    },
    select:  { id: true, orderNumber: true, stripePaymentId: true },
    orderBy: { createdAt: 'desc' },
    take:    50,
  })

  const nowPaid: string[] = []
  const errors: string[] = []
  for (const o of candidates) {
    try {
      const pi = await stripe.paymentIntents.retrieve(o.stripePaymentId!)
      if (pi.status === 'succeeded') {
        const r = await prisma.order.updateMany({
          where: { id: o.id, status: 'PENDING' },
          data:  {
            status: 'PROCESSING', paymentMethod: 'stripe',
            paidAt: new Date((pi.created ?? Math.floor(Date.now() / 1000)) * 1000),
          },
        })
        if (r.count) nowPaid.push(o.orderNumber)
      }
    } catch (err) {
      console.error('reconcile error', o.orderNumber, err)
      errors.push(o.orderNumber)
    }
  }

  return NextResponse.json({ ok: true, checked: candidates.length, nowPaid, errors })
}
