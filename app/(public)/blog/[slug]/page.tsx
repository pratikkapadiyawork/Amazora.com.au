import type { Metadata } from 'next'
import { ogFor } from '@/lib/seo'
import Link from 'next/link'
import catalog from '@/lib/catalog-data.json'

/**
 * Prices in the guides come from the catalog, so they never drift from the shop:
 * {{price:Group}} → "A$x" (lowest price in that product group), {{from:Group}} → "from A$x".
 * "Group|text" narrows to products whose name contains text.
 */
function withPrices(text: string) {
  return text.replace(/\{\{(price|from):([^}|]+)(?:\|([^}]+))?\}\}/g, (_m, kind: string, group: string, filter?: string) => {
    const prices = (catalog as { group: string; name: string; price: number }[])
      .filter(p => p.group === group && (!filter || p.name.includes(filter)))
      .map(p => p.price)
    if (!prices.length) throw new Error(`Blog price token has no catalog match: ${group}${filter ? '|' + filter : ''}`)
    const low = `A$${Math.min(...prices).toFixed(2)}`
    return kind === 'from' ? `from ${low}` : low
  })
}

const POSTS: Record<string, { title: string; meta: string; body: string; related: string[] }> = {
  'gifts-for-him-australia': {
    title: "The Ultimate Gift Guide for Him — Australia 2026",
    meta: "Premium gifts for him: marble chess sets, leather goods, hip flasks and iconic Ned Kelly figurines. Find the perfect gift for any budget.",
    related: ['milestone-birthday-gifts', 'australian-gifts-ned-kelly'],
    body: `For the man who seems to have everything, the secret is choosing something with genuine weight — literal or metaphorical.

## Marble Chess Sets — {{price:12" Marble Chess Set}}

Hand-polished from natural marble, these 12-inch sets earn their place on any desk or dining table. The Black & White is the classic; the Black & Coral is for those who prefer something unexpected. Each piece has unique natural veining — no two sets are identical.

## Premium Hip Flasks — {{price:Hip Flask}}

304-grade food-safe stainless, hinged cap, velvet-lined box. Available in milestone editions — 18th, 21st, 30th, 40th, 50th, 60th. The kind of gift that gets used at every outdoor event for the next thirty years.

## Leather Belts — {{price:Premium Leather Belt}}

Full-grain leather, solid brass buckle, hand-stitched edges. The difference between this and a department store belt is the difference between an heirloom and something disposable.

## Ned Kelly Figurines — {{from:Ned Kelly Figurine}}

Australia's most compelling folk hero in premium bronze finish. For locals, a connection to history. For expats, a reminder of home. For everyone, a conversation piece.`,
  },
  'gifts-for-her-australia': {
    title: "Premium Gift Ideas for Her — Australia 2026",
    meta: "Thoughtful gifts for her: ceramic vases, artisan mugs, curated gift sets. Free delivery across Australia.",
    related: ['gifts-for-home-australia', 'milestone-birthday-gifts'],
    body: `The best gifts for her reflect genuine observation. Not what was convenient — what she would choose for herself.

## Swan Ceramic Vases — {{price:Swan Ceramic Vase}}

Individually hand-glazed, flowing swan form, no two identical. Works as a standalone sculptural piece or with botanicals. Stays on the shelf, not in a drawer.

## Brass Tudor Mugs — {{price:Brass Tudor Mug}}

Warm brass, hammered texture, food-safe lacquered interior. Milestone engravings available. The morning ritual object that makes coffee feel like a ceremony.

## Dog Ceramic Vases — {{price:Dog Ceramic Vase}}

For the dog lover. Labrador form with individual glaze variations. Function meets affection in a single handcrafted object.`,
  },
  'gifts-for-home-australia': {
    title: "Statement Pieces for the Australian Home — 2026",
    meta: "Premium home decor gifts: model ships, marble ashtrays, ceramic vases. Free delivery across Australia.",
    related: ['gifts-for-him-australia', 'australian-gifts-ned-kelly'],
    body: `A home is defined by the objects within it. These are the pieces that earn their place permanently.

## Big Ship Models — {{price:Big Ship Model}}

Handcrafted with individually rigged sails and heavy solid base. In a home office it communicates something. In a study it becomes a focal point. In a boardroom it suggests gravitas.

## Marble Ashtrays — {{price:Marble Ashtray}}

Natural marble, unique veining, carved from a single piece. Used as an ashtray, desk accessory, or catch-all — it adds weight to any surface.

## Emirates A380 — {{price:Model Plane|Emirates}}

Die-cast precision, chrome display stand. The world's largest commercial aircraft. For the aviation enthusiast, it's essential.`,
  },
  'australian-gifts-ned-kelly': {
    title: "The Most Australian Gifts You Can Buy — 2026",
    meta: "Authentic Australian gifts: Ned Kelly figurines, model planes and unique Australian collectibles. Free delivery.",
    related: ['gifts-for-him-australia', 'milestone-birthday-gifts'],
    body: `Forget the novelty boomerangs. The most authentically Australian gifts connect to something real.

## Ned Kelly Figurines — {{from:Ned Kelly Figurine}}

Edward Kelly in bronze, black or copper finish. The defiant pose, the iron armour, the raised weapon. Three finishes, three interpretations, one icon.

The bronze edition is warmth and legacy. The matte black is pure defiance. The copper is the rarest and most luminous — a collector's piece.

## Model Planes — {{price:Model Plane}}

The Emirates A380 carries more Australian passengers to the world than any other aircraft. The Concorde represents the most elegant era of aviation. Both make exceptional gifts for anyone with a connection to flight.

## Why Australian Gifts Matter

A gift with genuine Australian character starts conversations. It represents something. That's the difference between a souvenir and a gift worth keeping.`,
  },
  'milestone-birthday-gifts': {
    title: "The Best Milestone Birthday Gifts — 18th to 60th",
    meta: "18th, 21st, 30th, 40th, 50th birthday gift ideas. Premium engraved gifts for every milestone. Free AU delivery.",
    related: ['gifts-for-him-australia', 'gifts-for-her-australia'],
    body: `The milestone birthdays deserve gifts that mark the occasion properly.

## 18th Birthday — Hip Flask {{price:Hip Flask}}

The first proper grown-up gift. Engraved 18th, 304-grade stainless, velvet box. Used at every outdoor event for the next forty years.

## 21st Birthday — Hip Flask {{price:Hip Flask}}

21 carries specific weight in Australian culture. The engraved 21st flask says you understood the significance.

## 30th Birthday — Marble Chess Set {{price:12" Marble Chess Set}}

The 30th is when people begin to take craftsmanship seriously. A marble chess set says the recipient has arrived somewhere.

## 40th Birthday — Brass Tudor Mug {{price:Brass Tudor Mug}}

Solid brass Tudor tankard. The mug equivalent of a statement piece — it will sit on their desk for the next forty years.

## 50th Birthday — Ned Kelly {{from:Ned Kelly Figurine}}

Half a century deserves an iconic gift. Uniquely Australian for a uniquely significant milestone.

## 60th Birthday — Cedar Humidor {{price:Cedar Wood Humidor}}

By 60, they've earned the proper cigar experience. Spanish cedar, 20-cigar capacity, brass fittings.`,
  },
  'cigar-gifts-australia': {
    title: "The Complete Cigar Gift Guide — Australia 2026",
    meta: "Premium cigar gifts: cedar humidors, leather cases, guillotine cutters. Free AU delivery.",
    related: ['gifts-for-him-australia', 'milestone-birthday-gifts'],
    body: `For the cigar enthusiast, the hierarchy of gifts is clear: storage first, then accessories.

## Premium Cedar Humidor — {{price:Cedar Wood Humidor}}

Spanish cedar-lined, polished brass fittings, holds 20 cigars. The gift that transforms the entire cigar experience. If someone keeps cigars loose in a drawer, this changes everything.

## Leather Cigar Case + Cutter Set — {{price:Cigar Case|with Cutter}}

Full-grain leather travel case with integrated guillotine cutter. Everything for the perfect smoke in one pocket-sized package.

## Individual Cigar Cases — {{from:Cigar Case}}

For the enthusiast who already has a humidor. Stainless steel cases {{from:Cigar Case|Stainless}}, leather cases {{from:Cigar Case|Leather}}.

## The Right Cutter — {{from:Cigar Cutter}}

A proper cut is not optional. Surgical-grade stainless blades, spring-loaded mechanism. The version with a matching torch lighter ({{price:Cigar Cutter|Torch}}) is the complete gift.`,
  },
}

