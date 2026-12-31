import { useMemo } from 'react'
import { encode } from 'uqr'

/** QR dessiné dans la page : le code d'une salle ou d'une carte ne part vers aucun autre site. */
export function QrCode({ code, label }: { code: string; label: string }) {
  const { size, path } = useMemo(() => {
    // Quatre cases blanches autour : sans elles, certains téléphones ne lisent pas le QR
    const { data, size } = encode(code, { ecc: 'M', border: 4 })
    const cells = data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')))
    return { size, path: cells.join('') }
  }, [code])
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="w-full bg-white"
    >
      <path d={path} fill="#000" />
    </svg>
  )
}
