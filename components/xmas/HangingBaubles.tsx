/** Three gold-and-red baubles hanging from the top of the hero. Static SVG with a slow CSS sway. */
const BAUBLES = [
  { x: 'left-[6%] md:left-[44%]', len: 70,  r: 13, fill: '#E11D2E', delay: '0s',    hideMobile: false },
  { x: 'left-[18%] md:left-[50%]', len: 120, r: 17, fill: '#D9A93F', delay: '-1.6s', hideMobile: true },
  { x: 'right-[8%] md:left-[56%] md:right-auto', len: 50,  r: 11, fill: '#F3D27A', delay: '-3.1s', hideMobile: false },
]

export function HangingBaubles() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-[1]">
      {BAUBLES.map((b, i) => (
        <svg
          key={i}
          className={`xmas-sway absolute top-0 ${b.x} ${b.hideMobile ? 'max-md:hidden' : ''}`}
          style={{ animationDelay: b.delay }}
          width={b.r * 2 + 4}
          height={b.len + b.r * 2 + 10}
          viewBox={`0 0 ${b.r * 2 + 4} ${b.len + b.r * 2 + 10}`}
        >
          <defs>
            <radialGradient id={`bauble-${i}`} cx="35%" cy="35%" r="70%">
              <stop offset="0%" stopColor="#FFF4D2" stopOpacity="0.9" />
              <stop offset="35%" stopColor={b.fill} />
              <stop offset="100%" stopColor="#1A1410" />
            </radialGradient>
          </defs>
          <line x1={b.r + 2} y1="0" x2={b.r + 2} y2={b.len} stroke="#D9A93F" strokeOpacity="0.55" strokeWidth="1" />
          <rect x={b.r - 3} y={b.len} width="10" height="7" rx="1.5" fill="#B8862B" />
          <circle cx={b.r + 2} cy={b.len + 7 + b.r} r={b.r} fill={`url(#bauble-${i})`} />
        </svg>
      ))}
    </div>
  )
}
