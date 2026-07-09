import { useState, useCallback } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { requireRole } from '#/lib/auth/guards'
import { useCurrentUser } from '#/lib/auth/hooks'
import {
  useFlaggedEvents,
  useUpdateFlagStatus,
  useUnflagEvent,
} from '#/lib/logs/hooks'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '#/components/ui/sheet'
import {
  Flag,
  Search,
  Shield,
  Inbox,
  ChevronRight,
  Trash2,
  Link2,
} from 'lucide-react'
import { cn } from '#/lib/utils'
import type { FlaggedEvent, FlagStatus } from '#/types'

export const Route = createFileRoute('/flagged')({
  beforeLoad: requireRole(['ANALYST', 'ADMIN']),
  component: FlaggedPage,
})

const statusColors: Record<FlagStatus, string> = {
  OPEN: 'bg-status-open-bg text-status-open-text',
  INVESTIGATING:
    'bg-status-inprogress-bg text-status-inprogress-text border border-status-inprogress-border',
  RESOLVED:
    'bg-status-resolved-bg text-status-resolved-text border border-status-resolved-border',
  FALSE_POSITIVE:
    'bg-status-falsepositive-bg text-status-falsepositive-text border border-status-falsepositive-border',
}

const statusLabels: Record<FlagStatus, string> = {
  OPEN: 'Open',
  INVESTIGATING: 'Investigating',
  RESOLVED: 'Resolved',
  FALSE_POSITIVE: 'False Positive',
}

