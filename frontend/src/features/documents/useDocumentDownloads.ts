import { useCallback, useEffect, useRef, useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import {
  downloadDocumentExportFile,
  downloadStudentReportCardPdf,
  getDocumentExportStatus,
  startClassroomReportCardsExport,
} from '../../api/resources/documents'
import type { ReportCardExportJobDto } from '../../api/types/documents'
import { triggerBlobDownload } from '../../utils/download'

export function useStudentReportCardDownload() {
  const [isDownloading, setIsDownloading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const download = useCallback(async (studentId: string, sequenceId: string) => {
    setIsDownloading(true)
    setError(null)
    try {
      const { blob, filename } = await downloadStudentReportCardPdf(studentId, sequenceId)
      triggerBlobDownload(blob, filename)
    } catch (err) {
      setError(getHumanErrorMessage(err))
    } finally {
      setIsDownloading(false)
    }
  }, [])

  return { download, isDownloading, error, clearError: () => setError(null) }
}

/** Attente entre deux questions : rapide au début, puis toutes les 3 s. */
const POLL_DELAYS_MS = [200, 500, 1000, 2000]
const SLOW_POLL_MS = 3000
/** Au-delà, la file du serveur est sans doute arrêtée. */
const MAX_POLLS = 100

export function useBatchReportCardsExport() {
  const [job, setJob] = useState<ReportCardExportJobDto | null>(null)
  const [isStarting, setIsStarting] = useState(false)
  const [isDownloadingFile, setIsDownloadingFile] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const timerRef = useRef<number | null>(null)
  const activeJobIdRef = useRef<string | null>(null)
  const pollCountRef = useRef(0)

  const stopPolling = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  useEffect(() => stopPolling, [stopPolling])

  const pollOnce = useCallback(async (jobId: string) => {
    if (activeJobIdRef.current !== jobId) return
    try {
      const updated = await getDocumentExportStatus(jobId)
      if (activeJobIdRef.current !== jobId) return
      setJob(updated)
      if (updated.status === 'FAILED') {
        setError(updated.error ?? "L'export groupé a échoué.")
      }
    } catch (err) {
      setError(getHumanErrorMessage(err))
    }
  }, [])

  const jobId = job?.job_id
  const jobStatus = job?.status
  useEffect(() => {
    if (!jobId || error) return
    if (jobStatus !== 'PENDING' && jobStatus !== 'RUNNING') return
    const count = pollCountRef.current
    timerRef.current = window.setTimeout(() => {
      if (count >= MAX_POLLS) {
        setError('La préparation prend plus de temps que prévu. Réessayez dans quelques minutes.')
        return
      }
      pollCountRef.current += 1
      void pollOnce(jobId)
    }, POLL_DELAYS_MS[count] ?? SLOW_POLL_MS)
    return () => {
      stopPolling()
    }
    // `job` change à chaque réponse, même si son état reste le même
  }, [job, jobId, jobStatus, error, pollOnce, stopPolling])

  const start = useCallback(
    async (classroomId: string, sequenceId: string) => {
      stopPolling()
      setIsStarting(true)
      setError(null)
      setJob(null)
      try {
        const created = await startClassroomReportCardsExport(classroomId, sequenceId)
        activeJobIdRef.current = created.job_id
        pollCountRef.current = 0
        setJob(created)
      } catch (err) {
        setError(getHumanErrorMessage(err))
      } finally {
        setIsStarting(false)
      }
    },
    [stopPolling],
  )

  const retryPoll = useCallback(() => {
    if (!job?.job_id) return
    setError(null)
    pollCountRef.current = 0
    void pollOnce(job.job_id)
  }, [job, pollOnce])

  const downloadArchive = useCallback(async () => {
    if (!job?.job_id) return
    setIsDownloadingFile(true)
    setError(null)
    try {
      const { blob, filename } = await downloadDocumentExportFile(job.job_id)
      triggerBlobDownload(blob, filename)
    } catch (err) {
      setError(getHumanErrorMessage(err))
    } finally {
      setIsDownloadingFile(false)
    }
  }, [job])

  const reset = useCallback(() => {
    stopPolling()
    activeJobIdRef.current = null
    setJob(null)
    setError(null)
  }, [stopPolling])

  return {
    job,
    isStarting,
    isDownloadingFile,
    error,
    start,
    retryPoll,
    downloadArchive,
    reset,
  }
}
