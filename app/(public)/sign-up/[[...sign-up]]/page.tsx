import { SignUp } from '@clerk/nextjs'
import type { Metadata } from 'next'
import { AuthFallback } from '@/components/account/AuthFallback'

export const metadata: Metadata = {
  title: 'Create Account',
  robots: { index: false, follow: false },
}

export default function SignUpPage() {
  return (
    <div className="min-h-[70svh] flex flex-col items-center justify-center py-10 px-4">
      <AuthFallback />
      <SignUp
        routing="path"
        path="/sign-up"
        signInUrl="/sign-in"
        fallbackRedirectUrl="/account"
        appearance={{
          variables: {
            colorPrimary:       '#D9A93F',
            colorBackground:    '#141210',
            colorForeground:          '#F4ECDC',
            colorMutedForeground: '#A99F8C',
            colorInput: '#1C1916',
            colorInputForeground:     '#F4ECDC',
            borderRadius:       '12px',
          },
          elements: {
            rootBox: 'w-full max-w-[400px]',
            cardBox: 'w-full shadow-[0_20px_60px_rgba(0,0,0,0.5)] border border-[#D9A93F]/20 rounded-2xl',
            card: 'bg-[#141210]',
            footer: 'bg-[#100E0C]',
            headerTitle: 'font-display',
          },
        }}
      />
    </div>
  )
}
