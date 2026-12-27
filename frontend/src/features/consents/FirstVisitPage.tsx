import { useState, type FormEvent } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { ParentConsentsDto, PhotoChoices } from '../../api/types/legal'
import monogramUrl from '../../assets/monogram.webp'
import { useAuth } from '../../auth/AuthContext'
import { Alert, Button } from '../../components/ui'
import { LogoutWarning } from '../../layouts/LogoutWarning'
import { useLogout } from '../../layouts/useLogout'
import { photoTitle, useUpdateConsentsMutation } from './hooks'
import { PhotoChoiceList } from './PhotoChoice'

/** Reçu, cadenas, texte corrigé. */
const FACTS: [icon: string, text: string][] = [
  [
    'M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21V3zm3 5h6m-6 4h6',
    'L’école utilise ces informations pour suivre la scolarité et les paiements.',
  ],
  [
    'M6 11h12v9H6v-9zm2 0V8a4 4 0 018 0v3',
    'Seuls vous et les personnes autorisées les voient.',
  ],
  ['M4 7h11M4 12h7m-7 5h5m4 2 .6-2.6L19 11l2 2-5.4 5.4L13 19z', 'Vous pouvez demander à les corriger.'],
]

function DocumentLink({ to, children }: { to: string; children: string }) {
  return (
    <a
      href={to}
      target="_blank"
      rel="noreferrer"
      className="block w-fit py-1.5 text-sm font-medium text-[var(--color-primary)] underline"
    >
      {children}
      <span className="sr-only"> (nouvel onglet)</span>
    </a>
  )
}

/** Première connexion d'un parent, ou conditions modifiées depuis son accord. */
export function FirstVisitPage({ consents }: { consents: ParentConsentsDto }) {
  const { school } = useAuth()
  const logout = useLogout()
  const update = useUpdateConsentsMutation()
  const [hasAccepted, setHasAccepted] = useState(false)
  const [photo, setPhoto] = useState<PhotoChoices>({})
  const several = consents.children.length > 1

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    update.mutate({
      accepted_version: consents.terms_version,
      photo_consents: photo,
    })
  }

  return (
    <div className="min-h-screen bg-[var(--color-bg)]">
      <header className="border-b border-[var(--color-border)] bg-white">
        <div className="mx-auto flex h-16 max-w-md items-center gap-3 px-4">
          <img src={monogramUrl} alt="EduManage" width={192} height={107} className="h-auto w-11" />
          <span className="truncate font-semibold text-[var(--color-brand-navy)]">
            {school?.name}
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-md px-4 pt-4 pb-10">
        <div
          aria-hidden="true"
          className="notepad-rings relative z-10 mx-2 -mb-2.5"
          style={{ backgroundRepeat: 'round' }}
        />
        <form
          onSubmit={handleSubmit}
          className="ruled-sheet rounded-xl border border-[#c3cddd] shadow-xs"
        >
          <div className="ruled-margin ml-6 pt-9 pr-4 pb-6 pl-4 sm:ml-9 sm:pr-5">
            <h1 className="font-cursive text-2xl leading-relaxed text-[var(--color-primary)]">
              Avant de commencer
            </h1>
            <p className="mt-1 text-sm text-[#4b5563]">
              Voici comment les informations de {several ? 'vos enfants' : 'votre enfant'} sont
              utilisées.
            </p>
            <ul className="my-5 space-y-4 text-sm">
              {FACTS.map(([icon, text]) => (
                <li key={text} className="flex items-start gap-3">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                    className="h-5 w-5 shrink-0 text-[var(--color-primary)]"
                  >
                    <path d={icon} />
                  </svg>
                  {text}
                </li>
              ))}
            </ul>
            <DocumentLink to="/confidentialite">Lire la politique de confidentialité</DocumentLink>
            <DocumentLink to="/conditions-utilisation">
              Lire les conditions d’utilisation
            </DocumentLink>

            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg border border-[#c3cddd] bg-[#eff4ff] p-3.5 text-sm font-medium">
              <input
                type="checkbox"
                checked={hasAccepted}
                onChange={(event) => setHasAccepted(event.target.checked)}
                className="h-5 w-5 shrink-0 accent-[var(--color-primary)]"
              />
              J’ai lu et j’accepte les conditions d’utilisation.
            </label>

            <section className="mt-6 border-t border-[#c3cddd] pt-5">
              <h2 className="mb-3 text-lg font-semibold">{photoTitle(consents.children.length)}</h2>
              <PhotoChoiceList
                childrenList={consents.children}
                choices={photo}
                onChange={(id, choice) => setPhoto((current) => ({ ...current, [id]: choice }))}
              />
              <p className="mt-3 text-sm text-[#4b5563]">
                Vous pourrez changer d’avis dans votre profil. Ce choix ne change rien à l’accès.
              </p>
            </section>

            <div className="mt-6 space-y-2 text-center">
              {update.isError && (
                <Alert variant="danger">{getHumanErrorMessage(update.error)}</Alert>
              )}
              <Button
                type="submit"
                className="min-h-11 w-full"
                disabled={!hasAccepted}
                isLoading={update.isPending}
              >
                Continuer
              </Button>
              <button
                type="button"
                onClick={() => void logout.request()}
                className="text-action min-h-11 text-sm text-[#4b5563]"
              >
                Se déconnecter
              </button>
            </div>
          </div>
        </form>
      </main>
      <LogoutWarning logout={logout} />
    </div>
  )
}
