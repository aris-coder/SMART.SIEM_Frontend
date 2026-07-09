import { useState, useCallback } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { generateReport, listReports } from '#/lib/incidents/api'
import { requireRole } from '#/lib/auth/guards'
import { Button } from '#/components/ui/button'
import { Badge } from '#/components/ui/badge'
import { Input } from '#/components/ui/input'
import {
  FileText,
  Download,
  FileSpreadsheet,
  Calendar,
  Clock,
} from 'lucide-react'

export const Route = createFileRoute('/reports')({
  beforeLoad: requireRole(['ANALYST', 'ADMIN']),
  component: ReportsPage,
})

function ReportsPage() {
  const [format, setFormat] = useState<'pdf' | 'excel' | 'csv'>('pdf')
  const [startDate, setStartDate] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() - 7)
    return d.toISOString().slice(0, 10)
  })
  const [endDate, setEndDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  )
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  // Query archive
  const { data: archive = [], refetch: refetchArchive } = useQuery({
    queryKey: ['reports', 'list'],
    queryFn: listReports,
  })

  const handleGenerate = useCallback(async () => {
    setError(null)
    setSuccess(null)
    setIsGenerating(true)

    try {
      const blob = await generateReport({
        start_date: startDate,
        end_date: endDate,
        format,
      })

      const ext = format === 'pdf' ? 'pdf' : format === 'excel' ? 'xlsx' : 'csv'
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `siem-report-${startDate}-to-${endDate}.${ext}`
      a.click()
      URL.revokeObjectURL(url)
      setSuccess('Report generated and downloaded successfully.')
      refetchArchive()
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? ((err as { response: { data?: { message?: string } } }).response
              .data?.message ?? 'Failed to generate report.')
          : 'Failed to generate report.'
      setError(msg)
    } finally {
      setIsGenerating(false)
    }
  }, [startDate, endDate, format, refetchArchive])

  const presets = [
    { label: 'Last 24 hours', days: 1 },
    { label: 'Last 7 days', days: 7 },
    { label: 'Last 30 days', days: 30 },
    { label: 'Last 90 days', days: 90 },
  ]

  const applyPreset = (days: number) => {
    const end = new Date()
    const start = new Date()
    start.setDate(start.getDate() - days)
    setEndDate(end.toISOString().slice(0, 10))
    setStartDate(start.toISOString().slice(0, 10))
  }

  return (
    <div className="flex flex-col gap-6 p-4 lg:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-(--sea-ink)">Reports</h1>
          <p className="text-xs text-(--sea-ink-soft)">
            Generate and download security reports
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Report generator */}
        <div className="lg:col-span-2 rounded-xl border border-(--line) bg-white p-6 dark:bg-zinc-900">
          <div className="flex items-center gap-2 mb-6">
            <FileText className="size-5 text-(--sea-ink)" />
            <h2 className="text-sm font-semibold text-(--sea-ink)">
              Generate Report
            </h2>
          </div>

          {/* Date presets */}
          <div className="mb-6">
            <p className="mb-2 text-xs font-medium text-(--sea-ink-soft)">
              Quick select
            </p>
            <div className="flex flex-wrap gap-2">
              {presets.map((preset) => (
                <button
                  key={preset.days}
                  type="button"
                  onClick={() => applyPreset(preset.days)}
                  className="rounded-lg border border-(--line) px-3 py-1.5 text-xs font-medium text-(--sea-ink) transition-colors hover:bg-action-hover"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Date range */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 mb-6">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-(--sea-ink-soft)">
                <Calendar className="mr-1 inline size-3" /> Start date
              </label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-(--sea-ink-soft)">
                <Calendar className="mr-1 inline size-3" /> End date
              </label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>

          {/* Format */}
          <div className="flex flex-col gap-1.5 mb-6">
            <label className="text-xs font-medium text-(--sea-ink-soft)">
              Format
            </label>
            <div className="flex gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => setFormat('pdf')}
                className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-xs font-medium transition-colors ${
                  format === 'pdf'
                    ? 'border-(--sea-ink) bg-(--sea-ink) text-white'
                    : 'border-(--line) text-(--sea-ink) hover:bg-action-hover'
                }`}
              >
                <FileText className="size-4" />
                PDF — Summary
              </button>
              <button
                type="button"
                onClick={() => setFormat('excel')}
                className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-xs font-medium transition-colors ${
                  format === 'excel'
                    ? 'border-(--sea-ink) bg-(--sea-ink) text-white'
                    : 'border-(--line) text-(--sea-ink) hover:bg-action-hover'
                }`}
              >
                <FileSpreadsheet className="size-4" />
                Excel — Raw data
              </button>
              <button
                type="button"
                onClick={() => setFormat('csv')}
                className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-xs font-medium transition-colors ${
                  format === 'csv'
                    ? 'border-(--sea-ink) bg-(--sea-ink) text-white'
                    : 'border-(--line) text-(--sea-ink) hover:bg-action-hover'
                }`}
              >
                <FileSpreadsheet className="size-4" />
                CSV — Table
              </button>
            </div>
          </div>

          {error && (
            <p className="mb-4 rounded-lg border border-red-900/40 bg-red-950/40 px-3 py-2 text-sm text-red-200">
              {error}
            </p>
          )}
          {success && (
            <p className="mb-4 rounded-lg border border-green-900/40 bg-green-950/40 px-3 py-2 text-sm text-green-200">
              {success}
            </p>
          )}

          <Button
            onClick={handleGenerate}
            disabled={isGenerating}
            className="w-full"
          >
            <Download className="size-4" />
            {isGenerating
              ? 'Preparing report...'
              : `Generate ${format.toUpperCase()} Report`}
          </Button>
        </div>

        {/* Info panel */}
        <div className="rounded-xl border border-(--line) bg-white p-6 dark:bg-zinc-900">
          <h2 className="mb-4 text-sm font-semibold text-(--sea-ink)">
            About Reports
          </h2>

          <div className="flex flex-col gap-4 text-xs text-(--sea-ink-soft)">
            <div>
              <h3 className="mb-1 font-semibold text-(--sea-ink)">
                PDF Reports
              </h3>
              <ul className="list-disc pl-4 space-y-1">
                <li>Alert count by severity level</li>
                <li>Top attacks and suspicious flows</li>
                <li>Hourly log volume</li>
                <li>Overall health status</li>
                <li>Global risk score</li>
                <li>Crisis Room indicators</li>
                <li>Human action summary</li>
              </ul>
            </div>

            <div>
              <h3 className="mb-1 font-semibold text-(--sea-ink)">
                Excel / CSV Exports
              </h3>
              <ul className="list-disc pl-4 space-y-1">
                <li>Precise timestamp</li>
                <li>Source and destination IP</li>
                <li>Username involved</li>
                <li>Event type and severity (INFO to CRITICAL)</li>
                <li>Session or file transfer ID</li>
                <li>Affected machine/entity</li>
                <li>Action result</li>
              </ul>
            </div>

            <div className="rounded-lg border border-(--line) bg-(--surface) p-3">
              <div className="flex items-center gap-2 mb-1">
                <Clock className="size-3" />
                <span className="font-semibold text-(--sea-ink)">
                  Scheduling
                </span>
              </div>
              <p>
                Automated daily and weekly report scheduling is available via
                the admin settings panel (coming soon).
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Available Reports Archive */}
      <div className="rounded-xl border border-(--line) bg-white p-6 dark:bg-zinc-900 mt-6">
        <div className="flex items-center gap-2 mb-4">
          <FileText className="size-5 text-(--sea-ink)" />
          <h2 className="text-sm font-semibold text-(--sea-ink)">
            Available Reports Archive
          </h2>
        </div>
        <div className="border border-(--line) rounded-lg overflow-hidden text-xs">
          {archive.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              No reports archived on the server yet.
            </div>
          ) : (
            <table className="w-full text-left">
              <thead>
                <tr className="bg-(--surface) border-b border-(--line) text-(--sea-ink-soft) font-semibold">
                  <th className="p-3">Job ID</th>
                  <th className="p-3">Format</th>
                  <th className="p-3">Period</th>
                  <th className="p-3">Created At</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {archive.map((job) => (
                  <tr
                    key={job.jobId}
                    className="border-b border-(--line) last:border-0 hover:bg-(--link-bg-hover)"
                  >
                    <td className="p-3 font-mono text-(--sea-ink-soft)">
                      {job.jobId.slice(0, 12)}...
                    </td>
                    <td className="p-3 uppercase font-semibold text-(--sea-ink)">
                      {job.format}
                    </td>
                    <td className="p-3 text-(--sea-ink-soft)">
                      {job.start_date} to {job.end_date}
                    </td>
                    <td className="p-3 text-(--sea-ink-soft)">
                      {new Date(job.created_at || Date.now()).toLocaleString()}
                    </td>
                    <td className="p-3">
                      <Badge
                        variant="outline"
                        className={
                          job.status === 'ready'
                            ? 'bg-green-500/10 text-green-500 border-green-500/20'
                            : job.status === 'failed'
                              ? 'bg-red-500/10 text-red-500 border-red-500/20'
                              : 'bg-amber-500/10 text-amber-500 border-amber-500/20'
                        }
                      >
                        {job.status}
                      </Badge>
                    </td>
                    <td className="p-3 text-right">
                      {job.status === 'ready' && (
                        <a
                          href={`${import.meta.env.VITE_API_URL || ''}/api/v1/reports/download/${job.jobId}`}
                          download
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Button size="xs" variant="outline">
                            <Download className="size-3.5 mr-1" />
                            Download
                          </Button>
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
