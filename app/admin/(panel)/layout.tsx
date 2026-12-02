import { redirect } from 'next/navigation'
import { isAdminRequest } from '@/lib/admin-auth'

// Checked here as well as in proxy.ts, so the admin pages stay protected even if a
// framework bug ever lets a request skip the proxy.
export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAdminRequest())) redirect('/admin/login')
  return children
}
