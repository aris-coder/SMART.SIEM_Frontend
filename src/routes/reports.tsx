import { useState, useCallback } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { generateReport } from '#/lib/incidents/api'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import {
  FileText,
  Download,
  FileSpreadsheet,
  Calendar,
  Clock,
} from 'lucide-react'

export const Route = createFileRoute('/reports')({
  component: ReportsPage,
})

function ReportsPage() {
  const [format, setFormat] = useState<'pdf' | 'excel'>('pdf')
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

      const ext = format === 'pdf' ? 'pdf' : 'xlsx'
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `siem-report-${startDate}-to-${endDate}.${ext}`
      a.click()
      URL.revokeObjectURL(url)
      setSuccess('Report generated and downloaded successfully.')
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
  }, [startDate, endDate, format])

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
                  className="rounded-lg border border-(--line) px-3 py-1.5 text-xs font-medium text-(--sea-ink) transition-colors hover:bg-(--link-bg-hover)"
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
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setFormat('pdf')}
                className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-xs font-medium transition-colors ${
                  format === 'pdf'
                    ? 'border-(--sea-ink) bg-(--sea-ink) text-white'
                    : 'border-(--line) text-(--sea-ink) hover:bg-(--link-bg-hover)'
                }`}
              >
                <FileText className="size-4" />
                PDF — Summary with charts
              </button>
              <button
                type="button"
                onClick={() => setFormat('excel')}
                className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-xs font-medium transition-colors ${
                  format === 'excel'
                    ? 'border-(--sea-ink) bg-(--sea-ink) text-white'
                    : 'border-(--line) text-(--sea-ink) hover:bg-(--link-bg-hover)'
                }`}
              >
                <FileSpreadsheet className="size-4" />
                Excel — Raw event data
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
              ? 'Generating...'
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
    </div>
  )
}
