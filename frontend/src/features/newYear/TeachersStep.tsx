import type { LanguageSection } from '../../api/types/teachersSubjects'
import { keptClasses, plural, postsSummary, teacherFor, type StepProps } from './answers'
import { Question } from './Question'
import { FIELD, HEAD, ROWS, TABLE_BOX } from './styles'

const SECTIONS: [LanguageSection, string][] = [
  ['FR', 'Français'],
  ['EN', 'Anglais'],
]

export function TeachersStep({ plan, answers, change }: StepProps) {
  const classes = keptClasses(answers)
  const { lessons, waiting } = postsSummary(plan, answers)
  if (classes.length === 0) {
    return (
      <p className="text-sm text-[var(--color-text-muted)]">
        Aucune classe n’est reprise : les enseignants seront affectés quand vous les créerez.
      </p>
    )
  }

  const setTeacher = (classroom: string, section: LanguageSection, teacher: string | null) =>
    change({
      posts: [
        ...answers.posts.filter((p) => p.classroom !== classroom || p.section !== section),
        { classroom, section, teacher },
      ],
    })

  return (
    <>
      <Question
        title="Garder les mêmes enseignants dans les mêmes classes ?"
        options={[
          [true, 'Oui, avec les changements ci-dessous'],
          [false, 'Non, je les affecterai plus tard'],
        ]}
        value={answers.keep_teachers}
        onChange={(keep_teachers) => change({ keep_teachers })}
        hint={
          answers.keep_teachers &&
          plan.inactive_teachers.length > 0 &&
          `${plan.inactive_teachers.join(', ')} : ${
            plan.inactive_teachers.length > 1 ? 'comptes désactivés' : 'compte désactivé'
          }, leurs classes sont à pourvoir.`
        }
      >
        {answers.keep_teachers && (
          <div className={TABLE_BOX}>
            <table className="w-full min-w-xl text-sm">
              <thead className={HEAD}>
                <tr>
                  <th scope="col">Classe</th>
                  {SECTIONS.map(([section, label]) => (
                    <th key={section} scope="col">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className={ROWS}>
                {classes.map((item) => (
                  <tr key={item.key}>
                    <td className="font-semibold">{item.name || 'Nouvelle classe'}</td>
                    {SECTIONS.map(([section, label]) => {
                      const teacher = teacherFor(answers, item.key, section)
                      return (
                        <td key={section}>
                          <select
                            aria-label={`${label} en ${item.name}`}
                            value={teacher ?? ''}
                            onChange={(event) =>
                              setTeacher(item.key, section, event.target.value || null)
                            }
                            className={`${FIELD} max-w-64 ${
                              teacher ? '' : 'font-semibold text-[var(--color-red-ink)]'
                            }`}
                          >
                            <option value="">À pourvoir</option>
                            {plan.teachers
                              .filter((row) => row.section === section)
                              .map((row) => (
                                <option key={row.id} value={row.id}>
                                  {row.name}
                                </option>
                              ))}
                          </select>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Question>

      <Question
        title="Conserver l’emploi du temps ?"
        options={[
          [true, 'Oui, avec les mêmes horaires'],
          [false, 'Non, je le referai'],
        ]}
        value={answers.keep_timetable}
        onChange={(keep_timetable) => change({ keep_timetable })}
        hint={
          !answers.keep_timetable
            ? undefined
            : !answers.keep_subjects
              ? 'Sans les matières, aucun cours ne peut être repris.'
              : `${plural(lessons, 'cours', 'cours')}${
                  waiting > 0
                    ? `, dont ${waiting} sans enseignant. Ils réapparaîtront quand vous aurez affecté quelqu’un.`
                    : '.'
                }`
        }
      />
    </>
  )
}
