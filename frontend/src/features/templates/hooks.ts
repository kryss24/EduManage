import { useCallback, useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as api from '../../api/resources/documentTemplates'
import type { DocumentKind, DocumentTemplateDto } from '../../api/types/documentTemplates'
import { useAuth } from '../../auth'
import { toDraft, toDto, type DraftZone } from './zones'

function useTemplatesKey() {
  return queryKeys.documentTemplates(useAuth().effectiveSchoolId)
}

export function useTemplatesQuery(enabled = true) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: useTemplatesKey(),
    queryFn: api.listTemplates,
    enabled: Boolean(effectiveSchoolId && enabled),
  })
}

export function useTemplateMutations() {
  const queryClient = useQueryClient()
  const queryKey = useTemplatesKey()
  const onSuccess = () => queryClient.invalidateQueries({ queryKey })
  return {
    importFiles: useMutation({
      mutationFn: ({ kind, files }: { kind: DocumentKind; files: File[] }) =>
        api.importTemplate(kind, files),
      onSuccess,
    }),
    rename: useMutation({
      mutationFn: ({ id, name }: { id: string; name: string }) => api.updateTemplate(id, { name }),
      onSuccess,
    }),
    activate: useMutation({ mutationFn: api.activateTemplate, onSuccess }),
    activateStandard: useMutation({ mutationFn: api.activateStandard, onSuccess }),
    remove: useMutation({ mutationFn: api.deleteTemplate, onSuccess }),
  }
}

export type SaveState = 'saved' | 'saving' | 'failed'

const SAVE_DELAY_MS = 700

/** Zones à l'écran, enregistrées toutes seules peu après chaque changement. */
export function useDraftZones(template: DocumentTemplateDto) {
  const queryClient = useQueryClient()
  const queryKey = useTemplatesKey()
  const [zones, setZones] = useState(() => toDraft(template.zones))
  const [state, setState] = useState<SaveState>('saved')
  const latest = useRef(zones)
  const isDirty = useRef(false)
  const running = useRef<Promise<boolean> | null>(null)
  const timer = useRef<number | undefined>(undefined)

  /** Enregistre tout de suite ce qui attend. `false` si le serveur a refusé. */
  const flush = useCallback(async (): Promise<boolean> => {
    window.clearTimeout(timer.current)
    if (running.current) await running.current
    if (!isDirty.current) return true
    isDirty.current = false
    running.current = api
      .updateTemplate(template.id, { zones: toDto(latest.current) })
      .then((saved) => {
        queryClient.setQueryData<DocumentTemplateDto[]>(queryKey, (current) =>
          current?.map((item) => (item.id === saved.id ? saved : item)),
        )
        return true
      })
      .catch(() => {
        isDirty.current = true
        return false
      })
    const succeeded = await running.current
    running.current = null
    if (!succeeded) setState('failed')
    else if (!isDirty.current) setState('saved')
    return succeeded
  }, [queryClient, queryKey, template.id])

  const change = useCallback(
    (update: (current: DraftZone[]) => DraftZone[]) => {
      latest.current = update(latest.current)
      isDirty.current = true
      setZones(latest.current)
      setState('saving')
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void flush(), SAVE_DELAY_MS)
    },
    [flush],
  )

  // Quitter la page enregistre ce qui attendait encore
  const flushRef = useRef(flush)
  useEffect(() => {
    flushRef.current = flush
  }, [flush])
  useEffect(() => () => void flushRef.current(), [])

  useEffect(() => {
    if (state === 'saved') return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [state])

  return { zones, change, state, flush }
}
