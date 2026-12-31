import { useEffect, useRef, useState } from 'react'

const EVERY_MS = 200
const SIDE = 480
/** Une carte restée devant la caméra n'est lue qu'une fois. */
const FORGET_MS = 2_500

export type CameraState = 'starting' | 'ready' | 'refused' | 'missing'

/** Carré central de l'image : ce que montre le cadre à l'écran. */
function centerOf(video: HTMLVideoElement, canvas: HTMLCanvasElement): ImageData | null {
  const side = Math.min(video.videoWidth, video.videoHeight)
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!side || !context) return null
  const [left, top] = [(video.videoWidth - side) / 2, (video.videoHeight - side) / 2]
  context.drawImage(video, left, top, side, side, 0, 0, SIDE, SIDE)
  return context.getImageData(0, 0, SIDE, SIDE)
}

/**
 * Lit un QR avec la caméra arrière. Les images restent dans le téléphone.
 * La caméra s'éteint dès que `active` est faux ou que la page se ferme.
 * `isContinuous` : elle reste ouverte et lit les QR les uns après les autres.
 */
export function useQrScanner(
  active: boolean,
  onCode: (code: string) => void,
  isContinuous = false,
) {
  const video = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<CameraState>('starting')
  const report = useRef(onCode)
  useEffect(() => {
    report.current = onCode
  })

  useEffect(() => {
    if (!active) return
    let isOver = false
    let stream: MediaStream | undefined
    let timer: ReturnType<typeof setTimeout> | undefined

    const start = async () => {
      if (!navigator.mediaDevices) return setState('missing')
      try {
        const opened = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        })
        if (isOver) return opened.getTracks().forEach((track) => track.stop())
        stream = opened
        const [{ default: readQr }] = await Promise.all([import('jsqr'), show(opened)])
        if (isOver) return
        setState('ready')
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = SIDE
        let last = { code: '', seenAt: 0 }
        const look = () => {
          const image = video.current && centerOf(video.current, canvas)
          const found = image && readQr(image.data, SIDE, SIDE, { inversionAttempts: 'dontInvert' })
          if (isOver) return
          if (found?.data) {
            const seenAt = performance.now()
            const isNew = found.data !== last.code || seenAt - last.seenAt > FORGET_MS
            last = { code: found.data, seenAt }
            if (isNew) report.current(found.data)
            if (!isContinuous) return
          }
          timer = setTimeout(look, EVERY_MS)
        }
        look()
      } catch (error) {
        if (isOver) return
        const isRefused = error instanceof DOMException && error.name === 'NotAllowedError'
        setState(isRefused ? 'refused' : 'missing')
      }
    }
    const show = async (opened: MediaStream) => {
      if (!video.current) return
      video.current.srcObject = opened
      await video.current.play()
    }
    void start()
    return () => {
      isOver = true
      clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [active, isContinuous])

  return { video, state }
}
