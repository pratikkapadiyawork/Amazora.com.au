/**
 * Product measurements shown under "Product Details".
 * Keyed by slug or slug prefix (a prefix covers every product whose slug starts with it).
 * Only real, measured sizes belong here — products without an entry simply show no size table.
 * Source of each entry is noted so it can be checked.
 */
export interface SizeRow { label: string; value: string }

const SIZES: { match: string; rows: SizeRow[]; note?: string }[] = [
  // 12" marble chess sets — board size from the product name/description
  { match: 'chess-', rows: [{ label: 'Board', value: '30 × 30 cm (12 in)' }] },
  // measurements printed on the supplier photo (image 2)
  {
    match: 'model-plane-british-airways-concorde',
    rows: [
      { label: 'Length',   value: '15.5 cm' },
      { label: 'Wingspan', value: '7 cm' },
      { label: 'Height',   value: '8 cm (on stand)' },
    ],
  },
]

export function sizeFor(slug: string): SizeRow[] | null {
  const exact = SIZES.find(s => s.match === slug)
  const prefix = SIZES.filter(s => slug.startsWith(s.match)).sort((a, b) => b.match.length - a.match.length)[0]
  return (exact ?? prefix)?.rows ?? null
}

/** tags used internally by the catalog sync; never shown to shoppers */
export const INTERNAL_TAGS = new Set(['amazora-catalog', 'black-friday'])
