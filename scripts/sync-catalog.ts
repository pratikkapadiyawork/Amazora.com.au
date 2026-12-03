/**
 * Catalog sync — runs before `next build` on Vercel production builds.
 *
 * Source of truth: lib/catalog-data.json (generated from the Google Drive "Product" folders).
 *  - Creates any catalog product that is not in the database yet, at its full catalog price.
 *  - Ends the Black Friday sale (owner's request, 1 Dec 2026): products still carrying the
 *    'Black Friday' sale go back to their catalog price. Other sales set in /admin/sales are kept.
 *  - Re-activates catalog products; keeps existing prices so admin sale changes are never overwritten.
 *  - Hides (isActive = false) every product that is NOT in the catalog. Nothing is deleted,
 *    so past orders keep their product links.
 *
 * Safe by design: skips outside Vercel production (or with no DATABASE_URL) and never fails the build.
 * Force locally with: SYNC_CATALOG=1 npx tsx scripts/sync-catalog.ts
 */
import { Pool } from 'pg'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@prisma/client'
import catalog from '../lib/catalog-data.json'

/** Tag marking products this script created/adopted ('black-friday' was the old marker). */
const SYNC_TAG   = 'amazora-catalog'
const OLD_TAGS   = ['black-friday']

/**
 * Catalog price changes: on 3 Dec 2026 every catalog price went up by A$5 (owner's request).
 * Products still at the previous catalog price (catalog − offset) are moved to the new price.
 * Idempotent: once a product is at the catalog price it is left alone, and prices set by hand in
 * the database (anything else) are never touched.
 */
const PRICE_CHANGE_OFFSETS = [5]

const CATEGORIES: Record<string, { name: string; description: string; sortOrder: number }> = {
  'gifts':      { name: 'Unique Australian Gifts', description: 'Ned Kelly figurines, display guitars and grooming sets', sortOrder: 1 },
  'leather':    { name: 'Leather & Accessories',   description: 'Belts, cigar cases, cutters and car logo keychains',    sortOrder: 2 },
  'mugs':       { name: 'Premium Mugs',            description: 'Tankards and barrel mugs for every milestone',         sortOrder: 3 },
  'hip-flasks': { name: 'Hip Flasks',              description: 'Stainless steel flasks and birthday editions',         sortOrder: 4 },
  'ships':      { name: 'Ships, Planes & Models',  description: 'Model sailing ships and airline display planes',       sortOrder: 5 },
  'ceramic':    { name: 'Ceramic & Glass Decor',   description: 'Marble and crystal ashtrays, ceramic vases',           sortOrder: 6 },
  'chess-sets': { name: 'Marble Chess Sets',       description: 'Hand-cut 12" natural marble chess sets',               sortOrder: 7 },
  'humidors':   { name: 'Humidors',                description: 'Cedar-lined glass-top cigar humidors',                 sortOrder: 8 },
}

interface CatalogItem {
  slug: string; name: string; category: string; price: number; images: string[]
  shortDesc: string; description: string; tags: string[]; featured: boolean; sku: string; sort: number
}

