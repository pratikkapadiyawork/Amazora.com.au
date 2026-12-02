import { ImageResponse } from 'next/og'
import { readFile } from 'fs/promises'
import path from 'path'
import sharp from 'sharp'
import catalog from '@/lib/catalog-data.json'

/**
 * Link-preview card for a product (WhatsApp, iMessage, Facebook, X, Slack):
 * the product photo beside the Amazora logo, on the brand's black and gold.
 * Rendered from the catalog file and /public images at build time; a product the catalog
 * doesn't know (or a missing photo) still gets a logo-only card instead of an error.
 */
type CatalogItem = { slug: string; name: string; category: string; images: string[] }

export const runtime = 'nodejs'
export const alt = 'Amazora — premium gifts, Australia'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

// Prerender one card per catalog product at build time, while the photos are on disk
export function generateStaticParams() {
  return (catalog as CatalogItem[]).map(p => ({ slug: p.slug }))
}


const CATEGORY_LABEL: Record<string, string> = {
  'gifts': 'Unique Australian Gifts', 'leather': 'Leather & Accessories', 'mugs': 'Premium Mugs',
  'hip-flasks': 'Hip Flasks', 'ships': 'Ships, Planes & Models', 'ceramic': 'Ceramic & Glass Decor',
  'chess-sets': 'Marble Chess Sets', 'humidors': 'Humidors',
}

async function publicFileAsDataUri(publicPath: string, width: number, height: number, fit: 'cover' | 'contain') {
  const file = path.join(process.cwd(), 'public', publicPath.replace(/^\/+/, ''))
  const input = await readFile(file)
  const out = await sharp(input).rotate().resize(width, height, { fit, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    [fit === 'contain' ? 'png' : 'jpeg']({ quality: 82 }).toBuffer()
  return `data:image/${fit === 'contain' ? 'png' : 'jpeg'};base64,${out.toString('base64')}`
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const item = (catalog as CatalogItem[]).find(p => p.slug === slug)

  const logo = await publicFileAsDataUri('/brand/amazora-logo.png', 520, 122, 'contain').catch(() => null)
  const photo = item?.images[0]
    ? await publicFileAsDataUri(item.images[0], 560, 560, 'cover').catch(() => null)
    : null
  const name = item?.name ?? 'Premium gifts, curated for Australians'
  const category = item ? CATEGORY_LABEL[item.category] ?? '' : ''

  return new ImageResponse(
    (
      <div style={{
        width: '100%', height: '100%', display: 'flex', alignItems: 'center',
        background: 'radial-gradient(circle at 70% 30%, #2A2214 0%, #0B0A09 62%)', color: '#F4ECDC', padding: 35,
      }}>
        {photo && (
          <div style={{ display: 'flex', width: 560, height: 560, borderRadius: 28, overflow: 'hidden', border: '2px solid rgba(217,169,63,0.45)', flexShrink: 0 }}>
            <img src={photo} width={560} height={560} alt="" style={{ objectFit: 'cover' }} />
          </div>
        )}
        <div style={{
          display: 'flex', flexDirection: 'column', justifyContent: 'center', flex: 1,
          paddingLeft: photo ? 48 : 0, alignItems: photo ? 'flex-start' : 'center', textAlign: photo ? 'left' : 'center',
        }}>
          {logo
            ? <img src={logo} width={photo ? 440 : 620} height={photo ? 103 : 145} alt="" />
            : <div style={{ fontSize: 72, color: '#E9C46A', letterSpacing: 8 }}>AMAZORA</div>}
          <div style={{ display: 'flex', width: photo ? 520 : 760, height: 2, background: 'linear-gradient(90deg, rgba(217,169,63,0.7), rgba(217,169,63,0))', margin: '30px 0 26px' }} />
          {category && <div style={{ fontSize: 24, color: '#D9A93F', marginBottom: 10 }}>{category}</div>}
          <div style={{ fontSize: name.length > 48 ? 40 : 48, lineHeight: 1.15, fontWeight: 700, color: '#F4ECDC', maxWidth: photo ? 520 : 900 }}>
            {name}
          </div>
          <div style={{ fontSize: 24, color: '#C9BEA8', marginTop: 26 }}>Free delivery in Australia over A$99 · amazora.com.au</div>
        </div>
      </div>
    ),
    size,
  )
}
