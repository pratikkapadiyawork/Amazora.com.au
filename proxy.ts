import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse }                         from 'next/server'
import { ADMIN_COOKIE, verifySessionToken }     from '@/lib/admin-session'

const isAdmin      = createRouteMatcher(['/admin(.*)'])
const isAdminApi   = createRouteMatcher(['/api/admin(.*)'])
// The admin login page and its API must be reachable without a session
const isAdminLogin = createRouteMatcher(['/admin/login', '/api/admin/login', '/api/admin/logout'])
// /account itself shows a sign-in card when signed out; deeper account pages need a session
const isAccount  = createRouteMatcher(['/account/(.*)'])

export default clerkMiddleware(async (auth, req) => {
  // Admin area: its own username/password login (lib/admin-session.ts), separate from customer accounts
  if ((isAdmin(req) || isAdminApi(req)) && !isAdminLogin(req)) {
    const signedIn = verifySessionToken(req.cookies.get(ADMIN_COOKIE)?.value)
    if (!signedIn) {
      if (isAdminApi(req)) return NextResponse.json({ error: 'Sign in to continue' }, { status: 401 })
      const login = new URL('/admin/login', req.url)
      if (req.nextUrl.pathname !== '/admin') login.searchParams.set('next', req.nextUrl.pathname)
      return NextResponse.redirect(login)
    }
  }
  if (isAdmin(req) || isAdminApi(req)) return NextResponse.next()

  const { userId } = await auth()

  if (isAccount(req) && !userId) {
    const redirect = encodeURIComponent(req.nextUrl.pathname)
    return NextResponse.redirect(new URL(`/sign-in?redirect_url=${redirect}`, req.url))
  }

  return NextResponse.next()
})

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
