import { http, HttpResponse } from 'msw'
import type { ParentSequenceOptionDto } from '../../../api/types/parent'
import { applySimulation, mockDb } from '../../db'
import { childInYear, schoolYearsOf } from './years'
import { honorRollsOf } from '../../honorRolls'
import { computeStudentTuition } from '../payments'
import {
  requireParentUser,
  buildParentChildrenList,
  computePublishedSequenceStats,
} from './helpers'

export const parentChildrenHandlers = [
  http.get('/api/parent/children/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    return HttpResponse.json({
      results: buildParentChildrenList(auth.user),
    })
  }),

  http.get('/api/parent/children/:studentId/overview/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    const child = buildParentChildrenList(auth.user).find((c) => c.student_id === params.studentId)
    if (!child) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    const sequences: ParentSequenceOptionDto[] = mockDb.sequences
      .filter((s) => s.school === child.school && s.academic_year === child.academic_year)
      .sort((a, b) => a.number - b.number)
      .map((s) => ({
        id: s.id,
        number: s.number,
        trimester: s.trimester,
        is_published: mockDb.gradeWorkflows.some(
          (w) =>
            w.school === child.school &&
            w.classroom === child.classroom &&
            w.sequence === s.id &&
            w.status === 'PUBLISHED',
        ),
      }))

    const url = new URL(request.url)
    const seqParam = url.searchParams.get('sequence')
    const selectedSequence =
      (seqParam ? sequences.find((s) => s.id === seqParam) : undefined) ??
      sequences
        .slice()
        .reverse()
        .find((s) => s.is_published) ??
      sequences[0] ??
      null

    const publishedStats =
      selectedSequence && child.classroom
        ? computePublishedSequenceStats(
            child.school,
            child.student_id,
            child.classroom,
            child.academic_year,
            selectedSequence.id,
          )
        : null

    const evolution = sequences
      .filter((seq) => seq.is_published && child.classroom)
      .map((seq) => {
        const stats = computePublishedSequenceStats(
          child.school,
          child.student_id,
          child.classroom,
          child.academic_year,
          seq.id,
        )
        return {
          sequence_id: seq.id,
          sequence_number: seq.number,
          label: `Séq. ${seq.number}`,
          average: stats?.overall_average ?? null,
        }
      })
      .filter((pt) => pt.average !== null)

    const tuition = computeStudentTuition(child.school, child.student_id, child.academic_year)
    const nextInst = tuition?.installments
      .filter((i) => i.remaining_amount > 0)
      .sort((a, b) => a.due_date.localeCompare(b.due_date))[0]

    return HttpResponse.json({
      child,
      sequences,
      selected_sequence: selectedSequence,
      overall_average: publishedStats?.overall_average ?? null,
      rank: publishedStats?.rank ?? null,
      class_size: publishedStats?.class_size ?? 0,
      appreciation: publishedStats?.appreciation ?? null,
      recent_grades: publishedStats
        ? publishedStats.subjects
            .filter((s) => s.value !== null)
            .slice(0, 5)
            .map((s) => ({
              subject_id: s.subject_id,
              subject_name: s.subject_name,
              coefficient: s.coefficient,
              value: s.value!,
              appreciation: s.appreciation,
            }))
        : [],
      evolution,
      tuition_summary: {
        overall_status: tuition?.overall_status ?? 'UNCONFIGURED',
        total_due: tuition?.total_due ?? 0,
        total_paid: tuition?.total_paid ?? 0,
        total_remaining: tuition?.total_remaining ?? 0,
        next_installment: nextInst
          ? {
              label: nextInst.label,
              due_date: nextInst.due_date,
              remaining_amount: nextInst.remaining_amount,
            }
          : null,
      },
    })
  }),

  http.get('/api/parent/children/:studentId/results/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    const current = buildParentChildrenList(auth.user).find(
      (c) => c.student_id === params.studentId,
    )
    const year = new URL(request.url).searchParams.get('academic_year')
    const child = current && childInYear(current, year)
    if (!child) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    const sequences: ParentSequenceOptionDto[] = mockDb.sequences
      .filter((s) => s.school === child.school && s.academic_year === child.academic_year)
      .sort((a, b) => a.number - b.number)
      .map((s) => ({
        id: s.id,
        number: s.number,
        trimester: s.trimester,
        is_published: mockDb.gradeWorkflows.some(
          (w) =>
            w.school === child.school &&
            w.classroom === child.classroom &&
            w.sequence === s.id &&
            w.status === 'PUBLISHED',
        ),
      }))

    const url = new URL(request.url)
    const seqParam = url.searchParams.get('sequence')
    const selectedSequence =
      (seqParam ? sequences.find((s) => s.id === seqParam) : undefined) ??
      sequences
        .slice()
        .reverse()
        .find((s) => s.is_published) ??
      sequences[0] ??
      null

    const publishedStats =
      selectedSequence && child.classroom
        ? computePublishedSequenceStats(
            child.school,
            child.student_id,
            child.classroom,
            child.academic_year,
            selectedSequence.id,
          )
        : null

    return HttpResponse.json({
      child,
      ...schoolYearsOf(child),
      sequences,
      selected_sequence: selectedSequence,
      is_published: Boolean(publishedStats),
      overall_average: publishedStats?.overall_average ?? null,
      rank: publishedStats?.rank ?? null,
      class_size: publishedStats?.class_size ?? 0,
      appreciation: publishedStats?.appreciation ?? null,
      subjects: publishedStats?.subjects ?? [],
      honor_rolls: honorRollsOf(mockDb, child.student_id),
    })
  }),
]
