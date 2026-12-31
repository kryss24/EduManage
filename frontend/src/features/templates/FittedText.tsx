import { useLayoutEffect, useRef } from 'react'

/** En dessous, le texte ne se lirait plus : il est coupé, comme dans le PDF. */
const SMALLEST = 0.6

/** Texte trop long pour sa zone : réduit, comme sur le document imprimé. */
export function FittedText({ text }: { text?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const element = ref.current!
    element.style.fontSize = ''
    const { clientWidth, scrollWidth } = element
    if (scrollWidth > clientWidth) {
      element.style.fontSize = `${Math.max(SMALLEST, clientWidth / scrollWidth)}em`
    }
  }, [text])
  return (
    <span ref={ref} className="w-full overflow-hidden text-ellipsis">
      {text}
    </span>
  )
}
