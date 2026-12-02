import 'server-only'
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import JsBarcode from 'jsbarcode'
import type { AdminOrder } from './stages'

/**
 * Shipping labels and pick lists for /admin/orders.
 *
 * Labels are 100 × 150 mm (4 × 6 in), the standard thermal size Australia Post and most label printers
 * use; they also print fine on A4 at "actual size". Black only, so they stay sharp on thermal printers.
 * Prices are left off the label on purpose (Amazora orders are often gifts).
 */

export interface ShipFrom { name: string; line1: string; line2: string; phone: string }

const MM = 72 / 25.4
const LABEL_W = 100 * MM
const LABEL_H = 150 * MM
const A4_W = 210 * MM
const A4_H = 297 * MM
const INK = rgb(0, 0, 0)
const GREY = rgb(0.35, 0.35, 0.35)

const SYD = 'Australia/Sydney'
const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-AU', { day: '2-digit', month: 'short', year: 'numeric', timeZone: SYD }) : '—'
const fmtStamp = (d: Date) =>
  d.toLocaleString('en-AU', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: SYD })

/** Standard PDF fonts only cover WinAnsi: fold accents and swap anything else so a label never fails to render. */
export function pdfSafe(s: string | null | undefined): string {
  if (!s) return ''
  return s
    .replace(/[‘’‚′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/[–—−]/g, '-')
    .replace(/…/g, '...')
    .replace(/[×]/g, 'x')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E -ÿ]/g, '?')
    .trim()
}

function wrap(text: string, font: PDFFont, size: number, maxW: number, maxLines = 99): string[] {
  const words = pdfSafe(text).split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w
    if (font.widthOfTextAtSize(next, size) <= maxW) { cur = next; continue }
    if (cur) lines.push(cur)
    // single word longer than the line: hard-cut it
    let word = w
    while (font.widthOfTextAtSize(word, size) > maxW && word.length > 1) {
      let cut = word.length - 1
      while (cut > 1 && font.widthOfTextAtSize(word.slice(0, cut), size) > maxW) cut--
      lines.push(word.slice(0, cut)); word = word.slice(cut)
    }
    cur = word
  }
  if (cur) lines.push(cur)
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines)
    let last = kept[maxLines - 1]
    while (last.length > 1 && font.widthOfTextAtSize(`${last}...`, size) > maxW) last = last.slice(0, -1)
    kept[maxLines - 1] = `${last}...`
    return kept
  }
  return lines
}

function code128Modules(value: string): string {
  const out: { encodings?: { data: string }[] } = {}
  JsBarcode(out, value, { format: 'CODE128' })
  return (out.encodings ?? []).map(e => e.data).join('')
}

/** Draws a Code 128 barcode with quiet zones; returns the drawn width. */
function drawBarcode(page: PDFPage, value: string, x: number, y: number, maxW: number, h: number) {
  const bits = code128Modules(value)
  const quiet = 10 // modules each side
  const unit = Math.min(1.6, maxW / (bits.length + quiet * 2))
  const width = bits.length * unit
  const startX = x + (maxW - width) / 2
  let run = 0
  for (let i = 0; i <= bits.length; i++) {
    if (bits[i] === '1') { run++; continue }
    if (run) {
      page.drawRectangle({ x: startX + (i - run) * unit, y, width: run * unit, height: h, color: INK })
      run = 0
    }
  }
  return width
}

interface Fonts { reg: PDFFont; bold: PDFFont }

function rule(page: PDFPage, y: number, x1: number, x2: number, thickness = 0.8) {
  page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness, color: INK })
}

