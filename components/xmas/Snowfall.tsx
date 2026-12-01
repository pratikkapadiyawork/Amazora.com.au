/**
 * Light Christmas snowfall: a handful of gold-white flakes, pure CSS (transform + opacity only,
 * so it runs on the compositor and never touches scrolling). 8 flakes on phones, 16 on desktop.
 * Hidden for reduced-motion users. Server component: no JavaScript is shipped.
 */
const FLAKES = Array.from({ length: 16 }, (_, i) => {
  // fixed pseudo-random spread so server and client markup always match
  const r = (n: number) => ((Math.sin((i + 1) * n) + 1) / 2)
  return {
    left: `${(i * 6.25 + r(12.9898) * 5).toFixed(2)}%`,
    size: 3 + Math.round(r(78.233) * 4),
    duration: 14 + Math.round(r(39.425) * 12),
    delay: -Math.round(r(93.989) * 26),
    drift: Math.round((r(4.1414) - 0.5) * 60),
    char: i % 3 === 0,
  }
})

export function Snowfall() {
  return (
    <div aria-hidden="true" className="xmas-snow pointer-events-none fixed inset-0 z-[2] overflow-hidden">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className={`xmas-flake ${f.char ? 'xmas-flake-char' : ''} ${i >= 8 ? 'max-md:hidden' : ''}`}
          style={{
            left: f.left,
            width: f.char ? undefined : f.size,
            height: f.char ? undefined : f.size,
            fontSize: f.char ? f.size * 3 : undefined,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
            ['--drift' as string]: `${f.drift}px`,
          }}
        >
          {f.char ? '❄' : null}
        </span>
      ))}
    </div>
  )
}
