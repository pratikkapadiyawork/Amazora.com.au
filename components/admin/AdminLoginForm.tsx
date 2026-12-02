'use client'

import { useState } from 'react'
import { Eye, EyeOff, Lock } from 'lucide-react'

export function AdminLoginForm({ next, configured }: { next: string; configured: boolean }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      if (res.ok) { window.location.assign(next); return }
      const body = await res.json().catch(() => null) as { error?: string } | null
      setError(body?.error ?? 'Sign-in failed. Try again.')
    } catch {
      setError('No connection. Check your internet and try again.')
    } finally { setBusy(false) }
  }

  const field = 'mt-1 w-full rounded-lg border border-[#D3D4DA] bg-[#fff] px-3 py-2.5 text-[#1F1F22] focus:border-[#C9962E] focus:outline-none focus:ring-2 focus:ring-[#C9962E]/25'

  return (
    <div className="amz-admin flex min-h-dvh items-center justify-center bg-[#F4F5F7] px-4 py-10 text-[#1F1F22]" style={{ fontFamily: 'var(--font-jakarta), system-ui, sans-serif' }}>
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/amazora-icon.svg" alt="" width={48} height={48} className="h-12 w-12 rounded-xl bg-black p-1.5" />
          <h1 className="text-[22px] font-bold text-[#1F1F22]" style={{ fontFamily: 'var(--font-jakarta)', letterSpacing: 0 }}>Amazora admin</h1>
        </div>

        <form onSubmit={submit} className="rounded-2xl border border-[#E3E4E8] bg-[#fff] p-6 shadow-sm">
          {!configured && (
            <p className="mb-4 rounded-lg bg-[#FFF1CF] px-3 py-2 text-[13px] text-[#7A4F00]">
              Admin login isn&apos;t switched on yet: add <b>ADMIN_PASSWORD</b> in Vercel, then redeploy.
            </p>
          )}
          <label className="block text-[13px] font-semibold" htmlFor="admin-user">Username</label>
          <input id="admin-user" className={field} autoComplete="username" autoCapitalize="none" spellCheck={false} required
            value={username} onChange={e => setUsername(e.target.value)} />

          <label className="mt-4 block text-[13px] font-semibold" htmlFor="admin-pass">Password</label>
          <div className="relative">
            <input id="admin-pass" type={show ? 'text' : 'password'} className={`${field} pr-11`} autoComplete="current-password" required
              value={password} onChange={e => setPassword(e.target.value)} />
            <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'}
              className="absolute right-1.5 top-1/2 mt-0.5 -translate-y-1/2 rounded-md p-2 text-[#6B6C72] hover:bg-[#F4F5F7]">
              {show ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>

          {error && <p role="alert" className="mt-3 text-[13px] font-semibold text-[#B3261E]">{error}</p>}

          <button type="submit" disabled={busy || !configured}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-black px-4 py-2.5 text-[15px] font-semibold text-white hover:bg-[#2B2B2F] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9962E]">
            <Lock size={16} aria-hidden />{busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p className="mt-4 text-center text-[12px] text-[#6B6C72]">Stays signed in on this device for 7 days.</p>
      </div>
    </div>
  )
}