function drawLabel(doc: PDFDocument, f: Fonts, o: AdminOrder, from: ShipFrom, printedAt: Date) {
  const page = doc.addPage([LABEL_W, LABEL_H])
  const M = 4 * MM
  const L = M, R = LABEL_W - M, W = R - L
  let y = LABEL_H - M

  // Outer frame
  page.drawRectangle({ x: M / 2, y: M / 2, width: LABEL_W - M, height: LABEL_H - M, borderColor: INK, borderWidth: 1.2 })

  // Header: brand + delivery service
  const express = o.shippingMethod === 'express'
  y -= 16
  page.drawText('AMAZORA', { x: L + 2, y, size: 15, font: f.bold, color: INK })
  page.drawText('amazora.com.au', { x: L + 2, y: y - 9, size: 6.5, font: f.reg, color: GREY })
  const svc = express ? 'EXPRESS' : 'STANDARD'
  const svcSize = 11
  const svcW = f.bold.widthOfTextAtSize(svc, svcSize) + 14
  page.drawRectangle({ x: R - svcW - 2, y: y - 9, width: svcW, height: 22, color: INK })
  page.drawText(svc, { x: R - svcW + 5, y: y - 2, size: svcSize, font: f.bold, color: rgb(1, 1, 1) })
  y -= 16
  rule(page, y, L, R)

  // Ship to
  y -= 11
  page.drawText('SHIP TO', { x: L + 2, y, size: 7, font: f.bold, color: INK })
  const pc = pdfSafe(o.address.postcode)
  const pcSize = 26
  const pcW = f.bold.widthOfTextAtSize(pc, pcSize)
  page.drawText(pc, { x: R - pcW - 2, y: y - 22, size: pcSize, font: f.bold, color: INK })
  const textW = W - pcW - 12

  y -= 15
  for (const line of wrap(o.name.toUpperCase(), f.bold, 13, textW, 2)) {
    page.drawText(line, { x: L + 2, y, size: 13, font: f.bold, color: INK }); y -= 15
  }
  const addrLines = [o.address.address1, o.address.address2].filter(Boolean)
  for (const a of addrLines) {
    for (const line of wrap(a, f.reg, 10.5, W - 4, 2)) {
      page.drawText(line, { x: L + 2, y, size: 10.5, font: f.reg, color: INK }); y -= 13
    }
  }
  const cityLine = [o.address.city, o.address.state, o.address.postcode].filter(Boolean).join(' ').toUpperCase()
  for (const line of wrap(cityLine, f.bold, 12, W - 4, 2)) {
    page.drawText(line, { x: L + 2, y, size: 12, font: f.bold, color: INK }); y -= 14
  }
  page.drawText('AUSTRALIA', { x: L + 2, y, size: 8, font: f.reg, color: INK }); y -= 13
  if (o.phone) {
    page.drawText('Ph:', { x: L + 2, y, size: 10, font: f.reg, color: INK })
    page.drawText(pdfSafe(o.phone), { x: L + 20, y, size: 11, font: f.bold, color: INK })
    y -= 13
  }
  y -= 2
  rule(page, y, L, R)

  // Barcode (order number)
  const bcH = 52
  y -= 8 + bcH
  drawBarcode(page, o.orderNumber, L, y, W, bcH)
  y -= 13
  const on = o.orderNumber
  page.drawText(on, { x: L + (W - f.bold.widthOfTextAtSize(on, 12)) / 2, y, size: 12, font: f.bold, color: INK })
  y -= 8
  rule(page, y, L, R)

  // Order facts
  y -= 11
  const facts: [string, string][] = [
    ['Order date', fmtDate(o.paidAt ?? o.createdAt)],
    ['Items', String(o.itemCount)],
    ['Service', express ? 'Express 2-3 days' : 'Standard 5-8 days'],
  ]
  const colW = W / facts.length
  facts.forEach(([k, v], i) => {
    page.drawText(k, { x: L + 2 + i * colW, y, size: 6.5, font: f.reg, color: GREY })
    page.drawText(pdfSafe(v), { x: L + 2 + i * colW, y: y - 10, size: 9, font: f.bold, color: INK })
  })
  y -= 16
  rule(page, y, L, R, 0.5)

  // Contents
  y -= 10
  page.drawText('CONTENTS', { x: L + 2, y, size: 7, font: f.bold, color: INK })
  y -= 11
  const fromBlockTop = M + 58
  const maxItemLines = Math.max(1, Math.floor((y - fromBlockTop) / 10.5))
  const items = o.items
  const shown = items.length > maxItemLines ? maxItemLines - 1 : items.length
  for (const it of items.slice(0, shown)) {
    const qty = `${it.qty} x`
    page.drawText(qty, { x: L + 2, y, size: 8.5, font: f.bold, color: INK })
    const label = [it.name, it.variant].filter(Boolean).join(' - ')
    const [line] = wrap(label, f.reg, 8.5, W - 24, 1)
    page.drawText(line ?? '', { x: L + 22, y, size: 8.5, font: f.reg, color: INK })
    y -= 10.5
  }
  if (items.length > shown) {
    const rest = items.slice(shown).reduce((n, i) => n + i.qty, 0)
    page.drawText(`+ ${rest} more item${rest === 1 ? '' : 's'} (see pick list)`, { x: L + 2, y, size: 8, font: f.reg, color: GREY })
  }

  // From (bottom)
  let fy = fromBlockTop
  rule(page, fy, L, R)
  fy -= 10
  page.drawText('FROM', { x: L + 2, y: fy, size: 7, font: f.bold, color: INK })
  page.drawText('If undeliverable, return to sender', { x: R - f.reg.widthOfTextAtSize('If undeliverable, return to sender', 6) - 2, y: fy, size: 6, font: f.reg, color: GREY })
  fy -= 10
  const fromLines = [from.name, from.line1, from.line2, from.phone ? `Ph: ${from.phone}` : ''].filter(Boolean)
  for (const [i, line] of fromLines.slice(0, 4).entries()) {
    page.drawText(wrap(line, i === 0 ? f.bold : f.reg, 8, W - 4, 1)[0] ?? '', { x: L + 2, y: fy, size: 8, font: i === 0 ? f.bold : f.reg, color: INK })
    fy -= 9.5
  }
  page.drawText(`Printed ${fmtStamp(printedAt)}`, { x: R - f.reg.widthOfTextAtSize(`Printed ${fmtStamp(printedAt)}`, 5.5) - 2, y: M + 3, size: 5.5, font: f.reg, color: GREY })
}

