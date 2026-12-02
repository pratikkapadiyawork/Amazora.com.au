'use client'

import { useState } from 'react'
import { AlertTriangle, Printer, Zap } from 'lucide-react'
import { STAGE_META, formatAud, type OrdersSummary, type Stage } from '@/lib/orders/stages'

export const STAGE_STYLE: Record<Stage, string> = {
  pending:   'bg-[#FFF1CF] text-[#7A4F00]',
  ready:     'bg-[#E3ECFF] text-[#1C4A9E]',
  shipped:   'bg-[#EEE6FA] text-[#53308C]',
  delivered: 'bg-[#DFF2E7] text-[#145C34]',
  cancelled: 'bg-[#FBE4E1] text-[#9A2219]',
  returned:  'bg-[#FBE4E1] text-[#9A2219]',
  unpaid:    'bg-[#ECECEE] text-[#4D4E54]',
}

export function StageBadge({ stage }: { stage: Stage }) {
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[12px] font-semibold leading-5 ${STAGE_STYLE[stage]}`}>
      {STAGE_META[stage].label}
    </span>
  )
}

export function MethodBadge({ method }: { method: string }) {
  return method === 'express'
    ? <span className="inline-flex items-center gap-1 rounded-md bg-black px-2 py-0.5 text-[12px] font-semibold leading-5 text-[#E9C46A]"><Zap size={12} className="fill-current" aria-hidden />Express</span>
    : <span className="inline-flex items-center rounded-md border border-[#D9DAE0] px-2 py-0.5 text-[12px] font-medium leading-5 text-[#4D4E54]">Standard</span>
}

export function relTime(iso: string | null, now: number) {
  if (!iso) return '—'
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 60) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.round(h / 24)
  return d === 1 ? 'yesterday' : `${d} days ago`
}

export function fullTime(iso: string | null) {
  if (!iso) return ''
  return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

/** Paid orders per day — one series, so no legend; hover any day for the numbers. */
function DailyBars({ daily }: { daily: OrdersSummary['daily'] }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...daily.map(d => d.orders))
  const W = 252, H = 64, gap = 2
  const bw = (W - gap * (daily.length - 1)) / daily.length
  const label = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
  const shown = hover ?? daily.length - 1
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-baseline justify-between gap-3 text-[12px] text-[#6B6C72]">
        <span>Paid orders, last 14 days</span>
        <span className="tabular-nums text-[#1F1F22]">
          {label(daily[shown].date)}: <b>{daily[shown].orders}</b> · {formatAud(daily[shown].revenue)}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-16 w-full" role="img"
        aria-label={`Paid orders per day: ${daily.map(d => `${d.date} ${d.orders}`).join(', ')}`}
        onMouseLeave={() => setHover(null)}>
        <line x1={0} x2={W} y1={H - 0.5} y2={H - 0.5} stroke="#D9DAE0" strokeWidth={1} />
        {daily.map((d, i) => {
          const h = d.orders ? Math.max(4, (d.orders / max) * (H - 4)) : 0
          const x = i * (bw + gap)
          return (
            <g key={d.date} onMouseEnter={() => setHover(i)}>
              <rect x={x} y={0} width={bw} height={H} fill="transparent" />
              {h > 0 && (
                <path
                  d={`M${x},${H} V${H - h + 3} q0,-3 3,-3 h${bw - 6} q3,0 3,3 V${H} Z`}
                  fill={i === shown ? '#1F1F22' : '#B9A16A'}
                />
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function Tile({ title, value, sub, warn, onClick }: { title: string; value: string; sub?: React.ReactNode; warn?: boolean; onClick?: () => void }) {
  const body = (
    <>
      <div className="text-[13px] text-[#6B6C72]">{title}</div>
      <div className="mt-0.5 text-[26px] font-bold leading-tight tabular-nums text-[#1F1F22]">{value}</div>
      {sub && <div className={`mt-0.5 flex items-center gap-1 text-[12px] ${warn ? 'font-semibold text-[#B3261E]' : 'text-[#6B6C72]'}`}>{sub}</div>}
    </>
  )
  return onClick
    ? <button type="button" onClick={onClick} className="flex flex-col items-start justify-start rounded-lg px-4 py-3 text-left transition-colors hover:bg-[#F4F5F7] focus-visible:outline-2 focus-visible:outline-[#C9962E]">{body}</button>
    : <div className="px-4 py-3">{body}</div>
}

export function StatsPanel({ s, onJump }: { s: OrdersSummary; onJump: (stage: Stage) => void }) {
  return (
    <section aria-label="Order summary" className="grid grid-cols-2 gap-1 rounded-xl border border-[#E3E4E8] bg-[#fff] p-1 lg:grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,1.6fr)]">
      <Tile title="To confirm" value={String(s.counts.pending)} onClick={() => onJump('pending')}
        warn={s.overdueConfirm > 0}
        sub={s.overdueConfirm > 0 ? <><AlertTriangle size={12} aria-hidden />{s.overdueConfirm} waiting over 24h</> : 'All within 24h'} />
      <Tile title="To ship" value={String(s.counts.ready)} onClick={() => onJump('ready')}
        warn={s.overdueShip > 0}
        sub={s.overdueShip > 0
          ? <><AlertTriangle size={12} aria-hidden />{s.overdueShip} confirmed over 48h ago</>
          : s.labelsToPrint > 0 ? <><Printer size={12} aria-hidden />{s.labelsToPrint} label{s.labelsToPrint === 1 ? '' : 's'} not printed</> : 'Labels printed'} />
      <Tile title="Today" value={String(s.today.orders)} sub={`${formatAud(s.today.revenue)} sales`} />
      <Tile title="Last 7 days" value={String(s.week.orders)} sub={`${formatAud(s.week.revenue)} sales`} />
      <div className="col-span-2 px-4 py-3 lg:col-span-1"><DailyBars daily={s.daily} /></div>
    </section>
  )
}
