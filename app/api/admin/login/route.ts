import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { ADMIN_COOKIE, adminConfigured, checkCredentials, cookieOptions, createSessionToken } from '@/lib/admin-session'
import { clientIp, rateLimited } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const Body = z.object({
  username: z.string().max(100),
  password: z.string().max(200),
})

const isHttps = (req: NextRequest) =>
  req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https'

/** POST /api/admin/login — the only /api/admin route that works without a session. */
export async function POST(req: NextRequest) {
  if (!adminConfigured()) {
    return NextResponse.json({ error: 'Admin login is not set up yet. Add ADMIN_PASSWORD in Vercel and redeploy.' }, { status: 503 })
  }

  const ip = clientIp(req)
  // 8 tries per 15 minutes per address, 30 per 15 minutes overall (per server instance)
  if (rateLimited(`admin-login:${ip}`, 8, 15 * 60_000) || rateLimited('admin-login:all', 30, 15 * 60_000)) {
    return NextResponse.json({ error: 'Too many attempts. Wait 15 minutes and try again.' }, { status: 429 })
  }

  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success || !checkCredentials(parsed.data.username, parsed.data.password)) {
    await new Promise(r => setTimeout(r, 700)) // slows down guessing
    return NextResponse.json({ error: 'Wrong username or password.' }, { status: 401 })
  }

  const { token, maxAge } = createSessionToken()
  const res = NextResponse.json({ ok: true })
  res.cookies.set(ADMIN_COOKIE, token, cookieOptions(isHttps(req), maxAge))
  return res
}
