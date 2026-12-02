import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { ADMIN_COOKIE, verifySessionToken } from '@/lib/admin-session'

/** True when this request carries a valid admin login cookie (see lib/admin-session.ts). */
export async function isAdminRequest(): Promise<boolean> {
  const jar = await cookies()
  return verifySessionToken(jar.get(ADMIN_COOKIE)?.value)
}

/**
 * Guard for /api/admin/* routes. proxy.ts checks first; every route checks again here.
 * Returns a response to send back, or null when allowed.
 */
export async function requireAdmin(): Promise<NextResponse | null> {
  if (await isAdminRequest()) return null
  return NextResponse.json({ error: 'Sign in to continue' }, { status: 401 })
}
