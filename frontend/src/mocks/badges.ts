import type { Doubt, PhoneTime, PupilCardDto, PupilNameDto, RollCallInput } from '../api/types/attendance'
import type { CardStateDto } from '../api/types/badges'
import { attendance } from './attendance'
import { mockDb } from './db'
import type { MockCard } from './seed/badges'

export const badges = (): Map<string, MockCard> => (mockDb.badges ??= new Map())

/** Le même code sur tous les appareils : la carte d'un ordinateur se scanne au téléphone. */
const firstCode = (student: string) => `CA7D${student.replaceAll('-', '').slice(4).toUpperCase()}`

export function cardOf(student: string): MockCard {
  const kept = badges().get(student)
  if (kept) return kept
  return {
    code: firstCode(student),
    created_at: '2026-09-07T08:00:00',
    previous: [
      {
        id: `ancienne-${student}`,
        created_at: '2025-09-08T08:00:00',
        ended_on: '2026-07-10',
        remark: 'Nouvelle année',
        replaced_by: null,
      },
    ],
  }
}

export const withCard = (pupil: PupilNameDto): PupilCardDto => ({
  ...pupil,
  photo_url: mockDb.students.find((s) => s.id === pupil.id)!.photo_url,
  card_code: cardOf(pupil.id).code,
})

export function cardState(student: string): CardStateDto {
  const { code, created_at, previous } = cardOf(student)
  const reads = attendance().rollCalls.flatMap((call) => call.readings?.[student] ?? [])
  return {
    active: true,
    current: { code, created_at, last_read_at: reads.sort().at(-1) ?? null },
    previous,
  }
}

/** Une carte inconnue ne bloque rien : l'élève compte comme venu sans carte. */
export function readingsOf({ scans = [], without_card = [] }: RollCallInput) {
  const readings: Record<string, string | null> = Object.fromEntries(
    without_card.map((id) => [id, null]),
  )
  const owners = new Map(mockDb.students.map(({ id }) => [cardOf(id).code, id]))
  for (const { code, at } of scans) {
    const student = owners.get(code)
    if (student) readings[student] = at
  }
  return readings
}

export const phoneMoment = (time?: PhoneTime) => (time ? new Date(time.at) : new Date())

const HOUR = 3_600_000

export function doubtOf(time?: PhoneTime): Doubt | undefined {
  if (!time) return undefined
  if (Math.abs(Date.now() - Date.parse(time.sent_at)) > HOUR / 12) return 'CLOCK'
  return Date.now() - Date.parse(time.at) > 48 * HOUR ? 'LATE' : undefined
}
