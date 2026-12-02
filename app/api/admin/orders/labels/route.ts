import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/db'
import { requireAdmin } from '@/lib/admin-auth'
import { orderInclude, serialiseOrder } from '@/lib/orders/server'
import { buildLabelsPdf, buildPicklistPdf } from '@/lib/orders/label-pdf'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const Body = z.object({
  ids:  z.array(z.string().min(1)).min(1).max(200),
  kind: z.enum(['labels', 'picklist']).default('labels'),
  from: z.object({
    name:  z.string().max(80).default('Amazora'),
    line1: z.string().max(120).default(''),
    line2: z.string().max(120).default(''),
    phone: z.string().max(30).default(''),
  }).default({ name: 'Amazora', line1: '', line2: '', phone: '' }),
})

/**
 * POST /api/admin/orders/labels — returns a PDF.
 * Labels only for confirmed orders (Ready to ship, Shipped, Delivered); the first download stamps labelPrintedAt.
 * Order ids travel in the POST body, never in the URL.
 */
export async function POST(req: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied

  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  const { ids, kind, from } = parsed.data

  const rows = await prisma.order.findMany({
    where: {
      id: { in: ids },
      OR: [
        { status: 'PROCESSING', confirmedAt: { not: null } },
        { status: { in: ['SHIPPED', 'DELIVERED'] } },
      ],
    },
    include: orderInclude,
  })
  if (!rows.length) {
    return NextResponse.json({ error: 'Confirm the order first. Labels are available once an order is Ready to ship.' }, { status: 409 })
  }
  // Keep the order the user selected them in
  const pos = new Map(ids.map((id, i) => [id, i]))
  const orders = rows.map(serialiseOrder).sort((a, b) => (pos.get(a.id) ?? 0) - (pos.get(b.id) ?? 0))

  try {
    const bytes = kind === 'picklist' ? await buildPicklistPdf(orders) : await buildLabelsPdf(orders, from)

    if (kind === 'labels') {
      await prisma.order.updateMany({ where: { id: { in: orders.map(o => o.id) }, labelPrintedAt: null }, data: { labelPrintedAt: new Date() } })
    }

    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')
    const name = kind === 'picklist'
      ? `amazora-picklist-${stamp}.pdf`
      : orders.length === 1 ? `amazora-label-${orders[0].orderNumber}.pdf` : `amazora-labels-${orders.length}-${stamp}.pdf`

    return new NextResponse(Buffer.from(bytes), {
      headers: {
        'Content-Type':        'application/pdf',
        'Content-Disposition': `attachment; filename="${name}"`,
        'Cache-Control':       'no-store',
        'X-Orders-Included':   String(orders.length),
        'X-Orders-Skipped':    String(ids.length - orders.length),
      },
    })
  } catch (err) {
    console.error('label pdf error:', err)
    return NextResponse.json({ error: 'Could not build the PDF. Try again, or download fewer orders at once.' }, { status: 500 })
  }
}
