import { NextRequest, NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { requireAdmin } from '@/lib/admin-auth'
import { STAGES, type OrdersResponse, type Stage } from '@/lib/orders/stages'
import { getSummary, orderInclude, searchWhere, serialiseOrder, whereForStage } from '@/lib/orders/server'

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 50

/** GET /api/admin/orders?stage=pending&q=&method=standard|express&sort=oldest|newest&page=1 */
export async function GET(req: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied

  const sp = req.nextUrl.searchParams
  const stage = (STAGES as readonly string[]).includes(sp.get('stage') ?? '') ? (sp.get('stage') as Stage) : 'pending'
  const q = (sp.get('q') ?? '').slice(0, 80)
  const method = sp.get('method')
  const page = Math.max(1, Number(sp.get('page')) || 1)
  // Work queues (pending / ready) default to oldest first so nothing waits too long
  const sort = sp.get('sort') ?? (stage === 'pending' || stage === 'ready' ? 'oldest' : 'newest')

  const where: Prisma.OrderWhereInput = {
    AND: [
      whereForStage(stage),
      searchWhere(q),
      method === 'standard' || method === 'express' ? { shippingMethod: method } : {},
    ],
  }
  const timeField: keyof Prisma.OrderOrderByWithRelationInput =
    stage === 'pending' ? 'paidAt' : stage === 'ready' ? 'confirmedAt' : stage === 'shipped' ? 'shippedAt'
      : stage === 'delivered' ? 'deliveredAt' : 'createdAt'

  try {
    const [rows, total, summary] = await Promise.all([
      prisma.order.findMany({
        where,
        include: orderInclude,
        orderBy: [{ [timeField]: sort === 'oldest' ? 'asc' : 'desc' }, { createdAt: sort === 'oldest' ? 'asc' : 'desc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.order.count({ where }),
      getSummary(),
    ])

    const body: OrdersResponse = {
      orders: rows.map(serialiseOrder),
      total,
      page,
      pageSize: PAGE_SIZE,
      summary,
      serverTime: new Date().toISOString(),
    }
    return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('admin orders list error:', err)
    return NextResponse.json({ error: 'Could not load orders. Check the database connection and try again.' }, { status: 500 })
  }
}
