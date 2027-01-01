import sizes from './shots.json'

const SIZES: Record<string, number[]> = sizes

/** Capture de la démonstration. Sa taille est connue d'avance : la page ne saute pas. */
export function StepShot({ name, title, eager }: { name: string; title: string; eager?: boolean }) {
  const [width, height] = SIZES[name] ?? []
  return (
    <img
      src={`/captures/${name}.webp`}
      alt={`Écran de l’étape : ${title}`}
      width={width}
      height={height}
      loading={eager ? 'eager' : 'lazy'}
      className="mt-3 h-auto max-w-full rounded-xl border border-[#c3cddd] bg-white"
    />
  )
}
