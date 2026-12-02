import { NextRequest, NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '@/lib/db'
import { requireAdmin } from '@/lib/admin-auth'
import { ACTIONS, auspostTrackingUrl } from '@/lib/orders/stages'
import { orderInclude, serialiseOrder, whereForStage } from '@/lib/orders/server'

export const dynamic = 'force-dynamic'

const Body = z.object({
  action:   z.enum(ACTIONS),
  ids:      z.array(z.string().min(1)).min(1).max(200),
  /** ship / tracking: tracking number per order id (optional for ship) */
  tracking: z.record(z.string(), z.string().max(60)).optional(),
  /** cancel: reason; note: the note text */
  text:     z.string().max(1000).optional(),
})

/**
 * POST /api/admin/orders/action — move orders through the fulfilment flow.
 * Each action only touches orders in a stage it's allowed from; anything else is reported as skipped
 * (e.g. two people clicking Confirm on the same order, or a stale browser tab).
 */
export async function POST(req: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied

  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request', issues: parsed.error.issues }, { status: 400 })
  }
  const { action, ids, tracking = {}, text } = parsed.data
  const now = new Date()
  const inIds = { id: { in: ids } }

  try {
    let updated = 0

    switch (action) {
      case 'confirm': {
        const r = await prisma.order.updateMany({ where: { ...inIds, ...whereForStage('pending') }, data: { confirmedAt: now } })
        updated = r.count
        break
      }
      case 'unconfirm': {
        const r = await prisma.order.updateMany({
          where: { ...inIds, ...whereForStage('ready') },
          data:  { confirmedAt: null, labelPrintedAt: null },
        })
        updated = r.count
        break
      }
      case 'cancel': {
        const rows = await prisma.order.findMany({
          where:  { ...inIds, status: 'PROCESSING' },
          select: { id: true, notes: true },
        })
        const stamp = now.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Australia/Sydney' })
        const line  = `[Cancelled ${stamp}] ${text?.trim() || 'No reason given'}`
        await prisma.$transaction(rows.map(r => prisma.order.update({
          where: { id: r.id },
          data:  { status: 'CANCELLED', notes: r.notes ? `${r.notes}\n${line}` : line },
        })))
        updated = rows.length
        break
      }
      case 'ship': {
        const rows = await prisma.order.findMany({ where: { ...inIds, ...whereForStage('ready') }, select: { id: true, trackingNumber: true } })
        await prisma.$transaction(rows.map(r => {
          const t = tracking[r.id]?.trim()
          const data: Prisma.OrderUpdateInput = { status: 'SHIPPED', shippedAt: now }
          if (t) { data.trackingNumber = t; data.trackingUrl = auspostTrackingUrl(t) }
          return prisma.order.update({ where: { id: r.id }, data })
        }))
        updated = rows.length
        break
      }
      case 'unship': {
        // Undo "Mark shipped" — back to Ready to ship
        const r = await prisma.order.updateMany({
          where: { ...inIds, status: 'SHIPPED' },
          data:  { status: 'PROCESSING', shippedAt: null, confirmedAt: now },
        })
        updated = r.count
        break
      }
      case 'deliver': {
        const r = await prisma.order.updateMany({ where: { ...inIds, status: 'SHIPPED' }, data: { status: 'DELIVERED', deliveredAt: now } })
        updated = r.count
        break
      }
      case 'return': {
        const r = await prisma.order.updateMany({ where: { ...inIds, status: { in: ['SHIPPED', 'DELIVERED'] } }, data: { status: 'RETURNED' } })
        updated = r.count
        break
      }
      case 'tracking': {
        const rows = await prisma.order.findMany({
          where:  { ...inIds, status: { in: ['PROCESSING', 'SHIPPED', 'DELIVERED'] } },
          select: { id: true },
        })
        await prisma.$transaction(rows.map(r => {
          const t = tracking[r.id]?.trim() ?? ''
          return prisma.order.update({
            where: { id: r.id },
            data:  { trackingNumber: t || null, trackingUrl: t ? auspostTrackingUrl(t) : null },
          })
        }))
        updated = rows.length
        break
      }
      case 'note': {
        const r = await prisma.order.updateMany({ where: inIds, data: { notes: text?.trim() || null } })
        updated = r.count
        break
      }
    }

    const orders = await prisma.order.findMany({ where: inIds, include: orderInclude })
    return NextResponse.json({
      ok: true,
      action,
      updated,
      skipped: ids.length - updated,
      orders: orders.map(serialiseOrder),
    })
  } catch (err) {
    console.error('admin order action error:', err)
    return NextResponse.json({ error: 'The update did not save. Try again.' }, { status: 500 })
  }
}
