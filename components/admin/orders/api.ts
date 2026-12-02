'use client'

import type { AdminOrder, OrderAction, OrdersResponse, Stage } from '@/lib/orders/stages'

export interface ListParams { stage: Stage; q: string; method: 'all' | 'standard' | 'express'; sort: 'oldest' | 'newest' | 'default'; page: number }

async function readError(res: Response) {
  const body = await res.json().catch(() => null) as { error?: string } | null
  if (res.status === 401) {
    // signed out (expired, or password changed): back to the login page, then return here
    // full reload on purpose: drop all cached order data from the old session
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/admin/login?next=${encodeURIComponent(window.location.pathname)}`)
    return 'Your session ended. Sign in again to continue.'
  }
  return body?.error ?? `Request failed (${res.status})`
}

export async function fetchOrders(p: ListParams, signal?: AbortSignal): Promise<OrdersResponse> {
  const sp = new URLSearchParams({ stage: p.stage, page: String(p.page) })
  if (p.q.trim()) sp.set('q', p.q.trim())
  if (p.method !== 'all') sp.set('method', p.method)
  if (p.sort !== 'default') sp.set('sort', p.sort)
  const res = await fetch(`/api/admin/orders?${sp}`, { cache: 'no-store', signal })
  if (!res.ok) throw new Error(await readError(res))
  return res.json()
}

export interface ActionResult { ok: true; updated: number; skipped: number; orders: AdminOrder[] }

export async function runAction(action: OrderAction, ids: string[], extra: { tracking?: Record<string, string>; text?: string } = {}): Promise<ActionResult> {
  const res = await fetch('/api/admin/orders/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ids, ...extra }),
  })
  if (!res.ok) throw new Error(await readError(res))
  return res.json()
}

export async function signOut() {
  await fetch('/api/admin/logout', { method: 'POST' }).catch(() => null)
  // full reload on purpose: nothing from the signed-in session stays in memory
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign('/admin/login')
}

export async function reconcilePayments(): Promise<{ checked: number; nowPaid: string[]; errors: string[] }> {
  const res = await fetch('/api/admin/orders/reconcile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
  if (!res.ok) throw new Error(await readError(res))
  return res.json()
}

export interface ShipFrom { name: string; line1: string; line2: string; phone: string }
export const SHIP_FROM_KEY = 'amazora-admin-ship-from'
export const DEFAULT_SHIP_FROM: ShipFrom = { name: 'Amazora', line1: '', line2: '', phone: '' }

export function loadShipFrom(): ShipFrom | null {
  try {
    const raw = localStorage.getItem(SHIP_FROM_KEY)
    return raw ? { ...DEFAULT_SHIP_FROM, ...JSON.parse(raw) } : null
  } catch { return null }
}
export function saveShipFrom(v: ShipFrom) {
  try { localStorage.setItem(SHIP_FROM_KEY, JSON.stringify(v)) } catch { /* private mode: used for this session only */ }
}

/** Downloads labels or a pick list as a PDF file. Returns how many orders were included. */
export async function downloadPdf(kind: 'labels' | 'picklist', ids: string[], from: ShipFrom): Promise<{ included: number; skipped: number }> {
  const res = await fetch('/api/admin/orders/labels', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, kind, from }),
  })
  if (!res.ok) throw new Error(await readError(res))
  const blob = await res.blob()
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? `amazora-${kind}.pdf`
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
  return { included: Number(res.headers.get('X-Orders-Included') ?? ids.length), skipped: Number(res.headers.get('X-Orders-Skipped') ?? 0) }
}

const csvCell = (v: unknown) => {
  let s = v == null ? '' : String(v)
  // stop spreadsheet formula injection from customer-entered text
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function exportCsv(orders: AdminOrder[], stage: Stage) {
  const head = ['Order number', 'Stage', 'Paid at', 'Customer', 'Phone', 'Email', 'Address 1', 'Address 2', 'City', 'State', 'Postcode',
    'Delivery', 'Items', 'Products', 'Subtotal', 'Shipping', 'Discount', 'Total', 'Coupon', 'Tracking', 'Confirmed at', 'Shipped at', 'Delivered at']
  const rows = orders.map(o => [
    o.orderNumber, o.stage, o.paidAt ?? '', o.name, o.phone ?? '', o.email, o.address.address1, o.address.address2, o.address.city,
    o.address.state, o.address.postcode, o.shippingMethod, o.itemCount, o.items.map(i => `${i.qty} x ${i.name}`).join('; '),
    o.subtotal.toFixed(2), o.shippingCost.toFixed(2), o.discount.toFixed(2), o.total.toFixed(2), o.couponCode ?? '', o.trackingNumber ?? '',
    o.confirmedAt ?? '', o.shippedAt ?? '', o.deliveredAt ?? '',
  ])
  const csv = [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `amazora-orders-${stage}-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
