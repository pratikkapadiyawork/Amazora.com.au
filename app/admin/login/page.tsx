import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { isAdminRequest } from '@/lib/admin-auth'
import { adminConfigured } from '@/lib/admin-session'
import { AdminLoginForm } from '@/components/admin/AdminLoginForm'

export const metadata: Metadata = {
  title: { absolute: 'Sign in · Amazora admin' },
  robots: { index: false, follow: false },
}

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  // only ever return to an admin page on this site
  const target = next && /^\/admin(\/[\w\-/]*)?$/.test(next) && !next.startsWith('/admin/login') ? next : '/admin/orders'
  if (await isAdminRequest()) redirect(target)
  return <AdminLoginForm next={target} configured={adminConfigured()} />
}
