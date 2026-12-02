import { NextRequest, NextResponse } from 'next/server'
import { ADMIN_COOKIE, cookieOptions } from '@/lib/admin-session'

export const dynamic = 'force-dynamic'

/** POST /api/admin/logout — clears the admin cookie on this device. */
export async function POST(req: NextRequest) {
  const res = NextResponse.json({ ok: true })
  const https = req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https'
  res.cookies.set(ADMIN_COOKIE, '', cookieOptions(https, 0))
  return res
}
