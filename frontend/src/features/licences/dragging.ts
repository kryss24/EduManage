import type { DragEvent } from 'react'
import type { LicenceItem } from './composition'

export interface Dragged {
  item: LicenceItem
  /** Licence d'où vient l'élément ; absent s'il vient de la liste de gauche. */
  from?: string
}

export type OnDrag = (dragged: Dragged | null) => void

export const dragProps = (dragged: Dragged, onDrag: OnDrag) => ({
  draggable: true,
  onDragStart: (event: DragEvent) => {
    event.dataTransfer.effectAllowed = 'move'
    // Firefox ne commence rien sans donnée
    event.dataTransfer.setData('text/plain', '')
    // Chrome annule le glissement si la page change pendant cet événement
    setTimeout(() => onDrag(dragged))
  },
  onDragEnd: () => setTimeout(() => onDrag(null)),
})
