import { useState, useCallback } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  listIncidents,
  updateIncident,
  getDashboardStats,
  verifyBatchIntegrity,
} from '#/lib/incidents/api'
import type {
  Incident,
  IncidentSeverity,
  IncidentStatus,
} from '#/lib/incidents/api'
import {
  executePlaybook,
  listIncidentActions,
  undoSoarAction,
} from '#/lib/soar/api'
import { useCurrentUser } from '#/lib/auth/hooks'
import { requireRole } from '#/lib/auth/guards'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '#/components/ui/sheet'
import {
  AlertTriangle,
  AlertCircle,
  Info,
  ShieldAlert,
  ChevronRight,
  Play,
  UserCheck,
} from 'lucide-react'

export const Route = createFileRoute('/incidents')({
  beforeLoad: requireRole(['ANALYST', 'ADMIN']),
  component: IncidentsPage,
})

const severityColors: Record<IncidentSeverity, string> = {
  CRITICAL: 'bg-severity-critical-bg text-severity-critical-text border-severity-critical-border',
  HIGH: 'bg-severity-high-bg text-severity-high-text border-severity-high-border',
  WARNING:
    'bg-severity-warning-bg text-severity-warning-text border-severity-warning-border',
  INFO: 'bg-severity-info-bg text-severity-info-text border-severity-info-border',
}

const severityIcons: Record<IncidentSeverity, React.ReactNode> = {
  CRITICAL: (
    <ShieldAlert className="size-4 shrink-0 text-severity-critical-icon" />
  ),
  HIGH: (
    <AlertTriangle className="size-4 shrink-0 text-severity-high-icon" />
  ),
  WARNING: (
    <AlertCircle className="size-4 shrink-0 text-severity-warning-icon" />
  ),
  INFO: <Info className="size-4 shrink-0 text-severity-info-icon" />,
}

const statusColors: Record<IncidentStatus, string> = {
  OPEN: 'bg-status-open-bg text-status-open-text',
  IN_PROGRESS:
    'bg-status-inprogress-bg text-status-inprogress-text border border-status-inprogress-border',
  RESOLVED:
    'bg-status-resolved-bg text-status-resolved-text border border-status-resolved-border',
  FALSE_POSITIVE:
    'bg-status-falsepositive-bg text-status-falsepositive-text border border-status-falsepositive-border',
}

