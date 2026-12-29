/**
 * Couleur du papier autour d'une zone, pour effacer sans laisser de trace.
 * Prise sur le contour : le texte à effacer est au milieu.
 */
export type CoverSampler = (zone: { x: number; y: number; width: number; height: number }) => string

const WIDTH = 420
const POINTS = 24

export function createCoverSampler(image: HTMLImageElement, paperWidth: number): CoverSampler {
  const height = Math.round((WIDTH * image.naturalHeight) / image.naturalWidth)
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context || !height) return () => '#ffffff'
  context.drawImage(image, 0, 0, WIDTH, height)
  const { data } = context.getImageData(0, 0, WIDTH, height)
  const scale = WIDTH / paperWidth

  return (zone) => {
    const left = zone.x * scale - 1
    const top = zone.y * scale - 1
    const right = left + zone.width * scale + 2
    const bottom = top + zone.height * scale + 2
    const found: [number, number, number][] = []
    const read = (x: number, y: number) => {
      const column = Math.min(WIDTH - 1, Math.max(0, Math.round(x)))
      const row = Math.min(height - 1, Math.max(0, Math.round(y)))
      const start = (row * WIDTH + column) * 4
      found.push([data[start]!, data[start + 1]!, data[start + 2]!])
    }
    for (let i = 0; i <= POINTS; i++) {
      const x = left + ((right - left) * i) / POINTS
      const y = top + ((bottom - top) * i) / POINTS
      read(x, top)
      read(x, bottom)
      read(left, y)
      read(right, y)
    }
    // La médiane ignore les traits et les lettres que le contour traverse
    const middle = (channel: 0 | 1 | 2) =>
      found.map((color) => color[channel]).sort((a, b) => a - b)[Math.floor(found.length / 2)]!
    return `#${([0, 1, 2] as const).map((c) => middle(c).toString(16).padStart(2, '0')).join('')}`
  }
}
