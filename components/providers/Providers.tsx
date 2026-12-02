'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { Toaster } from '@/components/ui/sonner'

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  )

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            // fully solid: phones have no backdrop blur, so any transparency shows the page through
            background: '#16130F',
            boxShadow: '0 12px 40px rgba(0,0,0,0.55)',
            border: '1px solid rgba(217,169,63,0.3)',
            color: '#F4ECDC',
            borderRadius: '14px',
            fontFamily: 'var(--font-jakarta)',
          },
          classNames: {
            description: '!text-[#C9BEA8]',
            actionButton: '!bg-[#D9A93F] !text-[#0B0A09] !font-semibold',
          },
        }}
      />
    </QueryClientProvider>
  )
}
