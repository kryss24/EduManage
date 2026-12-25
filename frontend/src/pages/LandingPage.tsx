import { useState } from 'react'
import { useAuth } from '../auth'
import { getDefaultHomeRoute } from '../config/navigation'
import { ROLE_TABS, type RoleTabId } from './landing/content'
import { LandingHeader } from './landing/LandingHeader'
import { HeroSection } from './landing/HeroSection'
import { FeaturesSection } from './landing/FeaturesSection'
import { RolesSection } from './landing/RolesSection'
import { StepsSection } from './landing/StepsSection'
import { FaqSection } from './landing/FaqSection'
import { CallToAction } from './landing/CallToAction'
import { LandingFooter } from './landing/LandingFooter'

export function LandingPage() {
  const { isAuthenticated, user } = useAuth()
  const [activeRole, setActiveRole] = useState<RoleTabId>('admin')

  const selectedTab = ROLE_TABS.find((t) => t.id === activeRole) ?? ROLE_TABS[0]!
  const primaryDestination = isAuthenticated && user ? getDefaultHomeRoute(user.role) : '/login'
  const primaryLabel = isAuthenticated && user ? 'Accéder à mon espace' : 'Tester la démo'

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-bg)] text-[var(--color-text)]">
      {/* Barre de navigation sticky */}
      <LandingHeader
        isAuthenticated={isAuthenticated}
        primaryDestination={primaryDestination}
        primaryLabel={primaryLabel}
      />

      <main className="flex-1">
        {/* Section Hero */}
        <HeroSection primaryDestination={primaryDestination} isAuthenticated={isAuthenticated} />

        {/* Section Fonctionnalités */}
        <FeaturesSection />

        {/* Section Espaces par Rôle */}
        <RolesSection
          activeRole={activeRole}
          setActiveRole={setActiveRole}
          selectedTab={selectedTab}
          primaryDestination={primaryDestination}
        />

        {/* Section Mise en place rapide */}
        <StepsSection />

        {/* Section FAQ */}
        <FaqSection />

        {/* Bannière CTA finale */}
        <CallToAction primaryDestination={primaryDestination} primaryLabel={primaryLabel} />
      </main>

      <LandingFooter />
    </div>
  )
}
