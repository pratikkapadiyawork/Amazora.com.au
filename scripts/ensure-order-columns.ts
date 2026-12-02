/**
 * Order fulfilment columns — runs before `next build` (2 Dec 2026).
 *
 * The /admin/orders dashboard needs two nullable columns on "Order":
 *   confirmedAt    — seller accepted the order (Pending → Ready to ship)
 *   labelPrintedAt — first time a shipping label was downloaded
 *
 * This project has no migrations folder (schema was pushed), so the columns are added here with
 * ADD COLUMN IF NOT EXISTS: additive, nullable, instant in Postgres, and safe to run on every build.
 *
 * Unlike the catalog sync, this one FAILS the build if the columns can't be confirmed on a Vercel
 * build with a database: the new Prisma client reads these columns on every order query, so a
 * deployment must never go live without them (a failed build keeps the current site live).
 *
 * Skipped when there is no DATABASE_URL (local builds). Force locally with ENSURE_SCHEMA=1.
 */
import { Pool } from 'pg'

async function main() {
  const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL
  const onVercel = process.env.VERCEL === '1' || process.env.ENSURE_SCHEMA === '1'
  if (!url || !onVercel) {
    console.log('[order-columns] skipped (no database or not a Vercel build)')
    return
  }

  const pool = new Pool({ connectionString: url.replace(/sslmode=(prefer|require|verify-ca)\b/, 'sslmode=verify-full') })
  try {
    await pool.query(`ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "confirmedAt" TIMESTAMP(3)`)
    await pool.query(`ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "labelPrintedAt" TIMESTAMP(3)`)
    const { rows } = await pool.query(
      `SELECT column_name FROM information_schema.columns
        WHERE table_name = 'Order' AND column_name IN ('confirmedAt', 'labelPrintedAt')`,
    )
    if (rows.length !== 2) throw new Error(`expected 2 fulfilment columns, found ${rows.length}`)
    console.log('[order-columns] confirmedAt and labelPrintedAt present')
  } finally {
    await pool.end()
  }
}

main().catch(err => {
  console.error('[order-columns] FAILED — stopping the build so the live site keeps running:', err)
  process.exit(1)
})
