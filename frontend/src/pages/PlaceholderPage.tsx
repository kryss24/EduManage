import { Badge, Card, CardContent, CardHeader, CardTitle } from '../components/ui'

interface PlaceholderPageProps {
  title: string
  description: string
  sprintLabel?: string
}

export function PlaceholderPage({
  title,
  description,
  sprintLabel = 'Disponible prochainement',
}: PlaceholderPageProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-[var(--color-text)]">{title}</h1>
        <Badge variant="info">{sprintLabel}</Badge>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-[var(--color-text-muted)]">{description}</p>
        </CardContent>
      </Card>
    </div>
  )
}
