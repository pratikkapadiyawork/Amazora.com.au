'use client'

import { useEffect, useState } from 'react'
import { Check, Copy, ExternalLink, Mail, Phone, Printer, X } from 'lucide-react'
import { formatAud, type AdminOrder, type OrderAction } from '@/lib/orders/stages'
import { MethodBadge, StageBadge, fullTime, relTime } from './parts'
import { btn, field } from './dialogs'

export interface DrawerHandlers {
  act: (action: OrderAction, orders: AdminOrder[], extra?: { tracking?: Record<string, string>; text?: string }) => Promise<boolean>
  labels: (orders: AdminOrder[]) => void
  cancel: (orders: AdminOrder[]) => void
  ship: (orders: AdminOrder[]) => void
}

function Step({ label, at, done, bad, now }: { label: string; at: string | null; done: boolean; bad?: boolean; now: number }) {
  return (
    <li className="relative flex gap-3 pb-4 last:pb-0">
      <span aria-hidden className={`relative z-10 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
        bad ? 'border-[#B3261E] bg-[#B3261E] text-white' : done ? 'border-black bg-black text-white' : 'border-[#C9CAD0] bg-[#fff]'}`}>
        {done && (bad ? <X size={12} strokeWidth={3} /> : <Check size={12} strokeWidth={3} />)}
      </span>
      <div className="min-w-0">
        <div className={`text-[14px] ${done ? 'font-semibold text-[#1F1F22]' : 'text-[#8A8B91]'}`}>{label}</div>
        {at && <div className="text-[12px] text-[#6B6C72]" title={fullTime(at)}>{fullTime(at)} · {relTime(at, now)}</div>}
      </div>
    </li>
  )
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false)
  return (
    <button type="button" className={btn.ghost} aria-label={label}
      onClick={async () => {
        try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500) } catch { /* clipboard blocked */ }
      }}>
      {done ? <Check size={14} /> : <Copy size={14} />}{done ? 'Copied' : 'Copy'}
    </button>
  )
}

