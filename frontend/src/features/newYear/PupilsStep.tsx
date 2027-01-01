import { Button } from '../../components/ui'
import type { StepProps } from './answers'
import { Question } from './Question'
import { FIELD } from './styles'

interface Props extends StepProps {
  onReview: () => void
}

export function PupilsStep({ plan, answers, change, onReview }: Props) {
  const lastLevel = plan.levels.at(-1)?.name ?? 'dernière année'
  const isCreated = plan.year !== null
  return (
    <>
      {!isCreated && (
        <Question
          title="Faire passer les élèves admis en classe supérieure ?"
          options={[
            ['NOW', 'Oui, maintenant'],
            ['LATER', 'Plus tard, quand les dernières notes seront publiées'],
          ]}
          value={answers.promotion}
          onChange={(promotion) => change({ promotion })}
          hint={
            answers.promotion === 'LATER'
              ? 'Aucun élève ne sera réinscrit. Vous le ferez depuis la liste des années.'
              : undefined
          }
        />
      )}
      {(isCreated || answers.promotion === 'NOW') && (
        <>
          <section className="border-t border-[var(--color-ruling)] pt-6 first:border-t-0 first:pt-0">
            <label htmlFor="pass-average" className="text-base font-semibold">
              À partir de quelle moyenne annuelle un élève est-il admis ?
            </label>
            <p className="mt-2 flex items-center gap-2 text-sm">
              <input
                id="pass-average"
                type="number"
                min={0}
                max={20}
                step={0.25}
                value={answers.pass_average}
                onChange={(event) => change({ pass_average: event.target.valueAsNumber })}
                className={`${FIELD} max-w-24`}
              />
              <span className="whitespace-nowrap">/ 20</span>
            </p>
            <p className="mt-2 text-sm text-[var(--color-text-muted)]">Moyenne des 6 séquences.</p>
          </section>
          <Question
            title="Et les élèves sous cette moyenne ?"
            options={[
              ['REPEAT', 'Ils redoublent'],
              ['DECIDE', 'Je décide au cas par cas'],
            ]}
            value={answers.below}
            onChange={(below) => change({ below })}
            hint="Les élèves sans moyenne complète sont toujours à décider."
          />
          <Question
            title="Quand un niveau a plusieurs classes, comment répartir ?"
            options={[
              ['GROUPS', 'Garder les groupes, A vers A'],
              ['BALANCE', 'Équilibrer les classes'],
              ['MANUAL', 'À la main'],
            ]}
            value={answers.spread}
            onChange={(spread) => change({ spread })}
          />
          <Question
            title={`Que deviennent les élèves admis de ${lastLevel} ?`}
            options={[
              ['LEAVE', 'Ils quittent l’école, leur dossier est conservé'],
              ['DECIDE', 'Je décide au cas par cas'],
            ]}
            value={answers.last_level}
            onChange={(last_level) => change({ last_level })}
          />
          <Question
            title="Réinscrire les élèves qui ont des impayés ?"
            options={[
              ['ENROLL', 'Oui, avec un avertissement'],
              ['HOLD', 'Les laisser en attente'],
            ]}
            value={answers.unpaid}
            onChange={(unpaid) => change({ unpaid })}
          />
          <Button variant="secondary" onClick={onReview}>
            Voir les élèves
          </Button>
        </>
      )}
    </>
  )
}
