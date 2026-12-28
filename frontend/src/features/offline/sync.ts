import { createIdempotencyKey } from '../../utils/idempotencyKey'
import { ApiError } from '../../api/client'
import { getHumanErrorMessage } from '../../api/errors'
import { saveGradeGrid } from '../../api/resources/grades'
import type { GradeGridDto, GradeGridSaveRowResultDto } from '../../api/types/grades'
import type { AuthSession } from '../../types/auth'
import {
  countPending,
  gridKey,
  listGrids,
  OFFLINE_TTL_MS,
  saveGrid,
  saveOfflineSession,
  updateGrid,
  type OfflineConflict,
  type OfflineGrid,
  type OfflineRow,
} from './db'

const FIRST_RETRY_MS = 5_000
const MAX_RETRY_MS = 5 * 60_000

/** 5 s, 10 s, 20 s... jusqu'à 5 min, avec un écart aléatoire pour ne pas tous revenir ensemble. */
export function retryDelay(attempts: number, random = Math.random()): number {
  const base = Math.min(MAX_RETRY_MS, FIRST_RETRY_MS * 2 ** Math.max(0, attempts - 1))
  return Math.round(base * (0.8 + random * 0.4))
}

function toRows(grid: GradeGridDto): OfflineRow[] {
  return grid.rows.map((row) => ({
    student: row.student,
    name: `${row.last_name} ${row.first_name}`,
    matricule: row.matricule,
    value: row.value,
    updated_at: row.updated_at,
  }))
}

export async function prepareGrid(grid: GradeGridDto, session: AuthSession): Promise<void> {
  const key = gridKey(session.user.id, grid.subject.id, grid.sequence.id)
  const existing = (await listGrids(session.user.id)).find((g) => g.key === key)
  await saveOfflineSession(session)
  await saveGrid({
    key,
    owner: session.user.id,
    school: session.school,
    subject: {
      id: grid.subject.id,
      name: grid.subject.name,
      coefficient: grid.subject.coefficient,
    },
    classroom_name: grid.subject.classroom_name,
    sequence: { id: grid.sequence.id, number: grid.sequence.number },
    grade_step: grid.grade_step,
    rows: toRows(grid),
    edits: existing?.edits ?? {},
    conflicts: existing?.conflicts ?? [],
    batch: existing?.batch ?? null,
    expires_at: Date.now() + OFFLINE_TTL_MS,
  })
}

/** Aligne une grille préparée sur la dernière version reçue du serveur. */
export async function refreshPreparedRows(key: string, grid: GradeGridDto): Promise<void> {
  await updateGrid(key, (current) => ({
    ...current,
    rows: toRows(grid),
    grade_step: grid.grade_step,
  }))
}

export async function addEdits(
  key: string,
  values: { student: string; value: number | null }[],
): Promise<void> {
  await updateGrid(key, (grid) => {
    const edits = { ...grid.edits }
    for (const { student, value } of values) {
      const row = grid.rows.find((r) => r.student === student)
      edits[student] = {
        value,
        base_updated_at: edits[student]?.base_updated_at ?? row?.updated_at ?? null,
      }
    }
    const changed = new Set(values.map((v) => v.student))
    return { ...grid, edits, conflicts: grid.conflicts.filter((c) => !changed.has(c.student)) }
  })
}

/** Plus rien à envoyer ni à départager : les données quittent l'appareil. */
function dropIfDone(grid: OfflineGrid): OfflineGrid | null {
  return countPending(grid) === 0 ? null : grid
}

function applyResults(grid: OfflineGrid, results: GradeGridSaveRowResultDto[]): OfflineGrid {
  const sent = grid.batch?.edits ?? {}
  const edits = { ...grid.edits }
  const conflicts: OfflineConflict[] = [...grid.conflicts]
  let rows = grid.rows

  for (const result of results) {
    const submitted = sent[result.student]
    if (!submitted) continue
    const current = edits[result.student]
    const changedSince = current && current.value !== submitted.value

    if (result.status === 'saved') {
      const updatedAt = result.updated_at ?? null
      rows = rows.map((row) =>
        row.student === result.student
          ? { ...row, value: result.value, updated_at: updatedAt }
          : row,
      )
      // Corrigée pendant l'envoi : la nouvelle valeur repart au prochain lot
      if (changedSince) edits[result.student] = { ...current, base_updated_at: updatedAt }
      else delete edits[result.student]
      continue
    }

    const row = rows.find((r) => r.student === result.student)
    delete edits[result.student]
    conflicts.push({
      student: result.student,
      code: result.status === 'conflict' ? (result.code ?? 'newer_value') : 'rejected',
      message: result.error,
      local_value: current?.value ?? submitted.value,
      server_value: result.server_value === undefined ? (row?.value ?? null) : result.server_value,
      server_updated_at:
        result.server_updated_at === undefined
          ? (row?.updated_at ?? null)
          : result.server_updated_at,
    })
  }
  return { ...grid, rows, edits, conflicts, batch: null }
}