function FlaggedPage() {
  const { data: user } = useCurrentUser()
  const role = user?.role ?? 'READER'
  const canManage = role === 'ANALYST' || role === 'ADMIN'

  const [statusFilter, setStatusFilter] = useState<string>('OPEN')
  const [page, setPage] = useState(0)
  const [pageSize] = useState(50)
  const [selectedFlag, setSelectedFlag] = useState<FlaggedEvent | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [investigationId, setInvestigationId] = useState<string>('')

  const queryParams = {
    status: statusFilter !== 'ALL' ? (statusFilter as FlagStatus) : undefined,
    from: page * pageSize,
    size: pageSize,
    ...(investigationId.trim()
      ? { investigation_id: investigationId.trim() }
      : {}),
  }

  const { data: flaggedResponse, isLoading } = useFlaggedEvents(
    queryParams,
  )
  const flaggedEvents = flaggedResponse?.items ?? []
  const flaggedTotal = flaggedResponse?.total ?? 0
  const updateStatus = useUpdateFlagStatus()
  const unflagMutation = useUnflagEvent()

  const handleSelectFlag = useCallback((flag: FlaggedEvent) => {
    setSelectedFlag(flag)
    setDetailsOpen(true)
  }, [])

  const handleCloseDetails = useCallback(() => {
    setDetailsOpen(false)
    setSelectedFlag(null)
  }, [])

  const handleStatusChange = useCallback(
    async (hash: string, status: FlagStatus) => {
      await updateStatus.mutateAsync({ ingestionHash: hash, status })
      if (selectedFlag?.ingestion_hash === hash) {
        setSelectedFlag((prev) => (prev ? { ...prev, status } : null))
      }
    },
    [updateStatus, selectedFlag],
  )

  const handleUnflag = useCallback(
    async (hash: string) => {
      await unflagMutation.mutateAsync(hash)
      if (selectedFlag?.ingestion_hash === hash) {
        handleCloseDetails()
      }
    },
    [unflagMutation, selectedFlag, handleCloseDetails],
  )

  const flagsByStatus: Array<{
    key: FlagStatus | 'ALL'
    label: string
    count: number
  }> = [
    { key: 'ALL', label: 'All', count: 0 },
    { key: 'OPEN', label: 'Open', count: 0 },
    { key: 'INVESTIGATING', label: 'Investigating', count: 0 },
    { key: 'RESOLVED', label: 'Resolved', count: 0 },
    { key: 'FALSE_POSITIVE', label: 'False Positive', count: 0 },
  ]

  return (
    <div className="flex flex-col gap-6 p-4 lg:p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-(--sea-ink)">
            Flagged Events
          </h1>
          <p className="text-xs text-(--sea-ink-soft)">
            Security events flagged for investigation
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-(--sea-ink-soft)">
            {flaggedTotal} flagged
          </span>
        </div>
      </div>

      {/* Filters bar */}
      <div className="flex items-center gap-3">
        <div className="flex gap-1 border-b border-(--line)">
          {flagsByStatus.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setStatusFilter(tab.key)
                setPage(0)
              }}
              className={cn(
                'px-4 py-2.5 text-xs font-medium transition-colors',
                statusFilter === tab.key
                  ? 'border-b-2 border-primary text-(--sea-ink)'
                  : 'text-(--sea-ink-soft) hover:text-(--sea-ink)',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <Search className="size-3.5 text-(--sea-ink-soft)" />
          <input
            type="text"
            placeholder="Investigation ID..."
            value={investigationId}
            onChange={(e) => {
              setInvestigationId(e.target.value)
              setPage(0)
            }}
            className="h-7 w-48 rounded-md border border-(--line) bg-transparent px-2 text-xs outline-none focus:border-(--lagoon)"
          />
        </div>
      </div>

      {/* Flagged list */}
      <div className="flex flex-col gap-2">
        {isLoading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            Loading flagged events...
          </div>
        ) : flaggedEvents.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-(--line) bg-card px-4 py-16">
            <Inbox className="mb-3 size-10 text-muted-foreground" />
            <p className="mb-1 text-sm font-semibold text-foreground">
              No flagged events
            </p>
            <p className="text-xs text-muted-foreground">
              {statusFilter !== 'ALL'
                ? `No ${statusFilter.toLowerCase()} flags found.`
                : 'Flag events from the Log Explorer to see them here.'}
            </p>
          </div>
        ) : (
          flaggedEvents.map((flag) => (
            <button
              key={flag.ingestion_hash}
              type="button"
              onClick={() => handleSelectFlag(flag)}
              className="flex w-full items-start gap-3 rounded-xl border border-(--line) bg-card p-4 text-left transition-colors hover:bg-(--link-bg-hover)"
            >
              <Flag
                className={cn(
                  'size-4 shrink-0 mt-0.5',
                  flag.status === 'OPEN'
                    ? 'text-amber-500'
                    : flag.status === 'INVESTIGATING'
                      ? 'text-blue-500'
                      : 'text-muted-foreground',
                )}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-(--sea-ink)">
                        {flag.reason || 'No reason provided'}
                      </span>
                    </div>
                    <p className="mt-0.5 flex items-center gap-2 text-xs text-(--sea-ink-soft)">
                      <span className="font-mono">
                        {flag.ingestion_hash.slice(0, 16)}&hellip;
                      </span>
                      <span>·</span>
                      <span>by {flag.user?.username || flag.username || 'Unknown'}</span>
                      <span>·</span>
                      <span>
                        {new Date(flag.flagged_at).toLocaleString()}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {flag.investigation_id && (
                      <Badge variant="outline" className="text-[10px] gap-1">
                        <Shield className="size-2.5" />
                        Group
                      </Badge>
                    )}
                    <Badge
                      className={statusColors[flag.status]}
                      variant="outline"
                    >
                      {statusLabels[flag.status]}
                    </Badge>
                    <ChevronRight className="size-4 text-(--sea-ink-soft)" />
                  </div>
                </div>
              </div>
            </button>
          ))
        )}
      </div>

      {/* Details Sheet */}
      <Sheet open={detailsOpen} onOpenChange={handleCloseDetails}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-xl overflow-y-auto p-6"
        >
          <SheetHeader>
            <SheetTitle className="sr-only">Flag Details</SheetTitle>
          </SheetHeader>

          {selectedFlag && (
            <div className="flex flex-col gap-6">
              {/* Header */}
              <div className="flex items-start gap-3">
                <Flag className="size-5 text-amber-500 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-(--sea-ink)">
                    {selectedFlag.reason || 'Flagged Event'}
                  </h2>
                  <p className="mt-0.5 text-xs text-(--sea-ink-soft) font-mono">
                    {selectedFlag.ingestion_hash}
                  </p>
                </div>
              </div>

              {/* Status badge + actions */}
              <div className="flex items-center gap-3">
                <Badge
                  className={statusColors[selectedFlag.status]}
                  variant="outline"
                >
                  {statusLabels[selectedFlag.status]}
                </Badge>
                <span className="text-xs text-(--sea-ink-soft)">
                  Flagged by {selectedFlag.user?.username || selectedFlag.username || 'Unknown'} ·{' '}
                  {new Date(selectedFlag.flagged_at).toLocaleString()}
                </span>
              </div>

              {/* Status actions */}
              {canManage && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold text-(--sea-ink-soft) uppercase tracking-wider">
                    Change Status
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        'OPEN',
                        'INVESTIGATING',
                        'RESOLVED',
                        'FALSE_POSITIVE',
                      ] as FlagStatus[]
                    )
                      .filter((s) => s !== selectedFlag.status)
                      .map((status) => (
                        <Button
                          key={status}
                          size="sm"
                          variant={
                            status === 'INVESTIGATING'
                              ? 'default'
                              : 'outline'
                          }
                          onClick={() =>
                            handleStatusChange(
                              selectedFlag.ingestion_hash,
                              status,
                            )
                          }
                          disabled={updateStatus.isPending}
                        >
                          {statusLabels[status]}
                        </Button>
                      ))}
                  </div>
                </div>
              )}

              {/* Investigation group */}
              {selectedFlag.investigation_id && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold text-(--sea-ink-soft) uppercase tracking-wider">
                    Investigation Group
                  </h3>
                  <Badge variant="outline" className="font-mono text-xs">
                    <Shield className="size-3 mr-1" />
                    {selectedFlag.investigation_id}
                  </Badge>
                  <div className="mt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setInvestigationId(
                          selectedFlag.investigation_id!,
                        )
                        handleCloseDetails()
                      }}
                    >
                      <Link2 className="size-3.5" />
                      View all in this group
                    </Button>
                  </div>
                </div>
              )}

              {/* Event snapshot */}
              {selectedFlag.event_snapshot && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold text-(--sea-ink-soft) uppercase tracking-wider">
                    Event Snapshot
                  </h3>
                  <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-(--line) bg-(--surface) p-3 font-mono text-[10px] leading-relaxed text-(--sea-ink)">
                    {JSON.stringify(selectedFlag.event_snapshot, null, 2)}
                  </pre>
                </div>
              )}

              {/* Unflag */}
              {canManage && (
                <Button
                  variant="outline"
                  className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/20"
                  onClick={() =>
                    handleUnflag(selectedFlag.ingestion_hash)
                  }
                  disabled={unflagMutation.isPending}
                >
                  <Trash2 className="size-3.5" />
                  {unflagMutation.isPending
                    ? 'Removing...'
                    : 'Remove Flag'}
                </Button>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}
