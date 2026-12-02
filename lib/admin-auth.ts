import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'

/**
 * Guard for /api/admin/* routes. proxy.ts only protects the /admin pages, so every admin API
 * route must check the Clerk role itself (publicMetadata.role === 'admin', exposed to the
 * session token as `metadata`). Returns a response to send back, or null when allowed.
 */
export async function requireAdmin(): Promise<NextResponse | null> {
  const { userId, sessionClaims } = await auth()
  if (!userId) {
    return NextResponse.json({ error: 'Sign in to continue' }, { status: 401 })
  }
  const role = (sessionClaims?.metadata as Record<string, string> | undefined)?.role
  if (role !== 'admin') {
    return NextResponse.json({ error: 'Admin access only' }, { status: 403 })
  }
  return null
}
