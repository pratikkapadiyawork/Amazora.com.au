import type { NextConfig } from 'next'
import path               from 'path'

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve(__dirname),
  },

  compress: true,

  // The product link-preview card reads its photo from /public while the site builds. Keep the
  // 1 GB of product photos out of the serverless bundle (Vercel caps functions at 250 MB).
  // Product photos are served as static files; no server function needs them at runtime.
  outputFileTracingExcludes: {
    '**/*': ['public/catalog/**', 'public/products/**'],
  },

  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 86400,
    remotePatterns: [
      { protocol: 'https', hostname: 'res.cloudinary.com' },
      { protocol: 'https', hostname: '**.cloudinary.com'  },
    ],
    unoptimized: process.env.NODE_ENV === 'development',
  },

  async headers() {
    const security = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
    ]
    return [
      {
        source: '/(.*)',
        headers: security,
      },
      {
        // order data must never be cached by a browser, proxy or CDN, or indexed
        source: '/(admin|api/admin)(.*)',
        headers: [
          { key: 'Cache-Control', value: 'no-store' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/_next/static/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
    ]
  },
}

export default nextConfig
