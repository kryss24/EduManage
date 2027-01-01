import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../components/ui'
import { GuideSteps } from './GuideSteps'
import type { Guide } from './types'

/** Prépare une copie hors de la page, attend ses images, puis ouvre l'impression. */
export function PrintGuides({ guides, children }: { guides: Guide[]; children: ReactNode }) {
  const [printing, setPrinting] = useState(false)
  const sheet = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!printing) return
    let cancelled = false
    const images = [...(sheet.current?.querySelectorAll('img') ?? [])]
    // Une image qui manque ne bloque pas l'impression du texte
    void Promise.allSettled(images.map((image) => image.decode())).then(() => {
      if (cancelled) return
      window.print()
      setPrinting(false)
    })
    return () => {
      cancelled = true
    }
  }, [printing])

  return (
    <>
      <Button
        variant="secondary"
        className="min-h-11"
        isLoading={printing}
        onClick={() => setPrinting(true)}
      >
        {children}
      </Button>
      {printing &&
        createPortal(
          <div ref={sheet} className="receipt-print" aria-hidden="true">
            {guides.map((guide) => (
              <article key={guide.slug} className="guide-print">
                <h1 className="text-2xl font-bold">{guide.title}</h1>
                <p className="mb-6">{guide.subtitle}</p>
                <GuideSteps guide={guide} eager />
              </article>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}
