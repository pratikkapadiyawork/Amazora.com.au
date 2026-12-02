import { headers }      from 'next/headers'
import { NextResponse }  from 'next/server'
import Stripe            from 'stripe'
import { prisma }        from '@/lib/db'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2026-04-22.dahlia',
})

export async function POST(req: Request) {
  const body   = await req.text()
  const sig    = (await headers()).get('stripe-signature') ?? ''
  const secret = process.env.STRIPE_WEBHOOK_SECRET!

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(body, sig, secret)
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error'
    return NextResponse.json({ error: `Webhook error: ${msg}` }, { status: 400 })
  }

  // Stripe can deliver events more than once and out of order, so each update only applies to an
  // order that is still waiting for payment. Without this, a redelivered "succeeded" event would pull a
  // shipped order back to processing, and a late "failed" event could cancel an order that was paid.
  if (event.type === 'payment_intent.succeeded') {
    const pi = event.data.object as Stripe.PaymentIntent
    const orderId = pi.metadata?.orderId

    if (orderId) {
      try {
        const order = await prisma.order.findUnique({ where: { id: orderId }, select: { total: true, stripePaymentId: true } })
        if (order && order.stripePaymentId && order.stripePaymentId !== pi.id) {
          console.error(`Webhook: PaymentIntent ${pi.id} does not match order ${orderId} (${order.stripePaymentId}); ignored`)
        } else if (order && Math.round(Number(order.total) * 100) !== pi.amount_received) {
          console.error(`Webhook: amount mismatch for order ${orderId}: expected ${Number(order.total) * 100}, received ${pi.amount_received}`)
        }
        if (order && (!order.stripePaymentId || order.stripePaymentId === pi.id)) {
          await prisma.order.updateMany({
            where: { id: orderId, paidAt: null, status: { in: ['PENDING', 'CANCELLED'] } },
            data:  {
              status:          'PROCESSING',
              stripePaymentId: pi.id,
              paymentMethod:   'stripe',
              paidAt:          new Date(),
            },
          })
        }
      } catch (e) {
        console.error('Failed to update order from webhook:', e)
        // 500 makes Stripe retry later instead of dropping a paid order
        return NextResponse.json({ error: 'Order update failed' }, { status: 500 })
      }
    }
  }

  if (event.type === 'payment_intent.payment_failed' && event.data.object) {
    const pi = event.data.object as Stripe.PaymentIntent
    const orderId = pi.metadata?.orderId
    if (orderId) {
      await prisma.order.updateMany({
        where: { id: orderId, status: 'PENDING', paidAt: null },
        data:  { status: 'CANCELLED' },
      }).catch(() => null)
    }
  }

  return NextResponse.json({ received: true })
}
