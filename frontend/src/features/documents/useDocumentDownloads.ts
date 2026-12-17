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

export function useBatchReportCardsExport() {
  const [job, setJob] = useState<ReportCardExportJobDto | null>(null)
  const [isStarting, setIsStarting] = useState(false)
  const [isDownloadingFile, setIsDownloadingFile] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const timerRef = useRef<number | null>(null)
  const activeJobIdRef = useRef<string | null>(null)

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
    timerRef.current = window.setTimeout(() => {
      void pollOnce(jobId)
    }, 200)
    return () => {
      stopPolling()
    }
  }, [jobId, jobStatus, error, pollOnce, stopPolling])

  const start = useCallback(
    async (classroomId: string, sequenceId: string) => {
      stopPolling()
      setIsStarting(true)
      setError(null)
      setJob(null)
      try {
        const created = await startClassroomReportCardsExport(classroomId, sequenceId)
        activeJobIdRef.current = created.job_id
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
