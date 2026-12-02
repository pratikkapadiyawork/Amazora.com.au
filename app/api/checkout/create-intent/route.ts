import { NextResponse } from 'next/server'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { stripe } from '@/lib/stripe'
import { prisma } from '@/lib/db'
import { generateOrderNumber } from '@/lib/constants'
import { priceCartFromDatabase } from '@/lib/checkout-pricing'

const text = (max: number) => z.string().trim().max(max)
const Body = z.object({
  items: z.array(z.object({
    productId: z.string().min(1).max(64),
    qty:       z.coerce.number().int().min(1).max(99),
    variant:   z.string().max(120).optional().nullable().transform(v => v ?? undefined),
  })).min(1).max(50),
  form: z.object({
    email:     z.string().trim().email().max(254),
    firstName: text(80).min(1),
    lastName:  text(80).min(1),
    phone:     text(30).optional().nullable(),
    address1:  text(200).min(1),
    address2:  text(200).optional().nullable(),
    city:      text(80).min(1),
    state:     text(40).min(1),
    postcode:  z.string().trim().regex(/^\d{4}$/, 'Enter a 4-digit Australian postcode'),
  }).passthrough(),
  shipping: z.string().max(20).optional(),
  coupon:   z.string().max(40).optional().nullable(),
})

export async function POST(req: Request) {
  try {
    const parsed = Body.safeParse(await req.json().catch(() => null))
    if (!parsed.success) {
      const first = parsed.error.issues[0]
      const msg = first?.path[0] === 'items' ? 'Your cart could not be read. Refresh the page and try again.'
        : first?.message && first.path.includes('postcode') ? first.message
        : 'Please complete all delivery fields'
      return NextResponse.json({ error: msg }, { status: 400 })
    }
    const { items, form, shipping, coupon } = parsed.data

    const priced = await priceCartFromDatabase(items, shipping ?? 'standard', coupon, form.email)
    if (!priced.ok) {
      return NextResponse.json({ error: priced.error }, { status: 400 })
    }

    const { lines, subtotal, discount, shippingCost, tax, total, couponCode, shippingMethod } = priced.order

    // Retry on the rare duplicate order number instead of failing the checkout
    const createOrder = (orderNumber: string) => prisma.order.create({
      data: {
        orderNumber,
        email:         form.email,
        status:        'PENDING',
        shippingName:  `${form.firstName} ${form.lastName}`.trim(),
        shippingPhone: form.phone || null,
        shippingAddr: {
          address1: form.address1,
          address2: form.address2 || '',
          city:     form.city,
          state:    form.state,
          postcode: form.postcode,
        },
        shippingMethod,
        subtotal,
        shippingCost,
        discount,
        tax,
        total,
        couponCode,
        items: {
          create: lines.map(item => ({
            productId: item.productId,
            name:      item.name,
            image:     item.image,
            price:     item.price,
            qty:       item.qty,
            variant:   item.variant ?? null,
          })),
        },
      },
    })
    let order: Awaited<ReturnType<typeof createOrder>> | null = null
    for (let attempt = 0; attempt < 5 && !order; attempt++) {
      try {
        order = await createOrder(generateOrderNumber())
      } catch (e) {
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e
      }
    }
    if (!order) throw new Error('Could not allocate an order number')

    const amountCents = Math.round(total * 100)

    const paymentIntent = await stripe.paymentIntents.create({
      amount:        amountCents,
      currency:      'aud',
      receipt_email: form.email,
      metadata: {
        orderId:        order.id,
        orderNumber:    order.orderNumber,
        email:          form.email,
        name:           `${form.firstName} ${form.lastName}`.trim(),
        shippingMethod,
        subtotal:       String(subtotal),
        discount:       String(discount),
        shipping:       String(shippingCost),
        tax:            String(tax.toFixed(2)),
      },
      automatic_payment_methods: { enabled: true },
      // owner removed these options (1 Dec 2026); keeps them out even if enabled in the Stripe dashboard
      excluded_payment_method_types: ['klarna', 'zip'],
    })

    await prisma.order.update({
      where: { id: order.id },
      data:  { stripePaymentId: paymentIntent.id },
    })

    return NextResponse.json({
      clientSecret: paymentIntent.client_secret,
      orderId:      order.id,
      total,
    })
  } catch (err: unknown) {
    console.error('create-intent error:', err)
    return NextResponse.json({ error: 'We could not start the payment. Please try again in a moment.' }, { status: 500 })
  }
}