/** Renvoie `true` si le serveur a répondu. */
async function syncGrid(key: string): Promise<boolean> {
  const grid = await updateGrid(key, (current) => {
    if (current.batch || Object.keys(current.edits).length === 0) return current
    return {
      ...current,
      batch: {
        idempotency_key: createIdempotencyKey(),
        edits: current.edits,
        attempts: 0,
        next_attempt_at: 0,
      },
    }
  })
  if (!grid?.batch) return false
  const { batch } = grid

  try {
    const response = await saveGradeGrid(
      {
        subject: grid.subject.id,
        sequence: grid.sequence.id,
        detect_conflicts: true,
        grades: Object.entries(batch.edits).map(([student, edit]) => ({ student, ...edit })),
      },
      batch.idempotency_key,
      grid.school?.id,
    )
    await updateGrid(key, (current) => dropIfDone(applyResults(current, response.results)))
    return true
  } catch (error) {
    const refused =
      error instanceof ApiError &&
      error.status >= 400 &&
      error.status < 500 &&
      ![401, 408, 429].includes(error.status)
    if (refused) {
      // Refus de tout le lot : chaque note reste visible, à départager par l'enseignant
      const message = getHumanErrorMessage(error)
      await updateGrid(key, (current) =>
        applyResults(
          current,
          Object.entries(batch.edits).map(([student, edit]) => ({
            student,
            value: edit.value,
            error: message,
            ...(error.status === 409
              ? { status: 'conflict' as const, code: 'sequence_locked' as const }
              : { status: 'error' as const }),
          })),
        ),
      )
      return true
    }
    await updateGrid(key, (current) => {
      if (!current.batch) return current
      const attempts = current.batch.attempts + 1
      return {
        ...current,
        batch: {
          ...current.batch,
          attempts,
          next_attempt_at: Date.now() + retryDelay(attempts),
        },
      }
    })
    return false
  }
}

let running: Promise<boolean> | null = null

async function syncOwner(owner: string, force: boolean): Promise<boolean> {
  const run = async () => {
    let answered = false
    for (const grid of await listGrids(owner)) {
      const due = force || (grid.batch?.next_attempt_at ?? 0) <= Date.now()
      if (due && Object.keys(grid.edits).length > 0) {
        answered = (await syncGrid(grid.key)) || answered
      }
    }
    return answered
  }
  // Un seul onglet envoie à la fois
  if (typeof navigator.locks === 'undefined') return run()
  return navigator.locks.request('edumanage-sync', { ifAvailable: true }, (lock) =>
    lock ? run() : false,
  )
}

/** Envoie ce qui est en attente. `force` ignore le délai entre deux essais. */
export function syncPending(owner: string, { force = false } = {}): Promise<boolean> {
  if (!navigator.onLine) return Promise.resolve(false)
  running ??= syncOwner(owner, force).finally(() => {
    running = null
  })
  return running
}

/**
 * Choix de l'enseignant. `local` renvoie sa note en connaissance de la version du serveur ;
 * `server` abandonne sa note.
 */
export async function resolveConflict(
  key: string,
  student: string,
  choice: 'local' | 'server',
): Promise<void> {
  await updateGrid(key, (grid) => {
    const conflict = grid.conflicts.find((c) => c.student === student)
    if (!conflict) return grid
    const next: OfflineGrid = {
      ...grid,
      conflicts: grid.conflicts.filter((c) => c !== conflict),
      rows: grid.rows.map((row) =>
        row.student === student
          ? { ...row, value: conflict.server_value, updated_at: conflict.server_updated_at }
          : row,
      ),
    }
    if (choice === 'server') return dropIfDone(next)
    return {
      ...next,
      edits: {
        ...grid.edits,
        [student]: {
          value: conflict.local_value,
          base_updated_at: conflict.server_updated_at,
        },
      },
    }
  })
}
