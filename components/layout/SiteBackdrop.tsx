/**
 * Calm, static black-and-gold page background (no animation, no WebGL).
 * One fixed layer: soft gold light from the top-right, a faint Black Friday red glow
 * bottom-left, and a single thin gold octagon echoing the logo.
 */
const oct = (cx: number, cy: number, r: number) =>
  Array.from({ length: 8 }, (_, i) => {
    const a = ((22.5 + 45 * i) * Math.PI) / 180
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`
  }).join(' ')

export function SiteBackdrop() {
  return (
    <div aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#0B0A09]">
      <div className="absolute -top-[25vh] -right-[20vw] w-[90vw] h-[90vw] max-w-[1100px] max-h-[1100px] rounded-full bg-[radial-gradient(closest-side,rgba(217,169,63,0.16),transparent)]" />
      <div className="absolute -bottom-[30vh] -left-[25vw] w-[80vw] h-[80vw] max-w-[900px] max-h-[900px] rounded-full bg-[radial-gradient(closest-side,rgba(225,29,46,0.08),transparent)]" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,10,9,0)_0%,rgba(11,10,9,0.55)_100%)]" />
      <svg className="absolute right-[-6vw] top-[8vh] w-[46vw] max-w-[620px] opacity-[0.07]" viewBox="0 0 200 200">
        <polygon points={oct(100, 100, 96)} fill="none" stroke="#F3D27A" strokeWidth="0.6" />
        <polygon points={oct(100, 100, 82)} fill="none" stroke="#F3D27A" strokeWidth="0.3" />
      </svg>
    </div>
  )
}
