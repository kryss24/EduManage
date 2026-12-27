/** Six points : « ceci se déplace ». */
export function Grip() {
  return (
    <svg viewBox="0 0 8 14" className="h-3.5 w-2 shrink-0 text-[#8494ad]" aria-hidden="true">
      {[2, 7, 12].flatMap((y) =>
        [2, 6].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.2" fill="currentColor" />),
      )}
    </svg>
  )
}

export function SoonTag() {
  return (
    <span className="shrink-0 rounded bg-[#fff0e5] px-1.5 py-0.5 text-xs font-semibold text-[#8a3500]">
      Bientôt
    </span>
  )
}
