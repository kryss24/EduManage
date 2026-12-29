import type { CSSProperties } from 'react'
import type { DocumentTemplateDto, ZoneDto } from '../../api/types/documentTemplates'

export type Paper = Pick<DocumentTemplateDto, 'width' | 'height'>

const MM_PER_POINT = 25.4 / 72
const LINE = 1.25

export const zoneStyle = (zone: ZoneDto, paper: Paper): CSSProperties => ({
  left: `${(zone.x / paper.width) * 100}%`,
  top: `${(zone.y / paper.height) * 100}%`,
  width: `${(zone.width / paper.width) * 100}%`,
  height: `${(zone.height / paper.height) * 100}%`,
})

/** Taille du texte en proportion de la page (`cqw`) : juste à tous les zooms. */
export function textStyle(zone: ZoneDto, paper: Paper): CSSProperties {
  const height = zone.key === 'marks' ? (zone.row_height ?? 7) : zone.height
  const size = Math.min(zone.size * MM_PER_POINT, height / LINE)
  return {
    fontSize: `${(size / paper.width) * 100}cqw`,
    lineHeight: LINE,
    fontWeight: zone.bold ? 700 : 400,
    textAlign: zone.align,
    color: zone.color,
  }
}
