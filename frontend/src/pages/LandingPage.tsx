import { useAuth } from '../auth'
import { getDefaultHomeRoute } from '../config/navigation'
import { CallToAction } from './landing/CallToAction'
import type { DemoTarget } from './landing/DemoLink'
import { HeroSection } from './landing/HeroSection'
import { LandingFooter } from './landing/LandingFooter'
import { LandingHeader } from './landing/LandingHeader'
import { RolesSection } from './landing/RolesSection'
import { ContentsSection, QuestionsSection, StepsSection } from './landing/SchoolSections'

export function LandingPage() {
  const { isAuthenticated, user } = useAuth()
  const target: DemoTarget =
    isAuthenticated && user
      ? { to: getDefaultHomeRoute(user.role), label: 'Accéder à mon espace' }
      : { to: '/login', label: 'Tester la démo' }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg)] text-[var(--color-text)]">
      <LandingHeader isAuthenticated={isAuthenticated} target={target} />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-16 px-3 py-6 sm:space-y-20 sm:px-6 sm:py-10">
        <HeroSection target={target} />
        <ContentsSection />
        <RolesSection target={target} />
        <StepsSection />
        <QuestionsSection />
        <CallToAction target={target} />
      </main>
      <LandingFooter />
    </div>
  )
}
