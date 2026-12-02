import { NextResponse } from 'next/server'
import { Resend } from 'resend'
import { z } from 'zod'
import { SITE } from '@/lib/constants'
import { clientIp, escapeHtml, rateLimited } from '@/lib/rate-limit'

const Body = z.object({
  name:    z.string().trim().min(1).max(100),
  email:   z.string().trim().email().max(254),
  subject: z.string().trim().max(150).optional().nullable(),
  message: z.string().trim().min(1).max(5000),
})

export async function POST(req: Request) {
  try {
    if (rateLimited(`contact:${clientIp(req)}`, 5, 10 * 60_000)) {
      return NextResponse.json({ error: 'Too many messages. Please try again in a few minutes.' }, { status: 429 })
    }

    const parsed = Body.safeParse(await req.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: 'Name, a valid email and a message are required.' }, { status: 400 })
    }
    const { name, email, subject, message } = parsed.data

    const resendKey = process.env.RESEND_API_KEY
    if (!resendKey) {
      console.error('RESEND_API_KEY not configured')
      return NextResponse.json({ error: 'Email service not configured.' }, { status: 503 })
    }

    const resend = new Resend(resendKey)
    const to = process.env.CONTACT_EMAIL ?? SITE.support
    // one line only: no header tricks via the subject
    const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ').slice(0, 150)

    const { error: sendError } = await resend.emails.send({
      from:    process.env.RESEND_FROM_EMAIL ?? 'Amazora <onboarding@resend.dev>',
      to:      [to],
      replyTo: email,
      subject: subject ? `[Amazora] ${oneLine(subject)}` : `[Amazora] Contact from ${oneLine(name)}`,
      // everything the visitor typed is escaped, so it shows as text and can't inject links or markup
      html: `
        <h2>New contact message</h2>
        <p><strong>Name:</strong> ${escapeHtml(name)}</p>
        <p><strong>Email:</strong> ${escapeHtml(email)}</p>
        <p><strong>Subject:</strong> ${escapeHtml(subject || 'General enquiry')}</p>
        <p><strong>Message:</strong></p>
        <p>${escapeHtml(message).replace(/\n/g, '<br>')}</p>
      `,
      text: `Name: ${name}\nEmail: ${email}\nSubject: ${subject || 'General enquiry'}\n\n${message}`,
    })

    // Resend reports failures in the response instead of throwing; without this check a lost
    // message looked "sent" to the customer
    if (sendError) {
      console.error('Contact form: Resend rejected the email:', sendError)
      return NextResponse.json({ error: 'Your message could not be sent. Please email us directly.' }, { status: 502 })
    }

    return NextResponse.json({ success: true })
  } catch (err) {
    console.error('Contact form error:', err)
    return NextResponse.json({ error: 'Failed to send message.' }, { status: 500 })
  }
}