export async function buildLabelsPdf(orders: AdminOrder[], from: ShipFrom): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle(orders.length === 1 ? `Amazora label ${orders[0].orderNumber}` : `Amazora labels (${orders.length})`)
  doc.setAuthor('Amazora')
  doc.setCreator('amazora.com.au/admin/orders')
  const f = { reg: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold) }
  const now = new Date()
  for (const o of orders) drawLabel(doc, f, o, from, now)
  return doc.save()
}

/** A4 pick list: every product to pull from stock across the selected orders, then the order-by-order packing list. */
export async function buildPicklistPdf(orders: AdminOrder[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle(`Amazora pick list (${orders.length} orders)`)
  doc.setAuthor('Amazora')
  const f = { reg: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold) }
  const M = 16 * MM
  let page = doc.addPage([A4_W, A4_H])
  let y = A4_H - M
  let pageNo = 1
  const footer = () => page.drawText(`Page ${pageNo}`, { x: A4_W - M - 30, y: M / 2, size: 8, font: f.reg, color: GREY })
  const need = (h: number) => {
    if (y - h < M) { footer(); page = doc.addPage([A4_W, A4_H]); pageNo++; y = A4_H - M }
  }

  page.drawText('Pick list', { x: M, y: y - 18, size: 20, font: f.bold, color: INK })
  page.drawText(`${orders.length} order${orders.length === 1 ? '' : 's'} - printed ${fmtStamp(new Date())}`, { x: M, y: y - 34, size: 9, font: f.reg, color: GREY })
  y -= 54

  // Aggregate
  const agg = new Map<string, { name: string; sku: string; qty: number; orders: Set<string> }>()
  for (const o of orders) for (const it of o.items) {
    const key = `${it.productId}|${it.variant ?? ''}`
    const row = agg.get(key) ?? { name: [it.name, it.variant].filter(Boolean).join(' - '), sku: it.sku ?? '', qty: 0, orders: new Set<string>() }
    row.qty += it.qty; row.orders.add(o.orderNumber); agg.set(key, row)
  }
  const rows = [...agg.values()].sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name))
  const X = { tick: M, qty: M + 22, name: M + 60, sku: A4_W - M - 150, ord: A4_W - M - 40 }

  const header = () => {
    page.drawText('Qty', { x: X.qty, y, size: 8, font: f.bold, color: GREY })
    page.drawText('Product', { x: X.name, y, size: 8, font: f.bold, color: GREY })
    page.drawText('SKU', { x: X.sku, y, size: 8, font: f.bold, color: GREY })
    page.drawText('Orders', { x: X.ord, y, size: 8, font: f.bold, color: GREY })
    y -= 6; rule(page, y, M, A4_W - M, 0.6); y -= 14
  }
  header()
  for (const r of rows) {
    const lines = wrap(r.name, f.reg, 10, X.sku - X.name - 10, 3)
    need(lines.length * 13 + 8)
    page.drawRectangle({ x: X.tick, y: y - 2, width: 10, height: 10, borderColor: INK, borderWidth: 0.8 })
    page.drawText(String(r.qty), { x: X.qty, y, size: 12, font: f.bold, color: INK })
    lines.forEach((l, i) => page.drawText(l, { x: X.name, y: y - i * 13, size: 10, font: f.reg, color: INK }))
    page.drawText(wrap(r.sku, f.reg, 8.5, X.ord - X.sku - 8, 1)[0] ?? '', { x: X.sku, y, size: 8.5, font: f.reg, color: GREY })
    page.drawText(String(r.orders.size), { x: X.ord, y, size: 10, font: f.reg, color: INK })
    y -= lines.length * 13 + 6
    rule(page, y + 2, M, A4_W - M, 0.3)
    y -= 8
  }
  const totalUnits = rows.reduce((n, r) => n + r.qty, 0)
  need(30)
  page.drawText(`${totalUnits} unit${totalUnits === 1 ? '' : 's'} across ${rows.length} product${rows.length === 1 ? '' : 's'}`, { x: M, y, size: 10, font: f.bold, color: INK })
  y -= 34

  // Packing list per order
  need(40)
  page.drawText('Packing list by order', { x: M, y, size: 14, font: f.bold, color: INK })
  y -= 22
  for (const o of orders) {
    need(30 + o.items.length * 12)
    page.drawRectangle({ x: M, y: y - 2, width: 10, height: 10, borderColor: INK, borderWidth: 0.8 })
    page.drawText(o.orderNumber, { x: M + 18, y, size: 10.5, font: f.bold, color: INK })
    const who = `${pdfSafe(o.name)} - ${pdfSafe(o.address.city)} ${pdfSafe(o.address.state)} ${pdfSafe(o.address.postcode)} - ${o.shippingMethod === 'express' ? 'EXPRESS' : 'Standard'}`
    page.drawText(wrap(who, f.reg, 9, A4_W - 2 * M - 130, 1)[0] ?? '', { x: M + 130, y, size: 9, font: f.reg, color: GREY })
    y -= 14
    for (const it of o.items) {
      const t = `${it.qty} x  ${[it.name, it.variant].filter(Boolean).join(' - ')}`
      page.drawText(wrap(t, f.reg, 9.5, A4_W - 2 * M - 30, 1)[0] ?? '', { x: M + 18, y, size: 9.5, font: f.reg, color: INK })
      y -= 12
    }
    y -= 4; rule(page, y, M, A4_W - M, 0.3); y -= 12
  }
  footer()
  return doc.save()
}