function IncidentsPage() {
  const { data: user } = useCurrentUser()
  const queryClient = useQueryClient()
  const role = user?.role ?? 'READER'
  const canUpdate = role === 'ANALYST' || role === 'ADMIN'

  const [statusTab, setStatusTab] = useState<IncidentStatus | 'ALL'>('ALL')
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(
    null,
  )
  const [detailsOpen, setDetailsOpen] = useState(false)

  // Queries
  const { data: stats } = useQuery({
    queryKey: ['dashboard', 'stats'],
    queryFn: getDashboardStats,
    staleTime: 10_000,
  })

  const filters = statusTab === 'ALL' ? undefined : { status: statusTab }
  const { data: incidents = [], isLoading } = useQuery({
    queryKey: ['incidents', filters],
    queryFn: () => listIncidents(filters),
  })

  // Mutation
  const updateMutation = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string
      status: 'IN_PROGRESS' | 'RESOLVED' | 'FALSE_POSITIVE'
    }) => updateIncident(id, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['incidents'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'stats'] })
    },
  })

  // SOAR / Integrity states & queries
  const [selectedPlaybook, setSelectedPlaybook] = useState('block_ip')
  const [playbookMode, setPlaybookMode] = useState<'AUTO' | 'CONFIRM'>('CONFIRM')
  const [integrityResult, setIntegrityResult] = useState<{ verified: boolean; hash: string } | null>(null)

  const { data: incidentActions = [], isLoading: actionsLoading } = useQuery({
    queryKey: ['soar', 'actions', selectedIncident?.id],
    queryFn: () => listIncidentActions(selectedIncident!.id),
    enabled: !!selectedIncident && canUpdate,
  })

  const executePlaybookMutation = useMutation({
    mutationFn: (playbookName: string) =>
      executePlaybook({
        incident_id: selectedIncident!.id,
        playbook_name: playbookName as any,
        mode: playbookMode,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['soar', 'actions', selectedIncident?.id] })
      queryClient.invalidateQueries({ queryKey: ['soar', 'pending'] })
    },
    onError: (err) => {
      alert('Failed to trigger playbook: ' + (err as Error).message)
    },
  })

  const undoActionMutation = useMutation({
    mutationFn: undoSoarAction,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['soar', 'actions', selectedIncident?.id] })
      alert('Undo action requested successfully.')
    },
    onError: (err) => {
      alert('Failed to undo action: ' + (err as Error).message)
    },
  })

  const checkIntegrityMutation = useMutation({
    mutationFn: verifyBatchIntegrity,
    onSuccess: (res) => {
      setIntegrityResult(res)
    },
    onError: (err) => {
      alert('Integrity check failed: ' + (err as Error).message)
    },
  })

  const handleTriggerPlaybook = useCallback(() => {
    executePlaybookMutation.mutate(selectedPlaybook)
  }, [executePlaybookMutation, selectedPlaybook])

  const handleSelectIncident = useCallback((incident: Incident) => {
    setSelectedIncident(incident)
    setDetailsOpen(true)
  }, [])

  const handleCloseDetails = useCallback(() => {
    setDetailsOpen(false)
    setSelectedIncident(null)
    setIntegrityResult(null)
  }, [])

  const handleStatusChange = useCallback(
    async (
      id: string,
      status: 'IN_PROGRESS' | 'RESOLVED' | 'FALSE_POSITIVE',
    ) => {
      await updateMutation.mutateAsync({ id, status })
      if (selectedIncident?.id === id) {
        setSelectedIncident((prev) => (prev ? { ...prev, status } : null))
      }
    },
    [updateMutation, selectedIncident],
  )

  const tabs: Array<{ key: IncidentStatus | 'ALL'; label: string }> = [
    { key: 'ALL', label: 'All' },
    { key: 'OPEN', label: 'Open' },
    { key: 'IN_PROGRESS', label: 'In Progress' },
    { key: 'RESOLVED', label: 'Resolved' },
    { key: 'FALSE_POSITIVE', label: 'False Positive' },
  ]

  // Backend already filters by status via the query params.
  // No client-side filtering needed.
  const filteredIncidents = incidents

  return (
    <div className="flex flex-col gap-6 p-4 lg:p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-(--sea-ink)">
            Incidents
          </h1>
          <p className="text-xs text-(--sea-ink-soft)">
            Correlated security alerts and triage
          </p>
        </div>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          {
            label: 'Critical Alerts',
            value: stats?.critical_alerts ?? '—',
            tone: 'text-severity-critical-icon',
          },
          {
            label: 'High Alerts',
            value: stats?.high_alerts ?? '—',
            tone: 'text-severity-high-icon',
          },
          {
            label: 'Open Incidents',
            value: stats?.open_incidents ?? '—',
            tone: 'text-(--sea-ink)',
          },
          {
            label: 'System',
            value: stats?.system_status ?? '—',
            tone: 'text-status-resolved-text',
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-(--line) bg-card p-4"
          >
            <p className="text-xs text-(--sea-ink-soft)">{stat.label}</p>
            <p className={`mt-1 text-2xl font-semibold ${stat.tone}`}>
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-(--line)">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusTab(tab.key)}
            className={`px-4 py-2.5 text-xs font-medium transition-colors ${
              statusTab === tab.key
                ? 'border-b-2 border-primary text-(--sea-ink)'
                : 'text-(--sea-ink-soft) hover:text-(--sea-ink)'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Incidents list */}
      <div className="flex flex-col gap-2">
        {isLoading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            Loading incidents...
          </div>
        ) : filteredIncidents.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            No incidents found
          </div>
        ) : (
          filteredIncidents.map((incident) => (
            <button
              key={incident.id}
              type="button"
              onClick={() => handleSelectIncident(incident)}
              className="flex w-full items-start gap-3 rounded-xl border border-(--line) bg-card p-4 text-left transition-colors hover:bg-(--link-bg-hover)"
            >
              {severityIcons[incident.severity]}
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-(--sea-ink)">
                      {incident.summary}
                    </p>
                    <p className="mt-0.5 text-xs text-(--sea-ink-soft)">
                      {incident.rule.name} ·{' '}
                      {new Date(incident.triggered_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge
                      className={severityColors[incident.severity]}
                      variant="outline"
                    >
                      {incident.severity}
                    </Badge>
                    <Badge
                      className={statusColors[incident.status]}
                      variant="outline"
                    >
                      {incident.status}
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
            <SheetTitle className="sr-only">Incident Details</SheetTitle>
          </SheetHeader>

          {selectedIncident && (
            <div className="flex flex-col gap-6">
              {/* Header */}
              <div className="flex items-start gap-3">
                {severityIcons[selectedIncident.severity]}
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-(--sea-ink)">
                    {selectedIncident.summary}
                  </h2>
                  <p className="mt-0.5 text-xs text-(--sea-ink-soft)">
                    {selectedIncident.rule.name} · ID:{' '}
                    {selectedIncident.id.slice(0, 8)}
                  </p>
                </div>
              </div>

              {/* Details grid */}
              <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                {[
                  { label: 'Severity', value: selectedIncident.severity },
                  { label: 'Status', value: selectedIncident.status },
                  {
                    label: 'Confidence',
                    value: `${selectedIncident.confidence_score}%`,
                  },
                  {
                    label: 'Triggered',
                    value: new Date(
                      selectedIncident.triggered_at,
                    ).toLocaleString(),
                  },
                  {
                    label: 'Assigned To',
                    value: selectedIncident.assigned_to ?? 'Unassigned',
                  },
                  {
                    label: 'Resolved At',
                    value: selectedIncident.resolved_at
                      ? new Date(selectedIncident.resolved_at).toLocaleString()
                      : '—',
                  },
                ].map((field) => (
                  <div key={field.label}>
                    <dt className="text-xs font-medium text-(--sea-ink-soft) uppercase tracking-wider">
                      {field.label}
                    </dt>
                    <dd className="mt-1 text-sm text-(--sea-ink)">
                      {field.label === 'Severity' ? (
                        <Badge
                          className={severityColors[selectedIncident.severity]}
                          variant="outline"
                        >
                          {field.value}
                        </Badge>
                      ) : field.label === 'Status' ? (
                        <Badge
                          className={statusColors[selectedIncident.status]}
                          variant="outline"
                        >
                          {field.value}
                        </Badge>
                      ) : (
                        field.value
                      )}
                    </dd>
                  </div>
                ))}
              </div>

              {/* Related entities */}
              {selectedIncident.related_entities.hosts &&
                selectedIncident.related_entities.hosts.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs font-semibold text-(--sea-ink-soft) uppercase tracking-wider">
                      Affected Hosts
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {selectedIncident.related_entities.hosts.map((host) => (
                        <Badge key={host} variant="outline">
                          {host}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

              {/* Data Integrity Audit (FR-02.3) */}
              {selectedIncident.batch_manifest_id && (
                <div className="rounded-xl border border-(--line) p-4 flex flex-col gap-3 bg-(--surface)">
                  <div>
                    <h3 className="text-xs font-semibold text-(--sea-ink) uppercase tracking-wider">
                      Logs Batch Integrity
                    </h3>
                    <p className="text-[10px] text-(--sea-ink-soft) mt-0.5 font-mono">
                      Batch ID: {selectedIncident.batch_manifest_id}
                    </p>
                  </div>
                  {integrityResult ? (
                    <div className={`p-2.5 rounded-lg border text-xs ${
                      integrityResult.verified 
                        ? 'bg-green-500/10 text-green-600 border-green-500/20'
                        : 'bg-red-500/10 text-red-600 border-red-500/20'
                    }`}>
                      <p className="font-semibold">
                        {integrityResult.verified ? '✓ Integrity Verified Successfully' : '✗ Integrity Failure detected'}
                      </p>
                      <p className="mt-1 font-mono text-[10px] break-all">
                        SHA-256: {integrityResult.hash}
                      </p>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full text-xs font-semibold"
                      onClick={() => checkIntegrityMutation.mutate(selectedIncident.batch_manifest_id!)}
                      disabled={checkIntegrityMutation.isPending}
                    >
                      {checkIntegrityMutation.isPending ? 'Verifying SHA-256...' : 'Verify Cryptographic Integrity'}
                    </Button>
                  )}
                </div>
              )}

              {/* SOAR Automation Action History & Playbooks (FR-05.1 & SOAR) */}
              {canUpdate && (
                <div className="rounded-xl border border-(--line) p-4 flex flex-col gap-4">
                  <div>
                    <h3 className="text-xs font-semibold text-(--sea-ink) uppercase tracking-wider">
                      SOAR Incident Response
                    </h3>
                    <p className="text-[10px] text-(--sea-ink-soft) mt-0.5">
                      Trigger automated containment playbooks on active firewall
                    </p>
                  </div>

                  {/* Actions History */}
                  <div className="flex flex-col gap-2">
                    <p className="text-[10px] font-semibold text-(--sea-ink-soft) uppercase">Action Log</p>
                    {actionsLoading ? (
                      <p className="text-xs text-muted-foreground animate-pulse">Loading containment history...</p>
                    ) : incidentActions.length === 0 ? (
                      <p className="text-xs text-muted-foreground bg-(--surface) p-3 rounded-lg border border-(--line)">No containment actions executed yet.</p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {incidentActions.map((action) => (
                          <div key={action.id} className="flex items-center justify-between p-2.5 rounded-lg border border-(--line) bg-white dark:bg-zinc-950 text-xs">
                            <div>
                              <div className="flex items-center gap-1.5 font-semibold text-(--sea-ink)">
                                <Badge variant="outline" className="text-[9px] uppercase">
                                  {action.action_type}
                                </Badge>
                                <span>{action.target}</span>
                              </div>
                              <p className="text-[10px] text-(--sea-ink-soft) mt-0.5">
                                Status: <span className={action.status === 'SUCCESS' ? 'text-green-500 font-semibold' : 'text-amber-500'}>{action.status}</span>
                                {action.executed_by && ` · by ${action.executed_by}`}
                              </p>
                            </div>
                            {action.status === 'SUCCESS' && (
                              <Button
                                size="xs"
                                variant="outline"
                                onClick={() => undoActionMutation.mutate(action.id)}
                                disabled={undoActionMutation.isPending}
                              >
                                Undo
                              </Button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Trigger new Playbook */}
                  <div className="flex flex-col gap-3 border-t border-(--line) pt-3">
                    <p className="text-[10px] font-semibold text-(--sea-ink-soft) uppercase">Trigger Containment Playbook</p>
                    <div className="flex gap-2">
                      <select
                        value={selectedPlaybook}
                        onChange={(e) => setSelectedPlaybook(e.target.value)}
                        className="flex-1 rounded-md border border-(--line) bg-transparent px-2.5 py-1.5 text-xs text-(--sea-ink) outline-none"
                      >
                        <option value="block_ip">Block Source IP (pfSense)</option>
                        <option value="isolate_endpoint">Isolate Host Endpoint</option>
                        <option value="block_port">Block Dest Port (3389/etc.)</option>
                        <option value="temporary_block">Temp Block IP (1800s)</option>
                        <option value="disable_account">Disable User Account</option>
                        <option value="notify_teams">Send Teams Alert</option>
                      </select>
                      <select
                        value={playbookMode}
                        onChange={(e) => setPlaybookMode(e.target.value as 'AUTO' | 'CONFIRM')}
                        className="rounded-md border border-(--line) bg-transparent px-2.5 py-1.5 text-xs text-(--sea-ink) outline-none"
                      >
                        <option value="CONFIRM">Confirm</option>
                        <option value="AUTO">Auto</option>
                      </select>
                      <Button
                        size="sm"
                        onClick={handleTriggerPlaybook}
                        disabled={executePlaybookMutation.isPending}
                      >
                        Execute
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* Status Actions */}
              {canUpdate && selectedIncident.status === 'OPEN' && (
                <Button
                  onClick={() =>
                    handleStatusChange(selectedIncident.id, 'IN_PROGRESS')
                  }
                  disabled={updateMutation.isPending}
                >
                  <Play className="size-3.5" />
                  {updateMutation.isPending
                    ? 'Updating...'
                    : 'Acknowledge & Start Investigation'}
                </Button>
              )}

              {canUpdate && selectedIncident.status === 'IN_PROGRESS' && (
                <div className="flex flex-col gap-2">
                  <Button
                    variant="default"
                    onClick={() =>
                      handleStatusChange(selectedIncident.id, 'RESOLVED')
                    }
                    disabled={updateMutation.isPending}
                  >
                    <UserCheck className="size-3.5" />
                    Mark as Resolved
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() =>
                      handleStatusChange(selectedIncident.id, 'FALSE_POSITIVE')
                    }
                    disabled={updateMutation.isPending}
                  >
                    Mark as False Positive
                  </Button>
                </div>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}
