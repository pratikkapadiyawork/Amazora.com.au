import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Admin login for /admin (2 Dec 2026). One username + password, set in Vercel:
 *   ADMIN_USERNAME        optional, defaults to "admin"
 *   ADMIN_PASSWORD        required — admin login is switched off until it is set
 *   ADMIN_SESSION_SECRET  random value that signs the login cookie
 *
 * The cookie is "<username>.<expiry>.<signature>". The signature uses the secret AND the password,
 * so changing ADMIN_PASSWORD (and redeploying) signs every device out.
 * Used by proxy.ts (Node.js runtime), the admin layout and every /api/admin route.
 */

export const ADMIN_COOKIE = 'amz_admin'
export const SESSION_DAYS = 7

export function adminConfigured(): boolean {
  return !!process.env.ADMIN_PASSWORD && !!process.env.ADMIN_SESSION_SECRET
}

function adminUsername() {
  return (process.env.ADMIN_USERNAME ?? 'admin').trim()
}

function signingKey() {
  return `${process.env.ADMIN_SESSION_SECRET ?? ''}:${process.env.ADMIN_PASSWORD ?? ''}`
}

const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest()

/** Constant-time comparison of two strings of any length. */
function sameText(a: string, b: string) {
  return timingSafeEqual(sha(a), sha(b))
}

export function checkCredentials(username: string, password: string): boolean {
  if (!adminConfigured()) return false
  // Evaluate both so a wrong username takes as long as a wrong password
  const userOk = sameText(username.trim().toLowerCase(), adminUsername().toLowerCase())
  const passOk = sameText(password, process.env.ADMIN_PASSWORD!)
  return userOk && passOk
}

function sign(payload: string) {
  return createHmac('sha256', signingKey()).update(payload).digest('base64url')
}

export function createSessionToken(now = Date.now()): { token: string; maxAge: number } {
  const maxAge = SESSION_DAYS * 86400
  const payload = `${Buffer.from(adminUsername()).toString('base64url')}.${Math.floor(now / 1000) + maxAge}`
  return { token: `${payload}.${sign(payload)}`, maxAge }
}

export function verifySessionToken(token: string | undefined | null, now = Date.now()): boolean {
  if (!token || !adminConfigured()) return false
  const parts = token.split('.')
  if (parts.length !== 3) return false
  const [user, exp, sig] = parts
  const payload = `${user}.${exp}`
  if (!sameText(sig, sign(payload))) return false
  if (!/^\d+$/.test(exp) || Number(exp) * 1000 < now) return false
  return Buffer.from(user, 'base64url').toString() === adminUsername()
}

/** Cookie options: Secure on https; strict same-site so other sites can't use the session. */
export function cookieOptions(secure: boolean, maxAge: number) {
  return { httpOnly: true, secure, sameSite: 'strict' as const, path: '/', maxAge }
}
