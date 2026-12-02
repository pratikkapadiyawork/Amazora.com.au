'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast as sonner, type ExternalToast } from 'sonner'
import {
  AlertTriangle, Bell, BellOff, CheckCircle2, ChevronLeft, ChevronRight, Download, FileText, MapPin,
  LogOut, Printer, RefreshCw, Search, Settings2, Truck, X,
} from 'lucide-react'
import {
  CONFIRM_SLA_HOURS, SHIP_SLA_HOURS, STAGES, STAGE_META, formatAud,
  type AdminOrder, type OrderAction, type OrdersResponse, type Stage,
} from '@/lib/orders/stages'
import {
  DEFAULT_SHIP_FROM, SHIP_FROM_KEY, downloadPdf, exportCsv, fetchOrders, reconcilePayments, runAction, saveShipFrom, signOut,
  type ListParams, type ShipFrom,
} from './api'
import { MethodBadge, StageBadge, StatsPanel, fullTime, relTime } from './parts'
import { CancelDialog, ShipDialog, ShipFromDialog, btn, field } from './dialogs'
import { OrderDrawer, type DrawerHandlers } from './OrderDrawer'

const POLL_MS = 20_000
// Admin toasts sit top-centre so they never cover the order panel on the right
const AT: ExternalToast = { position: 'top-center' }
const toast = {
  success: (m: string, o: ExternalToast = {}) => sonner.success(m, { ...AT, ...o }),
  error:   (m: string, o: ExternalToast = {}) => sonner.error(m, { ...AT, ...o }),
  loading: (m: string, o: ExternalToast = {}) => sonner.loading(m, { ...AT, ...o }),
}
const VERB: Record<OrderAction, string> = {
  confirm: 'Confirmed', unconfirm: 'Moved back to Pending', cancel: 'Cancelled', ship: 'Marked shipped', unship: 'Moved back to Ready to ship',
  deliver: 'Marked delivered', return: 'Marked returned', tracking: 'Tracking saved for', note: 'Note saved for',
}
const plural = (n: number, w = 'order') => `${n} ${w}${n === 1 ? '' : 's'}`

/** A localStorage value that renders as null on the server and updates when this tab or another changes it. */
const LS_EVENT = 'amazora-admin-storage'
function useStored(key: string): string | null {
  return useSyncExternalStore(
    cb => {
      window.addEventListener('storage', cb); window.addEventListener(LS_EVENT, cb)
      return () => { window.removeEventListener('storage', cb); window.removeEventListener(LS_EVENT, cb) }
    },
    () => { try { return localStorage.getItem(key) } catch { return null } },
    () => null,
  )
}
function store(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* private mode */ }
  window.dispatchEvent(new Event(LS_EVENT))
}

function chime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    ;[880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.frequency.value = f; o.type = 'sine'
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.16)
      g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + i * 0.16 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.16 + 0.35)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + i * 0.16); o.stop(ctx.currentTime + i * 0.16 + 0.4)
    })
    setTimeout(() => ctx.close(), 1200)
  } catch { /* audio blocked until the page has been clicked */ }
}

function waitingSince(o: AdminOrder) {
  if (o.stage === 'pending') return { at: o.paidAt, label: 'Paid', overdue: !!o.paidAt && Date.now() - +new Date(o.paidAt) > CONFIRM_SLA_HOURS * 3600_000 }
  if (o.stage === 'ready') return { at: o.confirmedAt, label: 'Confirmed', overdue: !!o.confirmedAt && Date.now() - +new Date(o.confirmedAt) > SHIP_SLA_HOURS * 3600_000 }
  if (o.stage === 'shipped') return { at: o.shippedAt, label: 'Shipped', overdue: false }
  if (o.stage === 'delivered') return { at: o.deliveredAt, label: 'Delivered', overdue: false }
  if (o.stage === 'unpaid') return { at: o.createdAt, label: 'Started', overdue: false }
  return { at: o.updatedAt, label: 'Updated', overdue: false }
}

