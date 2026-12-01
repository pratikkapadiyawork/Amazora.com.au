import Link from 'next/link'

export interface TickerItem { slug: string; name: string; price: number; comparePrice: number | null }

export function DealTicker({ items }: { items: TickerItem[] }) {
  if (!items.length) return null
  const row = [...items, ...items]
  return (
    <div className="relative bg-[linear-gradient(90deg,#6E0C16,#A3121F_50%,#6E0C16)] text-white overflow-hidden border-y border-[#D9A93F]/25" aria-label="Featured gifts">
      <div className="flex w-max bf-marquee py-3.5">
        {row.map((it, i) => (
          <Link key={i} href={`/shop/${it.slug}`} className="flex items-center gap-3 px-7 whitespace-nowrap text-[13px] hover:text-[#FBE7A1] transition-colors">
            <span className="text-[#FBE7A1]">✦</span>
            <span className="font-semibold">{it.name}</span>
            <span className="font-bold tabular-nums">A${it.price.toFixed(2)}</span>
            {it.comparePrice && it.comparePrice > it.price && (
              <span className="line-through opacity-60 tabular-nums">A${it.comparePrice.toFixed(2)}</span>
            )}
          </Link>
        ))}
      </div>
    </div>
  )
}
