import type { Metadata } from 'next'
import { OrdersDashboard } from '@/components/admin/orders/OrdersDashboard'
import { STAGES, type Stage } from '@/lib/orders/stages'

export const metadata: Metadata = {
  title: { absolute: 'Orders · Amazora admin' },
  robots: { index: false, follow: false },
}

// Access is enforced in proxy.ts (/admin requires a Clerk user with role "admin");
// every API route the dashboard calls checks the role again.
export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<{ stage?: string }> }) {
  const { stage } = await searchParams
  const initialStage = (STAGES as readonly string[]).includes(stage ?? '') ? (stage as Stage) : 'pending'
  return <OrdersDashboard initialStage={initialStage} />
}