export async function generateStaticParams() {
  return Object.keys(POSTS).map(slug => ({ slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const post = POSTS[slug]
  if (!post) return { title: 'Blog | Amazora' }
  return {
    title: post.title,
    description: post.meta,
    alternates: { canonical: `https://amazora.com.au/blog/${slug}` },
    openGraph: ogFor({ title: post.title, description: post.meta, url: `https://amazora.com.au/blog/${slug}` }),
  }
}

export default async function BlogPost({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const post = POSTS[slug]
  if (!post) return (
    <div style={{ background: 'rgba(11,10,9,0.4)', minHeight: '100vh' }} className="flex items-center justify-center">
      <div className="text-center">
        <h1 className="font-display text-2xl mb-4" style={{ color: '#F4ECDC' }}>Post not found</h1>
        <Link href="/blog" className="font-body text-sm" style={{ color: '#D9A93F' }}>← All Gift Guides</Link>
      </div>
    </div>
  )

  const sections = withPrices(post.body).split('\n\n').filter(Boolean)

  return (
    <div style={{ background: 'rgba(11,10,9,0.4)', minHeight: '100vh' }}>
      <div style={{ background: 'linear-gradient(160deg, rgba(15,13,11,0.45) 0%, rgba(58,44,20,0.45) 100%)' }} className="py-14 md:py-20">
        <div className="max-w-[760px] mx-auto px-4 md:px-6">
          <Link href="/blog" className="font-body text-sm mb-5 block" style={{ color: 'rgba(217,169,63,0.55)' }}>
            ← All Gift Guides
          </Link>
          <h1 className="font-display mb-4" style={{ fontSize: 'clamp(1.8rem,4vw,3rem)', color: '#F4ECDC', lineHeight: 1.15 }}>
            {post.title}
          </h1>
          <p className="font-body" style={{ color: 'rgba(217,169,63,0.6)', fontSize: '1rem' }}>{post.meta}</p>
        </div>
      </div>

      <div className="max-w-[760px] mx-auto px-4 md:px-6 py-12 space-y-5">
        {sections.map((section, i) => {
          if (section.startsWith('## ')) return (
            <h2 key={i} className="font-display pt-4" style={{ fontSize: '1.6rem', color: '#F4ECDC' }}>
              {section.slice(3)}
            </h2>
          )
          return (
            <p key={i} className="font-body leading-relaxed" style={{ color: '#A99F8C', lineHeight: 1.8 }}>
              {section}
            </p>
          )
        })}

        {post.related.length > 0 && (
          <div className="mt-14 pt-10 border-t" style={{ borderColor: 'rgba(217,169,63,0.3)' }}>
            <h3 className="font-display text-xl mb-5" style={{ color: '#F4ECDC' }}>More Gift Guides</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {post.related.map(relSlug => {
                const rel = POSTS[relSlug]
                if (!rel) return null
                return (
                  <Link key={relSlug} href={`/blog/${relSlug}`}>
                    <div className="p-5 rounded-2xl border transition-all hover:-translate-y-1"
                      style={{ background: 'white', borderColor: 'rgba(217,169,63,0.4)', boxShadow: '0 2px 12px rgba(15,13,11,0.07)' }}>
                      <p className="font-display text-base leading-snug mb-1" style={{ color: '#F4ECDC' }}>{rel.title}</p>
                      <p className="font-body text-xs" style={{ color: '#A99F8C' }}>Read guide →</p>
                    </div>
                  </Link>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