async function main() {
  const isProd = process.env.VERCEL_ENV === 'production' || process.env.SYNC_CATALOG === '1'
  if (!isProd || !process.env.DATABASE_URL) {
    console.log('[catalog] skipped (not a production build or no DATABASE_URL)')
    return
  }

  const pool   = new Pool({ connectionString: process.env.DATABASE_URL!.replace(/sslmode=(prefer|require|verify-ca)\b/, 'sslmode=verify-full') })
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) })
  const items  = catalog as CatalogItem[]

  try {
    const catIds: Record<string, string> = {}
    for (const [slug, c] of Object.entries(CATEGORIES)) {
      const row = await prisma.category.upsert({
        where:  { slug },
        update: { sortOrder: c.sortOrder },
        create: { slug, name: c.name, description: c.description, sortOrder: c.sortOrder },
      })
      catIds[slug] = row.id
    }

    let created = 0, adopted = 0
    for (const p of items) {
      const data = {
        name:         p.name,
        shortDesc:    p.shortDesc,
        description:  p.description,
        price:        p.price,
        comparePrice: null,
        isOnSale:     false,
        salePercent:  null,
        saleLabel:    null,
        saleEndsAt:   null,
        sku:          p.sku,
        images:       p.images,
        categoryId:   catIds[p.category],
        isActive:     true,
        isFeatured:   p.featured,
        tags:         [...p.tags, SYNC_TAG],
        seoTitle:     `${p.name} | Buy Online Australia — Amazora`,
        seoDesc:      p.shortDesc.slice(0, 155),
        // stagger createdAt so "New Arrivals" keeps the catalog order
        createdAt:    new Date(Date.UTC(2026, 10, 27, 0, 0, 0) - p.sort * 1000),
      }
      const exists = await prisma.product.findUnique({ where: { slug: p.slug }, select: { id: true, tags: true } })
      if (exists && (exists.tags.includes(SYNC_TAG) || exists.tags.some(t => OLD_TAGS.includes(t)))) {
        // already synced once — keep any price/sale edits made in /admin/sales
        await prisma.product.update({ where: { slug: p.slug }, data: { isActive: true, images: p.images } })
        continue
      }
      if (exists) {
        // an older product used this slug — take it over with the new catalog data
        await prisma.product.update({ where: { slug: p.slug }, data })
        adopted++
        continue
      }
      await prisma.product.create({ data: { ...data, slug: p.slug, stock: 25 } })
      created++
    }

    // end the Black Friday sale: back to the catalog price, and swap the old marker tag
    const listPrice = new Map(items.map(i => [i.slug, i.price]))
    const synced = await prisma.product.findMany({
      where:  { slug: { in: items.map(i => i.slug) } },
      select: { id: true, slug: true, tags: true, saleLabel: true },
    })
    let ended = 0
    for (const row of synced) {
      const hadOldTag = row.tags.some(t => OLD_TAGS.includes(t))
      const isBlackFriday = row.saleLabel === 'Black Friday'
      if (!hadOldTag && !isBlackFriday) continue
      const tags = [...new Set([...row.tags.filter(t => !OLD_TAGS.includes(t)), SYNC_TAG])]
      await prisma.product.update({
        where: { id: row.id },
        data:  isBlackFriday
          ? { tags, price: listPrice.get(row.slug)!, comparePrice: null, isOnSale: false, salePercent: null, saleLabel: null, saleEndsAt: null }
          : { tags },
      })
      if (isBlackFriday) ended++
    }
    if (ended) console.log(`[catalog] Black Friday sale ended on ${ended} products (back to catalog price)`)

    // catalog price increase (see PRICE_CHANGE_OFFSETS)
    {
      const rows = await prisma.product.findMany({
        where:  { slug: { in: items.map(i => i.slug) } },
        select: { id: true, slug: true, price: true, comparePrice: true },
      })
      const cents = (n: unknown) => Math.round(Number(n) * 100)
      let raised = 0, custom = 0
      for (const row of rows) {
        const list = items.find(i => i.slug === row.slug)!.price
        const now = cents(row.price)
        if (now === cents(list)) continue
        const offset = PRICE_CHANGE_OFFSETS.find(o => now === cents(list - o))
        if (offset === undefined) { custom++; continue }
        await prisma.product.update({ where: { id: row.id }, data: { price: list } })
        raised++
      }
      if (raised) console.log(`[catalog] price change applied to ${raised} products`)
      if (custom) console.log(`[catalog] ${custom} products have a hand-set price and were left alone`)
    }

    // welcome coupon: 10% off a first order (first-order rule enforced in lib/coupons.ts).
    // Created once; later edits in the database (value, expiry, active) are kept.
    const welcome = await prisma.coupon.upsert({
      where:  { code: 'AMAZORA10' },
      create: { code: 'AMAZORA10', type: 'PERCENTAGE', value: 10, isActive: true },
      update: {},
    })
    console.log(`[catalog] coupon ${welcome.code}: ${Number(welcome.value)}% ${welcome.isActive ? 'active' : 'inactive'}`)

    const hidden = await prisma.product.updateMany({
      where: { slug: { notIn: items.map(i => i.slug) }, isActive: true },
      data:  { isActive: false, isFeatured: false },
    })

    console.log(`[catalog] ${items.length} catalog products (${created} new, ${adopted} updated), ${hidden.count} old products hidden`)
  } catch (err) {
    console.error('[catalog] sync failed — build continues with existing data:', err)
  } finally {
    await prisma.$disconnect().catch(() => {})
    await pool.end().catch(() => {})
  }
}

main()
