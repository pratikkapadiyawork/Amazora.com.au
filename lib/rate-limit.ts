/**
 * Small per-instance rate limiter for public form endpoints (contact, newsletter).
 * Serverless instances don't share memory, so this slows down scripted abuse rather than
 * guaranteeing a hard limit; add a Vercel Firewall rate-limit rule for a global cap.
 */
const hits = new Map<string, number[]>()

export function rateLimited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now()
  const recent = (hits.get(key) ?? []).filter(t => now - t < windowMs)
  recent.push(now)
  hits.set(key, recent)
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (!v.some(t => now - t < windowMs)) hits.delete(k)
  }
  return recent.length > max
}

export function clientIp(req: Request): string {
  return req.headers.get('x-real-ip')
    ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    ?? 'unknown'
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}
