import { apiFetch } from '../client'
import type {
  EnrolledDto,
  PlanAnswers,
  PlanPupilsDto,
  PlanRowsDto,
  PupilDecisionInput,
  VacantPostDto,
  YearCreatedDto,
  YearPlanDto,
} from '../types/yearPlans'

const at = (plan: string, rest = '') => `/year-plans/${plan}/${rest}`

export const listYearPlans = () => apiFetch<PlanRowsDto>('/year-plans/')

/** Avec `year` : passage vers une année déjà créée à la main. */
export const startYearPlan = (year?: string) =>
  apiFetch<YearPlanDto>('/year-plans/', { method: 'POST', body: year ? { year } : {} })

export const getYearPlan = (plan: string) => apiFetch<YearPlanDto>(at(plan))

export const saveYearPlan = (
  plan: string,
  input: { step?: number; answers: Partial<PlanAnswers> },
) => apiFetch<YearPlanDto>(at(plan), { method: 'PATCH', body: input })

export const abandonYearPlan = (plan: string) => apiFetch<void>(at(plan), { method: 'DELETE' })

export const createPlannedYear = (plan: string) =>
  apiFetch<YearCreatedDto>(at(plan, 'create/'), { method: 'POST' })

export const listPlanPupils = (plan: string, classroom?: string) =>
  apiFetch<PlanPupilsDto>(at(plan, `pupils/${classroom ? `?classroom=${classroom}` : ''}`))

export const decidePupil = (plan: string, student: string, input: PupilDecisionInput) =>
  apiFetch<void>(at(plan, `pupils/${student}/`), { method: 'PUT', body: input })

/** Revient à la décision proposée par les règles. */
export const resetPupil = (plan: string, student: string) =>
  apiFetch<void>(at(plan, `pupils/${student}/`), { method: 'DELETE' })

export const enrollPupils = (plan: string) =>
  apiFetch<EnrolledDto>(at(plan, 'enroll/'), { method: 'POST' })

export const listVacantPosts = (year?: string) =>
  apiFetch<{ results: VacantPostDto[] }>(`/vacant-posts/${year ? `?academic_year=${year}` : ''}`)

export const waiveDebts = ({ year, waived }: { year: string; waived: boolean }) =>
  apiFetch<void>(`/academics/years/${year}/debts/`, { method: 'PUT', body: { waived } })
