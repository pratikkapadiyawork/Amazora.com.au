import type { Metadata }     from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { prisma }            from '@/lib/db'
import { ProductDetail }     from '@/components/shop/ProductDetail'
import { ProductCard }       from '@/components/shop/ProductCard'
import { productJsonLd, productKeywords, SITE_URL } from '@/lib/seo'
import type { ProductCard as T } from '@/types'
import { AnimeGrid } from '@/components/motion/AnimeGrid'

export const revalidate = 3600

export async function generateStaticParams() {
  const products = await prisma.product.findMany({
    where:  { isActive: true },
    select: { slug: true },
  })
  return products.map(p => ({ slug: p.slug }))
}

interface PageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const product  = await prisma.product.findUnique({
    where: { slug },
    select: {
      name: true, shortDesc: true, images: true, seoTitle: true, seoDesc: true,
      seoKeywords: true, tags: true, category: { select: { name: true } },
    },
  }).catch(() => null)

  if (!product) return { title: 'Product Not Found | Amazora' }

  const keywords = productKeywords({
    name: product.name,
    tags: product.tags,
    categoryName: product.category.name,
    seoKeywords: product.seoKeywords,
  })

  return {
    title:       product.seoTitle ?? `${product.name} | Buy Online Australia — Amazora`,
    description: product.seoDesc  ?? product.shortDesc ?? `Shop ${product.name} at Amazora Australia. Premium quality, fast delivery.`,
    keywords,
    alternates:  { canonical: `${SITE_URL}/shop/${slug}` },
    // og:image is the branded card from ./opengraph-image.tsx (product photo + Amazora logo)
    openGraph: {
      type:   'website',
      siteName: 'Amazora',
      title:  `${product.name} | Amazora Australia`,
      description: product.seoDesc ?? product.shortDesc ?? undefined,
      url: `${SITE_URL}/shop/${slug}`,
      locale: 'en_AU',
    },
    twitter: {
      card:  'summary_large_image',
      title: `${product.name} | Amazora Australia`,
      description: product.seoDesc ?? product.shortDesc ?? undefined,
    },
  }
}

export default async function ProductPage({ params }: PageProps) {
  const { slug } = await params

  const [product] = await Promise.all([
    prisma.product.findUnique({
      where:   { slug, isActive: true },
      include: {
        category: true,
        reviews:  {
          where:   { isApproved: true },
          orderBy: { createdAt: 'desc' },
          take:    10,
        },
        variants: true,
      },
    }).catch(() => null),
  ])

  if (!product) {
    // retired product from the old catalogue → send shoppers to its collection instead of a 404
    const old = await prisma.product.findUnique({
      where:  { slug },
      select: { category: { select: { slug: true } } },
    }).catch(() => null)
    if (old) permanentRedirect(`/category/${old.category.slug}`)
    notFound()
  }

  // Fetch related products after we have the product
  const relatedProducts = await prisma.product.findMany({
    where:   { categoryId: product.categoryId, isActive: true, NOT: { id: product.id } },
    include: {
      category: { select: { id: true, name: true, slug: true } },
      reviews:  { where: { isApproved: true }, select: { rating: true } },
    },
    take:    4,
    orderBy: { isFeatured: 'desc' },
  }).catch(() => [] as T[])

  // Increment view count (fire and forget)
  prisma.product.update({
    where: { id: product.id },
    data:  { viewCount: { increment: 1 } },
  }).catch(() => null)

  const ld = productJsonLd({
    name:        product.name,
    slug:        product.slug,
    description: product.shortDesc ?? product.description.slice(0, 320),
    price:       Number(product.price),
    images:      product.images,
    sku:         product.sku,
    categoryName: product.category.name,
  })

  return (
    <div className="min-h-screen bg-brand-cream">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }}
      />
      <ProductDetail product={product} />

      {relatedProducts.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 py-16">
          <h2 className="text-2xl font-bold text-brand-navy mb-8">You might also like</h2>
          <AnimeGrid className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
            {(relatedProducts as T[]).map(p => (
              <ProductCard key={p.id} product={p} />
            ))}
          </AnimeGrid>
        </section>
      )}
    </div>
  )
}
