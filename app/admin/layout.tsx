import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
}

// Checked here as well as in proxy.ts, so the admin pages stay protected even if a
// framework bug ever lets a request skip the proxy (Next.js had one before 16.4.6).
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { userId, sessionClaims } = await auth()
  if (!userId) redirect('/sign-in?redirect=/admin')
  const role = (sessionClaims?.metadata as Record<string, string> | undefined)?.role
  if (role !== 'admin') redirect('/')
  return children
}