export function OrdersDashboard({ initialStage = 'pending' }: { initialStage?: Stage }) {
  const qc = useQueryClient()
  const [stage, setStageRaw] = useState<Stage>(initialStage)
  const [qInput, setQInput] = useState('')
  const [q, setQ] = useState('')
  const [method, setMethodRaw] = useState<ListParams['method']>('all')
  const [sort, setSortRaw] = useState<ListParams['sort']>('default')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  // Changing what's listed starts again at page 1 with nothing selected
  const resetList = () => { setPage(1); setSelected(new Set()) }
  const setStage = (v: Stage) => { setStageRaw(v); resetList() }
  const setMethod = (v: ListParams['method']) => { setMethodRaw(v); resetList() }
  const setSort = (v: ListParams['sort']) => { setSortRaw(v); resetList() }
  const [openId, setOpenId] = useState<string | null>(null)
  const [openSnapshot, setOpenSnapshot] = useState<AdminOrder | null>(null)
  const [cancelFor, setCancelFor] = useState<AdminOrder[] | null>(null)
  const [shipFor, setShipFor] = useState<AdminOrder[] | null>(null)
  const [fromDialog, setFromDialog] = useState<{ thenDownload?: AdminOrder[] } | null>(null)
  const shipFromRaw = useStored(SHIP_FROM_KEY)
  const shipFrom = useMemo<ShipFrom>(() => {
    try { return shipFromRaw ? { ...DEFAULT_SHIP_FROM, ...JSON.parse(shipFromRaw) } : DEFAULT_SHIP_FROM } catch { return DEFAULT_SHIP_FROM }
  }, [shipFromRaw])
  const hasShipFrom = shipFromRaw != null
  const [skippedShipFrom, setSkippedShipFrom] = useState(false)
  const [busy, setBusy] = useState(false)
  const sound = useStored('amazora-admin-sound') !== 'off'
  const [now, setNow] = useState(() => Date.now())
  const searchRef = useRef<HTMLInputElement>(null)
  const lastPaidId = useRef<string | null | undefined>(undefined)

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t) }, [])
  useEffect(() => {
    const t = setTimeout(() => { setQ(qInput); setPage(1); setSelected(new Set()) }, 300)
    return () => clearTimeout(t)
  }, [qInput])
  useEffect(() => {
    const url = new URL(window.location.href)
    url.searchParams.set('stage', stage)
    window.history.replaceState(window.history.state, '', url)
  }, [stage])

  // "/" focuses search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) { e.preventDefault(); searchRef.current?.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const params: ListParams = { stage, q, method, sort, page }
  const query = useQuery<OrdersResponse>({
    queryKey: ['admin-orders', params],
    queryFn: ({ signal }) => fetchOrders(params, signal),
    refetchInterval: POLL_MS,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    staleTime: 5_000,
    placeholderData: keepPreviousData,
    retry: 1,
  })
  const data = query.data
  const orders = useMemo(() => data?.orders ?? [], [data])
  const summary = data?.summary

  // New paid order → toast + chime
  useEffect(() => {
    const latest = summary?.latestPaid
    if (!summary) return
    if (lastPaidId.current === undefined) { lastPaidId.current = latest?.id ?? null; return }
    if (latest && latest.id !== lastPaidId.current) {
      lastPaidId.current = latest.id
      if (sound) chime()
      toast.success(`New order ${latest.orderNumber}`, {
        description: `${latest.name} · ${formatAud(latest.total)}`,
        duration: 12_000,
        action: { label: 'View', onClick: () => { setStageRaw('pending'); setPage(1); setSelected(new Set()); setOpenId(latest.id) } },
      })
    }
  }, [summary, sound])

  useEffect(() => {
    const n = summary?.counts.pending ?? 0
    document.title = `${n ? `(${n}) ` : ''}Orders · Amazora admin`
  }, [summary?.counts.pending])

  // Keep the open order fresh from the list; fall back to the last snapshot if it moved to another tab
  const openOrder = useMemo(() => orders.find(o => o.id === openId) ?? (openSnapshot?.id === openId ? openSnapshot : null), [orders, openId, openSnapshot])
  const openDrawer = (o: AdminOrder) => { setOpenSnapshot(o); setOpenId(o.id) }

  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: ['admin-orders'] }), [qc])

  const act = useCallback<DrawerHandlers['act']>(async (action, list, extra) => {
    setBusy(true)
    try {
      const r = await runAction(action, list.map(o => o.id), extra)
      const single = list.length === 1 ? list[0].orderNumber : plural(r.updated)
      if (r.updated === 0) toast.error('Nothing changed. These orders were already updated, possibly in another tab.')
      else toast.success(`${VERB[action]} ${single}`, r.skipped ? { description: `${plural(r.skipped)} skipped because their status had changed.` } : undefined)
      const fresh = r.orders.find(o => o.id === openId)
      if (fresh) setOpenSnapshot(fresh)
      setSelected(new Set())
      await refresh()
      return true
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'The update did not save. Try again.')
      return false
    } finally { setBusy(false) }
  }, [openId, refresh])

  const doDownload = useCallback(async (kind: 'labels' | 'picklist', list: AdminOrder[], from: ShipFrom) => {
    setBusy(true)
    const t = toast.loading(kind === 'labels' ? `Preparing ${plural(list.length, 'label')}…` : 'Preparing pick list…')
    try {
      const r = await downloadPdf(kind, list.map(o => o.id), from)
      toast.success(kind === 'labels' ? `Downloaded ${plural(r.included, 'label')}` : 'Pick list downloaded', {
        id: t, description: r.skipped ? `${plural(r.skipped)} skipped: confirm them first.` : 'Print at 100 × 150 mm, or A4 at actual size.',
      })
      if (kind === 'labels') await refresh()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Download failed', { id: t })
    } finally { setBusy(false) }
  }, [refresh])

  const labels = useCallback((list: AdminOrder[]) => {
    if (!hasShipFrom && !skippedShipFrom) { setFromDialog({ thenDownload: list }); return }
    void doDownload('labels', list, shipFrom)
  }, [hasShipFrom, skippedShipFrom, shipFrom, doDownload])

  const handlers: DrawerHandlers = { act, labels, cancel: setCancelFor, ship: setShipFor }

  const selectedOrders = orders.filter(o => selected.has(o.id))
  const allOnPage = orders.length > 0 && orders.every(o => selected.has(o.id))
  const toggle = (id: string) => setSelected(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const toggleAll = () => setSelected(allOnPage ? new Set() : new Set(orders.map(o => o.id)))

  const reconcile = async () => {
    setBusy(true)
    const t = toast.loading('Checking recent payments with Stripe…')
    try {
      const r = await reconcilePayments()
      toast.success(r.nowPaid.length ? `${plural(r.nowPaid.length)} found paid and moved to Pending` : `Checked ${plural(r.checked, 'checkout')}: none were paid`, {
        id: t, description: r.nowPaid.length ? r.nowPaid.join(', ') : r.errors.length ? `${plural(r.errors.length)} could not be checked.` : undefined,
      })
      await refresh()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not reach Stripe', { id: t }) }
    finally { setBusy(false) }
  }

  const updatedAgo = data ? relTime(data.serverTime, now) : null
  const total = data?.total ?? 0
  const pageSize = data?.pageSize ?? 50
  const pages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className="amz-admin min-h-dvh bg-[#F4F5F7] text-[#1F1F22]" style={{ fontFamily: 'var(--font-jakarta), system-ui, sans-serif', lineHeight: 1.45 }}>
      {/* Top bar */}
      <header className="sticky top-0 z-[200] bg-black text-white">
        <div className="mx-auto flex h-14 max-w-[1320px] items-center gap-4 px-4 sm:px-6">
          <a href="/admin/orders" className="flex items-center gap-2.5" aria-label="Amazora orders">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/amazora-icon.svg" alt="" width={28} height={28} className="h-7 w-7" />
            <span className="hidden text-[15px] font-semibold tracking-[0.18em] text-[#E9C46A] sm:inline" style={{ fontFamily: 'var(--font-playfair)' }}>AMAZORA</span>
          </a>
          <nav className="flex items-center gap-1 text-[14px]" aria-label="Admin">
            <a href="/admin/orders" aria-current="page" className="rounded-md bg-white/12 px-3 py-1.5 font-semibold text-white">Orders</a>
            <a href="/admin/sales" className="rounded-md px-3 py-1.5 text-white/70 hover:bg-white/10 hover:text-white">Sales</a>
            <a href="/" target="_blank" rel="noopener" className="hidden rounded-md px-3 py-1.5 text-white/70 hover:bg-white/10 hover:text-white md:inline">View store</a>
          </nav>
          <div className="ml-auto flex items-center gap-1.5">
            <span className="hidden items-center gap-2 text-[12px] text-white/70 md:flex" aria-live="polite">
              <span className={`h-2 w-2 rounded-full ${query.isError ? 'bg-[#E5484D]' : 'bg-[#3DD68C]'}`} aria-hidden />
              {query.isError ? 'Offline: retrying' : `Live · updated ${updatedAgo ?? '…'}`}
            </span>
            <button type="button" className="rounded-md p-2 text-white/80 hover:bg-white/10" aria-label="Refresh now" onClick={() => refresh()}>
              <RefreshCw size={17} className={query.isFetching ? 'animate-spin' : ''} />
            </button>
            <button type="button" className="rounded-md p-2 text-white/80 hover:bg-white/10" aria-pressed={sound}
              aria-label={sound ? 'Turn off new-order sound' : 'Turn on new-order sound'}
              onClick={() => { store('amazora-admin-sound', sound ? 'off' : 'on'); if (!sound) chime() }}>
              {sound ? <Bell size={17} /> : <BellOff size={17} />}
            </button>
            <button type="button" className="rounded-md p-2 text-white/80 hover:bg-white/10" aria-label="Return address on labels" onClick={() => setFromDialog({})}>
              <Settings2 size={17} />
            </button>
            <button type="button" className="ml-1 inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-semibold text-white/80 hover:bg-white/10 hover:text-white" onClick={() => signOut()}>
              <LogOut size={15} aria-hidden /><span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] space-y-4 px-4 pb-32 pt-5 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[24px] font-bold text-[#1F1F22]" style={{ fontFamily: 'var(--font-jakarta)', letterSpacing: 0 }}>Orders</h1>
            <p className="text-[14px] text-[#6B6C72]">Confirm new orders, print labels, and ship.</p>
          </div>
          {!hasShipFrom && (
            <button type="button" onClick={() => setFromDialog({})} className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFF1CF] px-3 py-1.5 text-[13px] font-semibold text-[#7A4F00] hover:bg-[#FFE7AE]">
              <MapPin size={14} aria-hidden />Add your return address for labels
            </button>
          )}
        </div>

        {summary ? <StatsPanel s={summary} onJump={setStage} /> : <div className="h-[104px] animate-pulse rounded-xl bg-[#fff]" />}

        {/* Stage tabs */}
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div role="tablist" aria-label="Order stages" className="flex min-w-max gap-1 border-b border-[#DCDDE2]">
            {STAGES.map(s => {
              const n = summary?.counts[s]
              const active = s === stage
              const hot = (s === 'pending' || s === 'ready') && !!n
              return (
                <button key={s} role="tab" type="button" aria-selected={active} onClick={() => setStage(s)}
                  className={`relative -mb-px flex items-center gap-2 border-b-[3px] px-3.5 py-2.5 text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-[#C9962E] ${
                    active ? 'border-[#C9962E] font-bold text-[#1F1F22]' : 'border-transparent font-medium text-[#6B6C72] hover:text-[#1F1F22]'}`}>
                  {STAGE_META[s].label}
                  <span className={`min-w-6 rounded-full px-1.5 text-center text-[12px] font-bold tabular-nums leading-5 ${
                    hot ? 'bg-black text-white' : 'bg-[#E6E7EB] text-[#4D4E54]'}`}>{n ?? '–'}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[14rem] flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8A8B91]" aria-hidden />
            <input ref={searchRef} type="search" value={qInput} onChange={e => setQInput(e.target.value)} aria-label="Search orders"
              placeholder="Search order no., name, phone, postcode, product…   ( / )" className={`${field} pl-9`} />
          </div>
          <div className="flex rounded-lg border border-[#D3D4DA] bg-[#fff] p-0.5" role="group" aria-label="Delivery type">
            {(['all', 'standard', 'express'] as const).map(m => (
              <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)}
                className={`rounded-md px-3 py-1.5 text-[13px] font-semibold capitalize ${method === m ? 'bg-black text-white' : 'text-[#4D4E54] hover:bg-[#F4F5F7]'}`}>
                {m === 'all' ? 'All' : m}
              </button>
            ))}
          </div>
          <select aria-label="Sort" value={sort} onChange={e => setSort(e.target.value as ListParams['sort'])} className={field.replace("w-full ", "")}>
            <option value="default">{stage === 'pending' || stage === 'ready' ? 'Oldest first' : 'Newest first'}</option>
            <option value={stage === 'pending' || stage === 'ready' ? 'newest' : 'oldest'}>{stage === 'pending' || stage === 'ready' ? 'Newest first' : 'Oldest first'}</option>
          </select>
          {stage === 'unpaid' && (
            <button type="button" className={btn.secondary} disabled={busy} onClick={reconcile}><RefreshCw size={15} aria-hidden />Check payments with Stripe</button>
          )}
          {stage === 'ready' && orders.length > 0 && (
            <button type="button" className={btn.secondary} disabled={busy} onClick={() => doDownload('picklist', selectedOrders.length ? selectedOrders : orders, shipFrom)}>
              <FileText size={15} aria-hidden />Pick list
            </button>
          )}
          <button type="button" className={btn.secondary} disabled={!orders.length} onClick={() => exportCsv(selectedOrders.length ? selectedOrders : orders, stage)}>
            <Download size={15} aria-hidden />Export CSV
          </button>
        </div>
        <p className="-mt-1 text-[13px] text-[#6B6C72]">{STAGE_META[stage].hint}</p>

        {/* List */}
        <section aria-label={`${STAGE_META[stage].label} orders`} className="overflow-hidden rounded-xl border border-[#E3E4E8] bg-[#fff]">
          <div className="hidden grid-cols-[2.5rem_minmax(0,2.2fr)_minmax(0,1.2fr)_minmax(0,1.5fr)_7rem_6.5rem_12rem] items-center gap-3 border-b border-[#ECEDF0] bg-[#FAFAFB] px-4 py-2.5 text-[12px] font-semibold text-[#6B6C72] lg:grid">
            <input type="checkbox" aria-label="Select all on this page" checked={allOnPage} onChange={toggleAll} className="h-4 w-4 accent-black" />
            <span>Product</span><span>Order</span><span>Customer</span><span>Delivery</span><span className="text-right">Total</span><span className="text-right">Action</span>
          </div>

          {query.isPending && Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex animate-pulse gap-3 border-b border-[#F0F1F3] px-4 py-4 last:border-0">
              <div className="h-12 w-12 rounded-lg bg-[#ECEDF0]" /><div className="flex-1 space-y-2"><div className="h-3 w-1/2 rounded bg-[#ECEDF0]" /><div className="h-3 w-1/3 rounded bg-[#F2F3F5]" /></div>
            </div>
          ))}

          {query.isError && !data && (
            <div className="px-6 py-14 text-center">
              <AlertTriangle className="mx-auto text-[#B3261E]" aria-hidden />
              <p className="mt-2 text-[15px] font-semibold">{query.error instanceof Error ? query.error.message : 'Could not load orders.'}</p>
              <button type="button" className={`${btn.primary} mt-4`} onClick={() => query.refetch()}>Try again</button>
            </div>
          )}

          {data && orders.length === 0 && (
            <div className="px-6 py-16 text-center">
              <CheckCircle2 className="mx-auto text-[#8A8B91]" aria-hidden />
              <p className="mt-2 text-[15px] font-semibold">{q ? `No ${STAGE_META[stage].label.toLowerCase()} orders match “${q}”` : STAGE_META[stage].empty}</p>
              {q && <button type="button" className={`${btn.secondary} mt-4`} onClick={() => { setQInput(''); setQ(''); resetList() }}>Clear search</button>}
            </div>
          )}

          <ul>
            {orders.map(o => {
              const w = waitingSince(o)
              const first = o.items[0]
              const isSel = selected.has(o.id)
              return (
                <li key={o.id}
                  className={`grid cursor-pointer grid-cols-[2rem_minmax(0,1fr)] gap-x-3 gap-y-2 border-b border-[#F0F1F3] px-4 py-3.5 last:border-0 lg:grid-cols-[2.5rem_minmax(0,2.2fr)_minmax(0,1.2fr)_minmax(0,1.5fr)_7rem_6.5rem_12rem] lg:items-center ${
                    isSel ? 'bg-[#FFF8E6]' : 'hover:bg-[#FAFAFB]'}`}
                  onClick={e => { if (!(e.target as HTMLElement).closest('button, a, input, label')) openDrawer(o) }}>
                  <label className="flex items-start pt-1 lg:items-center lg:pt-0" onClick={e => e.stopPropagation()}>
                    <input type="checkbox" checked={isSel} onChange={() => toggle(o.id)} aria-label={`Select ${o.orderNumber}`} className="h-4 w-4 accent-black" />
                  </label>

                  {/* Product */}
                  <div className="flex min-w-0 gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={first?.image || '/brand/amazora-icon.svg'} alt="" width={48} height={48} loading="lazy"
                      className="h-12 w-12 shrink-0 rounded-lg border border-[#ECEDF0] bg-[#F4F5F7] object-cover" />
                    <div className="min-w-0">
                      <button type="button" onClick={() => openDrawer(o)} className="line-clamp-1 text-left text-[14px] font-semibold hover:underline">{first?.name ?? 'Order'}</button>
                      <div className="text-[12px] text-[#6B6C72]">
                        Qty {first?.qty ?? 0}{o.items.length > 1 && <> · <b className="text-[#1F1F22]">+{o.items.length - 1} more</b></>}
                      </div>
                      {/* mobile-only summary line */}
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 lg:hidden">
                        <span className="text-[13px] font-semibold tabular-nums">{o.orderNumber}</span>
                        <MethodBadge method={o.shippingMethod} />
                        <span className="text-[13px] font-semibold tabular-nums">{formatAud(o.total)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Order */}
                  <div className="col-start-2 min-w-0 lg:col-start-auto">
                    <div className="hidden text-[14px] font-semibold tabular-nums lg:block">{o.orderNumber}</div>
                    <div className={`flex items-center gap-1 text-[12px] ${w.overdue ? 'font-semibold text-[#B3261E]' : 'text-[#6B6C72]'}`} title={fullTime(w.at)}>
                      {w.overdue && <AlertTriangle size={12} aria-hidden />}{w.label} {relTime(w.at, now)}
                    </div>
                    {o.stage === 'ready' && (
                      <div className={`mt-0.5 flex items-center gap-1 text-[12px] ${o.labelPrintedAt ? 'text-[#145C34]' : 'text-[#7A4F00]'}`}>
                        <Printer size={12} aria-hidden />{o.labelPrintedAt ? 'Label downloaded' : 'Label not printed'}
                      </div>
                    )}
                    {o.trackingNumber && o.stage !== 'ready' && (
                      <div className="mt-0.5 flex items-center gap-1 truncate text-[12px] text-[#6B6C72]"><Truck size={12} aria-hidden />{o.trackingNumber}</div>
                    )}
                  </div>

                  {/* Customer */}
                  <div className="col-start-2 min-w-0 text-[13px] lg:col-start-auto">
                    <div className="truncate font-semibold text-[#1F1F22]">{o.name}</div>
                    <div className="truncate text-[#6B6C72]">{o.address.city} {o.address.state} {o.address.postcode}</div>
                  </div>

                  <div className="hidden lg:block"><MethodBadge method={o.shippingMethod} /></div>
                  <div className="hidden text-right text-[14px] font-semibold tabular-nums lg:block">{formatAud(o.total)}</div>

                  {/* Primary action */}
                  <div className="col-start-2 flex flex-wrap justify-start gap-1.5 lg:col-start-auto lg:justify-end">
                    {o.stage === 'pending' && <button type="button" className={btn.primary} disabled={busy} onClick={() => act('confirm', [o])}>Confirm</button>}
                    {o.stage === 'ready' && <>
                      <button type="button" className={btn.secondary} disabled={busy} onClick={() => labels([o])} aria-label={`Download label for ${o.orderNumber}`}>
                        <Printer size={15} aria-hidden /><span className="lg:sr-only xl:not-sr-only">Label</span>
                      </button>
                      <button type="button" className={btn.primary} disabled={busy} onClick={() => setShipFor([o])}>Ship</button>
                    </>}
                    {o.stage === 'shipped' && <button type="button" className={btn.secondary} disabled={busy} onClick={() => act('deliver', [o])}>Delivered</button>}
                    {!['pending', 'ready', 'shipped'].includes(o.stage) && <span className="hidden lg:inline"><StageBadge stage={o.stage} /></span>}
                    <button type="button" className={btn.ghost} onClick={() => openDrawer(o)}>View</button>
                  </div>
                </li>
              )
            })}
          </ul>

          {total > pageSize && (
            <div className="flex items-center justify-between border-t border-[#ECEDF0] px-4 py-3 text-[13px] text-[#6B6C72]">
              <span className="tabular-nums">{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}</span>
              <div className="flex gap-1">
                <button type="button" className={btn.secondary} disabled={page <= 1} onClick={() => setPage(p => p - 1)} aria-label="Previous page"><ChevronLeft size={16} /></button>
                <button type="button" className={btn.secondary} disabled={page >= pages} onClick={() => setPage(p => p + 1)} aria-label="Next page"><ChevronRight size={16} /></button>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Bulk bar */}
      {selectedOrders.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-[220] border-t border-[#2B2B2F] bg-black text-white">
          <div className="mx-auto flex max-w-[1320px] flex-wrap items-center gap-2 px-4 py-3 sm:px-6" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
            <span className="mr-2 text-[14px] font-semibold tabular-nums">{selectedOrders.length} selected</span>
            <button type="button" onClick={() => setSelected(new Set())} className="mr-auto inline-flex items-center gap-1 text-[13px] text-white/70 hover:text-white"><X size={14} />Clear</button>
            {stage === 'pending' && <>
              <button type="button" disabled={busy} className="rounded-lg bg-[#E9C46A] px-4 py-2 text-[14px] font-bold text-black hover:bg-[#F3D27A] disabled:opacity-50" onClick={() => act('confirm', selectedOrders)}>Confirm {selectedOrders.length}</button>
              <button type="button" disabled={busy} className="rounded-lg border border-white/30 px-4 py-2 text-[14px] font-semibold hover:bg-white/10" onClick={() => setCancelFor(selectedOrders)}>Cancel</button>
            </>}
            {stage === 'ready' && <>
              <button type="button" disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-[#E9C46A] px-4 py-2 text-[14px] font-bold text-black hover:bg-[#F3D27A] disabled:opacity-50" onClick={() => labels(selectedOrders)}><Printer size={15} />Download {plural(selectedOrders.length, 'label')}</button>
              <button type="button" disabled={busy} className="rounded-lg border border-white/30 px-4 py-2 text-[14px] font-semibold hover:bg-white/10" onClick={() => doDownload('picklist', selectedOrders, shipFrom)}>Pick list</button>
              <button type="button" disabled={busy} className="rounded-lg border border-white/30 px-4 py-2 text-[14px] font-semibold hover:bg-white/10" onClick={() => setShipFor(selectedOrders)}>Mark shipped</button>
              <button type="button" disabled={busy} className="rounded-lg px-3 py-2 text-[13px] text-white/70 hover:text-white" onClick={() => act('unconfirm', selectedOrders)}>Back to Pending</button>
            </>}
            {stage === 'shipped' && <>
              <button type="button" disabled={busy} className="rounded-lg bg-[#E9C46A] px-4 py-2 text-[14px] font-bold text-black hover:bg-[#F3D27A] disabled:opacity-50" onClick={() => act('deliver', selectedOrders)}>Mark delivered</button>
              <button type="button" disabled={busy} className="rounded-lg border border-white/30 px-4 py-2 text-[14px] font-semibold hover:bg-white/10" onClick={() => labels(selectedOrders)}>Labels</button>
            </>}
            <button type="button" className="rounded-lg border border-white/30 px-4 py-2 text-[14px] font-semibold hover:bg-white/10" onClick={() => exportCsv(selectedOrders, stage)}>CSV</button>
          </div>
        </div>
      )}

      {openOrder && <OrderDrawer key={openOrder.id} order={openOrder} now={now} onClose={() => setOpenId(null)} h={handlers} busy={busy} />}

      {cancelFor && (
        <CancelDialog orders={cancelFor} busy={busy} onClose={() => setCancelFor(null)}
          onConfirm={async reason => { if (await act('cancel', cancelFor, { text: reason })) setCancelFor(null) }} />
      )}
      {shipFor && (
        <ShipDialog orders={shipFor} busy={busy} onClose={() => setShipFor(null)}
          onConfirm={async tracking => { if (await act('ship', shipFor, { tracking })) setShipFor(null) }} />
      )}
      {fromDialog && (
        <ShipFromDialog value={shipFrom} firstTime={!!fromDialog.thenDownload}
          onClose={() => {
            const pending = fromDialog.thenDownload
            setFromDialog(null)
            if (pending) { setSkippedShipFrom(true); void doDownload('labels', pending, shipFrom) }
          }}
          onSave={v => {
            const pending = fromDialog.thenDownload
            saveShipFrom(v); window.dispatchEvent(new Event(LS_EVENT)); setFromDialog(null)
            toast.success('Return address saved')
            if (pending) void doDownload('labels', pending, v)
          }} />
      )}
    </div>
  )
}
