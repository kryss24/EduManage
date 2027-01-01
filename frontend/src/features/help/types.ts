export interface GuideStep {
  title: string
  text: string
  /** Nom de la capture dans `public/captures/`, prise par `npm run guides:captures`. */
  shot?: string
}

export interface Guide {
  slug: string
  title: string
  subtitle: string
  /** L'écran où la tâche se fait. */
  open: { to: string; label: string }
  steps: GuideStep[]
  note?: { title: string; text: string }
}

export interface Chapter {
  title: string
  guides: Guide[]
}
