'use client'

import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import type { AdminOrder } from '@/lib/orders/stages'
import type { ShipFrom } from './api'

export const btn = {
  primary: 'inline-flex items-center justify-center gap-1.5 rounded-lg bg-black px-3.5 py-2 text-[14px] font-semibold text-white transition-colors hover:bg-[#2B2B2F] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9962E]',
  secondary: 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D3D4DA] bg-[#fff] px-3.5 py-2 text-[14px] font-semibold text-[#1F1F22] transition-colors hover:bg-[#F4F5F7] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9962E]',
  danger: 'inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#B3261E] px-3.5 py-2 text-[14px] font-semibold text-white transition-colors hover:bg-[#931E17] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9962E]',
  ghost: 'inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-semibold text-[#4D4E54] transition-colors hover:bg-[#ECEDF0] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#C9962E]',
}
export const field = 'w-full rounded-lg border border-[#D3D4DA] bg-[#fff] px-3 py-2 text-[14px] text-[#1F1F22] placeholder:text-[#9A9BA1] focus:border-[#C9962E] focus:outline-none focus:ring-2 focus:ring-[#C9962E]/25'

export function Modal({ title, onClose, children, footer, wide }: {
  title: string; onClose: () => void; children: React.ReactNode; footer: React.ReactNode; wide?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    ref.current?.querySelector<HTMLElement>('input, textarea, select, button[data-autofocus]')?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', onKey, true)
    return () => { window.removeEventListener('keydown', onKey, true); prev?.focus?.() }
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[300] flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-6" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title}
        className={`flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-[#fff] text-[#1F1F22] shadow-2xl sm:rounded-2xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}>
        <div className="flex items-center justify-between border-b border-[#ECEDF0] px-5 py-4">
          <h2 className="font-sans text-[17px] font-bold text-[#1F1F22]" style={{ fontFamily: 'var(--font-jakarta)' }}>{title}</h2>
          <button type="button" onClick={onClose} className={btn.ghost} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-[#ECEDF0] px-5 py-3">{footer}</div>
      </div>
    </div>
  )
}

const REASONS = ['Out of stock', 'Customer asked to cancel', 'Address problem', 'Suspected fraud', 'Other']

export function CancelDialog({ orders, onClose, onConfirm, busy }: {
  orders: AdminOrder[]; onClose: () => void; onConfirm: (reason: string) => void; busy: boolean
}) {
  const [reason, setReason] = useState(REASONS[0])
  const [detail, setDetail] = useState('')
  const total = orders.reduce((n, o) => n + o.total, 0)
  const text = [reason, detail.trim()].filter(Boolean).join(': ')
  return (
    <Modal title={orders.length === 1 ? `Cancel ${orders[0].orderNumber}?` : `Cancel ${orders.length} orders?`} onClose={onClose}
      footer={<>
        <button type="button" className={btn.secondary} onClick={onClose}>Keep order{orders.length === 1 ? '' : 's'}</button>
        <button type="button" className={btn.danger} disabled={busy} onClick={() => onConfirm(text)}>{busy ? 'Cancelling…' : `Cancel order${orders.length === 1 ? '' : 's'}`}</button>
      </>}>
      <p className="text-[14px] leading-relaxed text-[#4D4E54]">
        Cancelling moves {orders.length === 1 ? 'it' : 'them'} to the Cancelled tab. It does <b className="text-[#1F1F22]">not</b> refund the customer: refund
        {' '}{new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(total)} in Stripe afterwards (each order links to its payment).
      </p>
      <label className="mt-4 block text-[13px] font-semibold text-[#1F1F22]" htmlFor="cancel-reason">Reason</label>
      <select id="cancel-reason" className={`${field} mt-1`} value={reason} onChange={e => setReason(e.target.value)}>
        {REASONS.map(r => <option key={r}>{r}</option>)}
      </select>
      <label className="mt-3 block text-[13px] font-semibold text-[#1F1F22]" htmlFor="cancel-detail">Details (optional, saved in the order notes)</label>
      <textarea id="cancel-detail" rows={2} maxLength={300} className={`${field} mt-1`} value={detail} onChange={e => setDetail(e.target.value)} />
    </Modal>
  )
}

export function ShipDialog({ orders, onClose, onConfirm, busy }: {
  orders: AdminOrder[]; onClose: () => void; onConfirm: (tracking: Record<string, string>) => void; busy: boolean
}) {
  const [tracking, setTracking] = useState<Record<string, string>>(() => Object.fromEntries(orders.map(o => [o.id, o.trackingNumber ?? ''])))
  const unprinted = orders.filter(o => !o.labelPrintedAt).length
  return (
    <Modal wide title={orders.length === 1 ? `Mark ${orders[0].orderNumber} as shipped` : `Mark ${orders.length} orders as shipped`} onClose={onClose}
      footer={<>
        <button type="button" className={btn.secondary} onClick={onClose}>Not yet</button>
        <button type="button" className={btn.primary} disabled={busy} onClick={() => onConfirm(tracking)}>{busy ? 'Saving…' : 'Mark shipped'}</button>
      </>}>
      <p className="text-[14px] leading-relaxed text-[#4D4E54]">
        Add the Australia Post tracking number if you have one. It&apos;s optional and you can add it later from the order.
      </p>
      {unprinted > 0 && (
        <p className="mt-3 rounded-lg bg-[#FFF1CF] px-3 py-2 text-[13px] text-[#7A4F00]">
          {unprinted === 1 ? 'One of these orders has' : `${unprinted} of these orders have`} no label downloaded yet.
        </p>
      )}
      <div className="mt-4 divide-y divide-[#ECEDF0] rounded-lg border border-[#E3E4E8]">
        {orders.map(o => (
          <div key={o.id} className="grid items-center gap-2 px-3 py-2.5 sm:grid-cols-[1fr_15rem]">
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-[#1F1F22]">{o.orderNumber}</div>
              <div className="truncate text-[12px] text-[#6B6C72]">{o.name} · {o.address.city} {o.address.state}</div>
            </div>
            <input aria-label={`Tracking number for ${o.orderNumber}`} className={field} placeholder="Tracking number" maxLength={60}
              value={tracking[o.id] ?? ''} onChange={e => setTracking(t => ({ ...t, [o.id]: e.target.value }))} />
          </div>
        ))}
      </div>
    </Modal>
  )
}

export function ShipFromDialog({ value, onClose, onSave, firstTime }: {
  value: ShipFrom; onClose: () => void; onSave: (v: ShipFrom) => void; firstTime?: boolean
}) {
  const [v, setV] = useState(value)
  const set = (k: keyof ShipFrom) => (e: React.ChangeEvent<HTMLInputElement>) => setV(s => ({ ...s, [k]: e.target.value }))
  return (
    <Modal title="Return address on labels" onClose={onClose}
      footer={<>
        <button type="button" className={btn.secondary} onClick={onClose}>{firstTime ? 'Skip for now' : 'Cancel'}</button>
        <button type="button" className={btn.primary} onClick={() => onSave(v)}>{firstTime ? 'Save and download' : 'Save address'}</button>
      </>}>
      <p className="text-[14px] leading-relaxed text-[#4D4E54]">
        Printed in the From box so undeliverable parcels come back to you. Saved in this browser.
      </p>
      <div className="mt-4 grid gap-3">
        <label className="text-[13px] font-semibold">Business name<input className={`${field} mt-1`} maxLength={80} value={v.name} onChange={set('name')} /></label>
        <label className="text-[13px] font-semibold">Street or PO Box<input className={`${field} mt-1`} maxLength={120} placeholder="PO Box 123" value={v.line1} onChange={set('line1')} /></label>
        <label className="text-[13px] font-semibold">Suburb, state, postcode<input className={`${field} mt-1`} maxLength={120} placeholder="Parramatta NSW 2150" value={v.line2} onChange={set('line2')} /></label>
        <label className="text-[13px] font-semibold">Phone (optional)<input className={`${field} mt-1`} maxLength={30} value={v.phone} onChange={set('phone')} /></label>
      </div>
    </Modal>
  )
}