export function OrderDrawer({ order: o, now, onClose, h, busy }: {
  order: AdminOrder; now: number; onClose: () => void; h: DrawerHandlers; busy: boolean
}) {
  const [tracking, setTracking] = useState(o.trackingNumber ?? '')
  const [notes, setNotes] = useState(o.notes ?? '')
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[role="dialog"][aria-modal="true"]')) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const addressText = [o.name, o.address.address1, o.address.address2, `${o.address.city} ${o.address.state} ${o.address.postcode}`, 'Australia', o.phone ? `Ph ${o.phone}` : '']
    .filter(Boolean).join('\n')
  const canTrack = ['ready', 'shipped', 'delivered'].includes(o.stage)
  const ended = o.stage === 'cancelled' || o.stage === 'returned'

  return (
    <div className="fixed inset-0 z-[250] flex justify-end bg-black/35" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <aside role="dialog" aria-label={`Order ${o.orderNumber}`}
        className="flex h-full w-full flex-col bg-[#fff] text-[#1F1F22] shadow-2xl sm:max-w-[30rem]">
        <header className="flex items-start justify-between gap-3 border-b border-[#ECEDF0] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[18px] font-bold tabular-nums text-[#1F1F22]" style={{ fontFamily: 'var(--font-jakarta)' }}>{o.orderNumber}</h2>
              <StageBadge stage={o.stage} />
              <MethodBadge method={o.shippingMethod} />
            </div>
            <div className="mt-0.5 text-[13px] text-[#6B6C72]">{o.itemCount} item{o.itemCount === 1 ? '' : 's'} · {formatAud(o.total)}</div>
          </div>
          <button type="button" onClick={onClose} className={btn.ghost} aria-label="Close order"><X size={20} /></button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* Progress */}
          <section aria-label="Progress">
            <ol className="relative before:absolute before:left-[9px] before:top-2 before:bottom-2 before:w-px before:bg-[#E3E4E8]">
              <Step label="Order placed" at={o.createdAt} done now={now} />
              <Step label={o.paidAt ? 'Paid' : 'Payment not completed'} at={o.paidAt} done={!!o.paidAt} bad={o.stage === 'unpaid' && o.status === 'CANCELLED'} now={now} />
              {o.stage !== 'unpaid' && <>
                <Step label="Confirmed by you" at={o.confirmedAt} done={!!o.confirmedAt || !!o.shippedAt} now={now} />
                <Step label="Label downloaded" at={o.labelPrintedAt} done={!!o.labelPrintedAt} now={now} />
                <Step label="Shipped" at={o.shippedAt} done={!!o.shippedAt} now={now} />
                <Step label="Delivered" at={o.deliveredAt} done={!!o.deliveredAt} now={now} />
                {ended && <Step label={o.stage === 'cancelled' ? 'Cancelled' : 'Returned'} at={o.updatedAt} done bad now={now} />}
              </>}
            </ol>
          </section>

          {/* Customer */}
          <section aria-label="Ship to" className="rounded-xl border border-[#E3E4E8] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-bold text-[#6B6C72]" style={{ fontFamily: 'var(--font-jakarta)' }}>Ship to</h3>
              <CopyButton text={addressText} label="Copy address" />
            </div>
            <address className="mt-1 not-italic text-[14px] leading-relaxed">
              <div className="text-[15px] font-semibold">{o.name}</div>
              <div>{o.address.address1}</div>
              {o.address.address2 && <div>{o.address.address2}</div>}
              <div className="font-semibold">{o.address.city} {o.address.state} {o.address.postcode}</div>
            </address>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
              {o.phone
                ? <a className="inline-flex items-center gap-1.5 font-semibold text-[#1C4A9E] hover:underline" href={`tel:${o.phone.replace(/[^\d+]/g, '')}`}><Phone size={14} aria-hidden />{o.phone}</a>
                : <span className="text-[#8A8B91]">No phone given</span>}
              <a className="inline-flex min-w-0 items-center gap-1.5 text-[#1C4A9E] hover:underline" href={`mailto:${o.email}?subject=${encodeURIComponent(`Your Amazora order ${o.orderNumber}`)}`}>
                <Mail size={14} aria-hidden /><span className="truncate">{o.email}</span>
              </a>
            </div>
          </section>

          {/* Items */}
          <section aria-label="Items">
            <h3 className="mb-2 text-[13px] font-bold text-[#6B6C72]" style={{ fontFamily: 'var(--font-jakarta)' }}>Items</h3>
            <ul className="divide-y divide-[#ECEDF0]">
              {o.items.map(it => (
                <li key={it.id} className="flex gap-3 py-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={it.image || '/brand/amazora-icon.svg'} alt="" width={52} height={52} loading="lazy"
                    className="h-[52px] w-[52px] shrink-0 rounded-lg border border-[#ECEDF0] bg-[#F4F5F7] object-cover" />
                  <div className="min-w-0 flex-1">
                    {it.slug
                      ? <a href={`/products/${it.slug}`} target="_blank" rel="noopener" className="line-clamp-2 text-[14px] font-medium hover:underline">{it.name}</a>
                      : <div className="line-clamp-2 text-[14px] font-medium">{it.name}</div>}
                    <div className="text-[12px] text-[#6B6C72]">{[it.variant, it.sku].filter(Boolean).join(' · ')}</div>
                  </div>
                  <div className="shrink-0 text-right text-[14px] tabular-nums">
                    <div className="font-semibold">× {it.qty}</div>
                    <div className="text-[12px] text-[#6B6C72]">{formatAud(it.price * it.qty)}</div>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Payment */}
          <section aria-label="Payment" className="rounded-xl bg-[#F6F7F9] p-4 text-[14px] tabular-nums">
            <dl className="space-y-1">
              <div className="flex justify-between"><dt className="text-[#6B6C72]">Subtotal</dt><dd>{formatAud(o.subtotal)}</dd></div>
              {o.discount > 0 && <div className="flex justify-between"><dt className="text-[#6B6C72]">Discount{o.couponCode ? ` (${o.couponCode})` : ''}</dt><dd>−{formatAud(o.discount)}</dd></div>}
              <div className="flex justify-between"><dt className="text-[#6B6C72]">{o.shippingMethod === 'express' ? 'Express' : 'Standard'} delivery</dt><dd>{o.shippingCost ? formatAud(o.shippingCost) : 'Free'}</dd></div>
              <div className="flex justify-between border-t border-[#E3E4E8] pt-1.5 text-[15px] font-bold"><dt>Total</dt><dd>{formatAud(o.total)}</dd></div>
              <div className="flex justify-between text-[12px] text-[#6B6C72]"><dt>Includes GST</dt><dd>{formatAud(o.tax)}</dd></div>
            </dl>
            {o.stripePaymentId && (
              <a href={`https://dashboard.stripe.com/payments/${encodeURIComponent(o.stripePaymentId)}`} target="_blank" rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1C4A9E] hover:underline">
                Open payment in Stripe<ExternalLink size={13} aria-hidden />
              </a>
            )}
          </section>

          {/* Tracking */}
          {canTrack && (
            <section aria-label="Tracking">
              <label htmlFor="drawer-tracking" className="mb-1 block text-[13px] font-bold text-[#6B6C72]">Tracking number</label>
              <div className="flex gap-2">
                <input id="drawer-tracking" className={field} maxLength={60} placeholder="Australia Post tracking number" value={tracking} onChange={e => setTracking(e.target.value)} />
                <button type="button" className={btn.secondary} disabled={busy || tracking.trim() === (o.trackingNumber ?? '')}
                  onClick={() => h.act('tracking', [o], { tracking: { [o.id]: tracking } })}>Save</button>
              </div>
              {o.trackingUrl?.startsWith('https://') && (
                <a href={o.trackingUrl} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1C4A9E] hover:underline">
                  Track on Australia Post<ExternalLink size={13} aria-hidden />
                </a>
              )}
            </section>
          )}

          {/* Notes */}
          <section aria-label="Notes">
            <label htmlFor="drawer-notes" className="mb-1 block text-[13px] font-bold text-[#6B6C72]">Private notes</label>
            <textarea id="drawer-notes" rows={3} maxLength={1000} className={field} placeholder="Only you can see these" value={notes} onChange={e => setNotes(e.target.value)} />
            {notes !== (o.notes ?? '') && (
              <div className="mt-1.5 flex justify-end">
                <button type="button" className={btn.secondary} disabled={busy} onClick={() => h.act('note', [o], { text: notes })}>Save note</button>
              </div>
            )}
          </section>
        </div>

        {/* Actions */}
        <footer className="flex flex-wrap gap-2 border-t border-[#ECEDF0] px-5 py-3">
          {o.stage === 'pending' && <>
            <button type="button" className={`${btn.primary} flex-1`} disabled={busy} onClick={() => h.act('confirm', [o])}>Confirm order</button>
            <button type="button" className={btn.secondary} disabled={busy} onClick={() => h.cancel([o])}>Cancel</button>
          </>}
          {o.stage === 'ready' && <>
            <div className="grid w-full grid-cols-2 gap-2">
              <button type="button" className={`${btn.secondary} whitespace-nowrap`} disabled={busy} onClick={() => h.labels([o])}><Printer size={16} aria-hidden />Download label</button>
              <button type="button" className={`${btn.primary} whitespace-nowrap`} disabled={busy} onClick={() => h.ship([o])}>Mark shipped</button>
            </div>
            <div className="flex w-full justify-between">
              <button type="button" className={btn.ghost} disabled={busy} onClick={() => h.act('unconfirm', [o])}>Move back to Pending</button>
              <button type="button" className={btn.ghost} disabled={busy} onClick={() => h.cancel([o])}>Cancel order</button>
            </div>
          </>}
          {o.stage === 'shipped' && <>
            <button type="button" className={`${btn.primary} flex-1`} disabled={busy} onClick={() => h.act('deliver', [o])}>Mark delivered</button>
            <button type="button" className={btn.secondary} disabled={busy} onClick={() => h.labels([o])}><Printer size={16} aria-hidden />Label</button>
            <button type="button" className={btn.ghost} disabled={busy} onClick={() => h.act('unship', [o])}>Undo shipped</button>
            <button type="button" className={btn.ghost} disabled={busy} onClick={() => h.act('return', [o])}>Mark returned</button>
          </>}
          {o.stage === 'delivered' && <>
            <button type="button" className={btn.secondary} disabled={busy} onClick={() => h.act('return', [o])}>Mark returned</button>
            <button type="button" className={btn.ghost} disabled={busy} onClick={() => h.labels([o])}><Printer size={16} aria-hidden />Label</button>
          </>}
          {(o.stage === 'cancelled' || o.stage === 'returned' || o.stage === 'unpaid') && (
            <p className="text-[13px] text-[#6B6C72]">
              {o.stage === 'unpaid' ? 'Payment never completed, so there is nothing to ship.' : 'No further steps for this order.'}
            </p>
          )}
        </footer>
      </aside>
    </div>
  )
}
