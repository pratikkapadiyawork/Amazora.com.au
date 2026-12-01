import Link from 'next/link'

const LINKS = [
  { href: '/collections/for-him',  title: 'Gifts for him',  note: 'Hip flasks, cigar cases, humidors' },
  { href: '/collections/for-her',  title: 'Gifts for her',  note: 'Manicure sets, vases, milestone mugs' },
  { href: '/collections/for-home', title: 'Gifts for home', note: 'Model ships, vases, figurines' },
]

/** Small Christmas gift-guide row for the homepage: three links into the existing collections. */
export function ChristmasGiftStrip() {
  return (
    <section aria-labelledby="xmas-gifts" className="relative max-w-[1280px] mx-auto px-5 md:px-8 py-12 md:py-16">
      <div className="flex items-end justify-between gap-4 mb-6">
        <h2 id="xmas-gifts" className="font-display font-semibold text-2xl md:text-3xl text-[#F5EDE0]">
          Christmas gift ideas <span aria-hidden className="text-[#E11D2E]">✦</span>
        </h2>
        <p className="hidden md:block text-sm text-[#C9BEA8]">Every gift is still 20% off.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {LINKS.map(l => (
          <Link
            key={l.href}
            href={l.href}
            className="group relative overflow-hidden rounded-2xl border border-[#D9A93F]/25 bg-[linear-gradient(135deg,rgba(142,15,27,0.35),rgba(20,18,16,0.6))] px-5 py-5 transition-colors hover:border-[#F3D27A]/60"
          >
            <svg aria-hidden viewBox="0 0 40 40" className="absolute -right-2 -top-2 w-16 h-16 opacity-40 transition-transform duration-500 group-hover:rotate-12">
              <path d="M20 4c3 6 9 8 16 7-4 5-4 11 0 16-7-1-13 1-16 7-3-6-9-8-16-7 4-5 4-11 0-16 7 1 13-1 16-7z" fill="none" stroke="#D9A93F" strokeWidth="1" />
              <circle cx="20" cy="20" r="3" fill="#E11D2E" />
            </svg>
            <span className="block font-display text-lg font-semibold text-[#F3D27A]">{l.title}</span>
            <span className="mt-1 block text-sm text-[#C9BEA8]">{l.note}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}
