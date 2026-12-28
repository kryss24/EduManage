import { useMutation } from '@tanstack/react-query'
import { getHumanErrorMessage } from '../../api/errors'
import { downloadLedgerCsv, type LedgerFilterParams } from '../../api/resources/payments'
import { Button } from '../../components/ui'
import { triggerBlobDownload } from '../../utils/download'

/** Télécharge toutes les lignes des filtres choisis, pas seulement la page affichée. */
export function LedgerExportButton({
  params,
  asLink = false,
}: {
  params: LedgerFilterParams
  asLink?: boolean
}) {
  const download = useMutation({
    mutationFn: () => downloadLedgerCsv(params),
    onSuccess: ({ blob, filename }) => triggerBlobDownload(blob, filename),
  })
  return (
    <div className="text-right">
      {asLink ? (
        <button
          type="button"
          disabled={download.isPending}
          onClick={() => download.mutate()}
          className="text-action min-h-10 text-sm text-[var(--color-primary)]"
        >
          Exporter l’historique
        </button>
      ) : (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          isLoading={download.isPending}
          onClick={() => download.mutate()}
        >
          Exporter en CSV
        </Button>
      )}
      {download.isError && (
        <p role="alert" className="mt-1 text-xs text-[var(--color-danger)]">
          {getHumanErrorMessage(download.error)}
        </p>
      )}
    </div>
  )
}
