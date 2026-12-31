import { apiFetch } from '../client'
import type { CardStateDto, OfflineWeekDto } from '../types/badges'

const BASE = '/badges/'

export const getPupilCard = (student: string) =>
  apiFetch<CardStateDto>(`${BASE}students/${student}/`)

/** L'ancienne carte est refusée aussitôt ; la nouvelle reste à imprimer. */
export const replacePupilCard = ({ student, remark }: { student: string; remark: string }) =>
  apiFetch<CardStateDto>(`${BASE}students/${student}/replace/`, {
    method: 'POST',
    body: { remark },
  })

export const getOfflineWeek = () => apiFetch<OfflineWeekDto>(`${BASE}offline/`)
