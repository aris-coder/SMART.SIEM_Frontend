import { useState, useCallback } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { requireRole } from '#/lib/auth/guards'
import {
  getFirewallStatus,
  getFirewallHealth,
  listFirewallRules,
  deleteFirewallRule,
  getPendingExecutions,
  approveExecution,
  abortPlaybook,
  listAliases,
  createAlias,
  deleteAlias,
  directBlockIp,
  directBlockPort,
  directTempBlock,
  directCheckIp,
  unblockIp,
  executePlaybook,
} from '#/lib/soar/api'
import { listIncidents } from '#/lib/incidents/api'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '#/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import {
  Zap,
  Activity,
  Shield,
  ShieldAlert,
  Server,
  CheckCircle,
  XCircle,
  Plus,
  Trash2,
  Ban,
  Search,
  Clock,
  Play,
  Timer,
  Unlock,
  Grip,
} from 'lucide-react'

export const Route = createFileRoute('/soar')({
  beforeLoad: requireRole(['ANALYST', 'ADMIN']),
  component: SoarPage,
})

// ── Quick-Action Dialog helpers ─────────────────────────────────────────

type DialogState<T = unknown> =
  | { open: false }
  | { open: true; kind: string; extra?: T }

function QuickActionCard({
  icon,
  label,
  description,
  color,
  onClick,
}: {
  icon: React.ReactNode
  label: string
  description: string
  color: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-start gap-1.5 rounded-xl border border-(--line) bg-white p-4 text-left transition-all hover:shadow-md hover:-translate-y-0.5 dark:bg-zinc-900"
    >
      <div className={`rounded-lg p-2 ${color}`}>{icon}</div>
      <span className="text-sm font-semibold text-(--sea-ink)">{label}</span>
      <span className="text-[11px] text-(--sea-ink-soft) leading-tight">
        {description}
      </span>
    </button>
  )
}

function FeedbackMessage({
  type,
  message,
  onClose,
}: {
  type: 'success' | 'error'
  message: string
  onClose: () => void
}) {
  const bg =
    type === 'success'
      ? 'bg-green-500/10 border-green-500/20 text-green-600'
      : 'bg-red-500/10 border-red-500/20 text-red-600'
  return (
    <div
      className={`flex items-center justify-between rounded-lg border p-3 text-xs ${bg}`}
    >
      <span className="font-medium">{message}</span>
      <button
        type="button"
        onClick={onClose}
        className="ml-3 opacity-60 hover:opacity-100"
      >
        <XCircle className="size-3.5" />
      </button>
    </div>
  )
}

// ── Recent Activity: shows pending playbook executions ─────────────────
function RecentActivity() {
  const { data: pending = [] } = useQuery({
    queryKey: ['soar', 'pending'],
    queryFn: getPendingExecutions,
    staleTime: 5_000,
  })

  // Flatten into a timeline — skip null/undefined items and items without execution_id
  const timeline: Array<{
    id: string
    type: 'pending'
    label: string
    target?: string
    time: string
    status: string
  }> = []

  for (let i = 0; i < pending.length; i++) {
    const p = pending[i]
    if (!p || !p.execution_id) continue
    timeline.push({
      id: `pending-${p.execution_id}`,
      type: 'pending',
      label: p.playbook_name?.replace(/_/g, ' ') || 'Unknown',
      target: p.target,
      time: p.requested_at,
      status: 'PENDING',
    })
  }

  return (
    <div className="flex flex-col gap-2">
      {timeline.length === 0 && (
        <div className="rounded-lg border border-(--line) bg-(--surface) p-6 text-center text-xs text-(--sea-ink-soft)">
          No recent SOAR activity.
        </div>
      )}
      {timeline.map((item) => (
        <div
          key={item.id}
          className="flex items-center justify-between rounded-lg border border-(--line) bg-white p-3 text-xs dark:bg-zinc-900"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`shrink-0 rounded-full p-1.5 ${
                item.status === 'PENDING'
                  ? 'bg-amber-500/10 text-amber-500'
                  : item.status === 'SUCCESS'
                    ? 'bg-green-500/10 text-green-500'
                    : 'bg-zinc-100 text-zinc-400 dark:bg-zinc-800'
              }`}
            >
              {item.type === 'pending' ? (
                <Clock className="size-3" />
              ) : (
                <Activity className="size-3" />
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate font-semibold text-(--sea-ink) capitalize">
                {item.label}
              </p>
              <p className="text-[10px] text-(--sea-ink-soft)">
                {item.target && `→ ${item.target} · `}
                {new Date(item.time).toLocaleString()}
              </p>
            </div>
          </div>
          <Badge
            variant="outline"
            className={
              item.status === 'PENDING'
                ? 'bg-amber-500/10 text-amber-600 border-amber-500/20 shrink-0'
                : item.status === 'SUCCESS'
                  ? 'bg-green-500/10 text-green-600 border-green-500/20 shrink-0'
                  : 'shrink-0'
            }
          >
            {item.status || 'PENDING'}
          </Badge>
        </div>
      ))}
    </div>
  )
}

// ── Page Component ──────────────────────────────────────────────────────

function SoarPage() {
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<'overview' | 'rules' | 'aliases'>('overview')
  const [createAliasOpen, setCreateAliasOpen] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  // Alias form state
  const [aliasName, setAliasName] = useState('')
  const [aliasAddresses, setAliasAddresses] = useState('')
  const [aliasDesc, setAliasDesc] = useState('')

  // ── Quick-action dialog state ────────────────────────────────────────
  const [dialog, setDialog] = useState<DialogState>({ open: false })

  // Block IP form
  const [blockIp, setBlockIp] = useState('')
  const [blockReason, setBlockReason] = useState('')

  // Block Port form
  const [bpIp, setBpIp] = useState('')
  const [bpPort, setBpPort] = useState('3389')
  const [bpProto, setBpProto] = useState<'tcp' | 'udp'>('tcp')
  const [bpReason, setBpReason] = useState('')

  // Temp Block form
  const [tbIp, setTbIp] = useState('')
  const [tbTtl, setTbTtl] = useState('1800')
  const [tbReason, setTbReason] = useState('')

  // Check IP form & result
  const [ciIp, setCiIp] = useState('')
  const [ciResult, setCiResult] = useState<{ blocked: boolean; details?: string } | null>(null)

  // Unblock IP form
  const [ubIp, setUbIp] = useState('')

  // Playbook execution
  const [pbIncidentId, setPbIncidentId] = useState('')
  const [pbPlaybook, setPbPlaybook] = useState('block_ip')
  const [pbMode, setPbMode] = useState<'AUTO' | 'CONFIRM'>('CONFIRM')

  // ── Queries ──────────────────────────────────────────────────────────
  const { data: status, isLoading: statusLoading } = useQuery({
    queryKey: ['soar', 'status'],
    queryFn: getFirewallStatus,
    staleTime: 15_000,
  })

  const { data: health } = useQuery({
    queryKey: ['soar', 'health'],
    queryFn: getFirewallHealth,
    staleTime: 15_000,
  })

  const { data: rules = [], isLoading: rulesLoading } = useQuery({
    queryKey: ['soar', 'rules'],
    queryFn: listFirewallRules,
    enabled: activeTab === 'rules',
  })

  const { data: aliases = [], isLoading: aliasesLoading } = useQuery({
    queryKey: ['soar', 'aliases'],
    queryFn: listAliases,
    enabled: activeTab === 'aliases',
  })

  const { data: pending = [], isLoading: pendingLoading } = useQuery({
    queryKey: ['soar', 'pending'],
    queryFn: getPendingExecutions,
    staleTime: 5_000,
  })

  // Incidents for playbook selector
  const { data: incidents = [] } = useQuery({
    queryKey: ['incidents', 'open'],
    queryFn: () => listIncidents({ status: 'OPEN' }),
  })

  // ── Mutations ────────────────────────────────────────────────────────
  const showFeedback = useCallback(
    (type: 'success' | 'error', message: string) => {
      setFeedback({ type, message })
    },
    [],
  )

  const invalidateAll = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['soar'] })
    queryClient.invalidateQueries({ queryKey: ['incidents'] })
  }, [queryClient])

  const approveMutation = useMutation({
    mutationFn: approveExecution,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['soar', 'pending'] })
      queryClient.invalidateQueries({ queryKey: ['soar', 'status'] })
      showFeedback('success', 'Playbook execution approved')
    },
    onError: (err) => showFeedback('error', `Approve failed: ${(err as Error).message}`),
  })

  const abortMutation = useMutation({
    mutationFn: (executionId: string) => abortPlaybook({ execution_id: executionId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['soar', 'pending'] })
      showFeedback('success', 'Playbook execution aborted')
    },
    onError: (err) => showFeedback('error', `Abort failed: ${(err as Error).message}`),
  })

  const deleteRuleMutation = useMutation({
    mutationFn: deleteFirewallRule,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['soar', 'rules'] })
      queryClient.invalidateQueries({ queryKey: ['soar', 'status'] })
      showFeedback('success', 'Firewall rule deleted')
    },
    onError: (err) => showFeedback('error', `Delete failed: ${(err as Error).message}`),
  })

  const createAliasMutation = useMutation({
    mutationFn: createAlias,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['soar', 'aliases'] })
      setCreateAliasOpen(false)
      setAliasName('')
      setAliasAddresses('')
      setAliasDesc('')
      showFeedback('success', 'Alias created')
    },
    onError: (err) => showFeedback('error', `Create alias failed: ${(err as Error).message}`),
  })

  const deleteAliasMutation = useMutation({
    mutationFn: deleteAlias,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['soar', 'aliases'] })
      showFeedback('success', 'Alias deleted')
    },
    onError: (err) => showFeedback('error', `Delete alias failed: ${(err as Error).message}`),
  })

  // ── Quick-action mutations ───────────────────────────────────────────
  const blockIpMutation = useMutation({
    mutationFn: () => directBlockIp({ ip: blockIp, reason: blockReason || undefined }),
    onSuccess: () => {
      showFeedback('success', `IP ${blockIp} blocked successfully`)
      setDialog({ open: false })
      setBlockIp('')
      setBlockReason('')
      invalidateAll()
    },
    onError: (err) => showFeedback('error', `Block IP failed: ${(err as Error).message}`),
  })

  const blockPortMutation = useMutation({
    mutationFn: () =>
      directBlockPort({
        ip: bpIp,
        port: Number(bpPort),
        protocol: bpProto,
        reason: bpReason || undefined,
      }),
    onSuccess: () => {
      showFeedback('success', `Port ${bpPort}/${bpProto} blocked from ${bpIp}`)
      setDialog({ open: false })
      setBpIp('')
      setBpPort('3389')
      setBpProto('tcp')
      setBpReason('')
      invalidateAll()
    },
    onError: (err) => showFeedback('error', `Block port failed: ${(err as Error).message}`),
  })

  const tempBlockMutation = useMutation({
    mutationFn: () =>
      directTempBlock({
        ip: tbIp,
        ttl_seconds: Number(tbTtl),
        reason: tbReason || undefined,
      }),
    onSuccess: () => {
      showFeedback('success', `IP ${tbIp} temporarily blocked for ${tbTtl}s`)
      setDialog({ open: false })
      setTbIp('')
      setTbTtl('1800')
      setTbReason('')
      invalidateAll()
    },
    onError: (err) => showFeedback('error', `Temp block failed: ${(err as Error).message}`),
  })

  const checkIpMutation = useMutation({
    mutationFn: () => directCheckIp(ciIp),
    onSuccess: (res) => {
      setCiResult(res)
      if (res.blocked) {
        showFeedback('success', `IP ${ciIp} is currently blocked`)
      } else {
        showFeedback('success', `IP ${ciIp} is not blocked`)
      }
    },
    onError: (err) => showFeedback('error', `Check IP failed: ${(err as Error).message}`),
  })

  const unblockIpMutation = useMutation({
    mutationFn: () => unblockIp({ ip: ubIp }),
    onSuccess: () => {
      showFeedback('success', `IP ${ubIp} unblocked`)
      setDialog({ open: false })
      setUbIp('')
      invalidateAll()
    },
    onError: (err) => showFeedback('error', `Unblock IP failed: ${(err as Error).message}`),
  })

  const executePlaybookMutation = useMutation({
    mutationFn: () =>
      executePlaybook({
        incident_id: pbIncidentId,
        playbook_name: pbPlaybook as any,
        mode: pbMode,
      }),
    onSuccess: () => {
      showFeedback('success', 'Playbook queued for execution')
      queryClient.invalidateQueries({ queryKey: ['soar', 'pending'] })
      queryClient.invalidateQueries({ queryKey: ['soar', 'status'] })
    },
    onError: (err) => showFeedback('error', `Playbook execution failed: ${(err as Error).message}`),
  })

  const handleCreateAlias = useCallback(async () => {
    if (!aliasName || !aliasAddresses) {
      showFeedback('error', 'Name and addresses are required')
      return
    }
    const addrs = aliasAddresses.split(',').map((a) => a.trim()).filter(Boolean)
    await createAliasMutation.mutateAsync({
      name: aliasName,
      addresses: addrs,
      description: aliasDesc,
    })
  }, [aliasName, aliasAddresses, aliasDesc, createAliasMutation, showFeedback])

  const closeDialog = useCallback(() => {
    setDialog({ open: false })
    setCiResult(null)
  }, [])

  const isHealthy = health?.healthy ?? status?.healthy ?? true

  // ── Render ───────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-6 p-4 lg:p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-(--sea-ink) flex items-center gap-2">
            <Zap className="size-5 text-(--lagoon)" />
            SOAR Command Center
          </h1>
          <p className="text-xs text-(--sea-ink-soft)">
            Security orchestration — firewall operations, playbook automation, and incident response
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge
            className={isHealthy ? 'bg-green-500/10 text-green-500 border-green-500/20' : 'bg-red-500/10 text-red-500 border-red-500/20'}
            variant="outline"
          >
            <Server className="size-3.5 mr-1" />
            {status?.provider || 'Firewall'} : {isHealthy ? 'Healthy' : 'Degraded'}
          </Badge>
        </div>
      </div>

      {/* Feedback banner */}
      {feedback && (
        <FeedbackMessage
          type={feedback.type}
          message={feedback.message}
          onClose={() => setFeedback(null)}
        />
      )}

      {/* Tabs */}
      <div className="flex gap-1 border-b border-(--line)">
        {[
          { id: 'overview', label: 'Overview & Actions' },
          { id: 'rules', label: 'Active Rules' },
          { id: 'aliases', label: 'pfSense Aliases' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-4 py-2.5 text-xs font-medium transition-colors ${
              activeTab === tab.id
                ? 'border-b-2 border-primary text-(--sea-ink)'
                : 'text-(--sea-ink-soft) hover:text-(--sea-ink)'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ════════════════════════ OVERVIEW TAB ════════════════════════ */}
      {activeTab === 'overview' && (
        <div className="flex flex-col gap-6">
          {/* ── Status grid ─────────────────────────────────────────── */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              {
                label: 'Firewall Provider',
                value: statusLoading ? '...' : (status?.provider || '—'),
                icon: <Server className="size-4 text-(--sea-ink-soft)" />,
              },
              {
                label: 'Active Rules Count',
                value: statusLoading ? '...' : (status?.rules_count ?? '—'),
                icon: <Shield className="size-4 text-(--sea-ink-soft)" />,
              },
              {
                label: 'Pending Approvals',
                value: pendingLoading ? '...' : pending.length,
                icon: <Zap className="size-4 text-amber-500" />,
                tone: pending.length > 0 ? 'text-amber-500' : '',
              },
              {
                label: 'Integration Health',
                value: isHealthy ? '100% OK' : 'ERR',
                icon: <Activity className="size-4 text-green-500" />,
                tone: isHealthy ? 'text-green-500' : 'text-red-500',
              },
            ].map((item, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-(--line) bg-white p-4 dark:bg-zinc-900"
              >
                <div className="flex items-center justify-between text-xs text-(--sea-ink-soft)">
                  <span>{item.label}</span>
                  {item.icon}
                </div>
                <p className={`mt-2 text-xl font-semibold text-(--sea-ink) ${item.tone || ''}`}>
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          {/* ── Quick Actions ────────────────────────────────────────── */}
          <div className="rounded-xl border border-(--line) bg-white p-4 dark:bg-zinc-900">
            <h2 className="mb-3 text-sm font-semibold text-(--sea-ink) flex items-center gap-1.5">
              <Zap className="size-4 text-(--lagoon)" />
              Quick Actions
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <QuickActionCard
                icon={<Ban className="size-4" />}
                label="Block IP"
                description="Permanently block a malicious IP address on the firewall"
                color="bg-red-500/10 text-red-600"
                onClick={() => setDialog({ open: true, kind: 'block-ip' })}
              />
              <QuickActionCard
                icon={<Grip className="size-4" />}
                label="Block Port"
                description="Block a specific port from a source IP (e.g. RDP 3389)"
                color="bg-orange-500/10 text-orange-600"
                onClick={() => setDialog({ open: true, kind: 'block-port' })}
              />
              <QuickActionCard
                icon={<Timer className="size-4" />}
                label="Temp Block"
                description="Temporarily block an IP for a set duration (TTL)"
                color="bg-amber-500/10 text-amber-600"
                onClick={() => setDialog({ open: true, kind: 'temp-block' })}
              />
              <QuickActionCard
                icon={<Search className="size-4" />}
                label="Check IP"
                description="Check if an IP address is currently blocked by the firewall"
                color="bg-blue-500/10 text-blue-600"
                onClick={() => setDialog({ open: true, kind: 'check-ip' })}
              />
              <QuickActionCard
                icon={<Unlock className="size-4" />}
                label="Unblock IP"
                description="Remove a block rule for an IP address on the firewall"
                color="bg-violet-500/10 text-violet-600"
                onClick={() => setDialog({ open: true, kind: 'unblock-ip' })}
              />
            </div>
          </div>

          {/* ── Playbook Execution ────────────────────────────────────── */}
          <div className="rounded-xl border border-(--line) bg-white p-4 dark:bg-zinc-900">
            <h2 className="mb-3 text-sm font-semibold text-(--sea-ink) flex items-center gap-1.5">
              <Play className="size-4 text-(--lagoon)" />
              Execute Playbook
            </h2>
            <p className="mb-4 text-xs text-(--sea-ink-soft)">
              Trigger a SOAR playbook against an open incident to automate containment
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1.5 min-w-50 flex-1">
                <label className="text-[11px] font-semibold text-(--sea-ink-soft)">Target Incident</label>
                <Select value={pbIncidentId} onValueChange={setPbIncidentId}>
                  <SelectTrigger className="w-full text-xs">
                    <SelectValue placeholder="Select an open incident…" />
                  </SelectTrigger>
                  <SelectContent>
                    {incidents.length === 0 ? (
                      <div className="px-3 py-4 text-xs text-(--sea-ink-soft) text-center">
                        No open incidents available
                      </div>
                    ) : (
                      incidents.map((inc) => (
                        <SelectItem key={inc.id} value={inc.id} className="text-xs">
                          <span className="truncate max-w-50">
                            [{inc.severity}] {inc.summary.slice(0, 50)}
                          </span>
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5 min-w-35">
                <label className="text-[11px] font-semibold text-(--sea-ink-soft)">Playbook</label>
                <Select value={pbPlaybook} onValueChange={setPbPlaybook}>
                  <SelectTrigger className="w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="block_ip" className="text-xs">Block Source IP</SelectItem>
                    <SelectItem value="isolate_endpoint" className="text-xs">Isolate Host Endpoint</SelectItem>
                    <SelectItem value="block_port" className="text-xs">Block Destination Port</SelectItem>
                    <SelectItem value="temporary_block" className="text-xs">Temporary Block IP</SelectItem>
                    <SelectItem value="disable_account" className="text-xs">Disable User Account</SelectItem>
                    <SelectItem value="create_alias" className="text-xs">Create IP Alias</SelectItem>
                    <SelectItem value="notify_teams" className="text-xs">Send Teams Alert</SelectItem>
                    <SelectItem value="check_ip" className="text-xs">Check IP Status</SelectItem>
                    <SelectItem value="remove_rule" className="text-xs">Remove Firewall Rule</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5 min-w-25">
                <label className="text-[11px] font-semibold text-(--sea-ink-soft)">Mode</label>
                <Select value={pbMode} onValueChange={(v) => setPbMode(v as 'AUTO' | 'CONFIRM')}>
                  <SelectTrigger className="w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CONFIRM" className="text-xs">Confirm</SelectItem>
                    <SelectItem value="AUTO" className="text-xs">Auto</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  if (!pbIncidentId) {
                    showFeedback('error', 'Select an incident first')
                    return
                  }
                  executePlaybookMutation.mutate()
                }}
                disabled={executePlaybookMutation.isPending}
                className="mb-0.5"
              >
                {executePlaybookMutation.isPending ? 'Queuing…' : 'Execute'}
              </Button>
            </div>
          </div>

          {/* ── Pending Approvals ─────────────────────────────────────── */}
          <div className="rounded-xl border border-(--line) bg-white p-6 dark:bg-zinc-900 flex flex-col gap-4">
            <div>
              <h2 className="text-sm font-semibold text-(--sea-ink) flex items-center gap-1.5">
                <ShieldAlert className="size-4 text-amber-500" />
                Playbook Actions Pending Approval (CONFIRM Mode)
              </h2>
              <p className="text-xs text-(--sea-ink-soft) mt-0.5">
                These playbook triggers require analyst authorization to perform firewall or network changes.
              </p>
            </div>

            <div className="border border-(--line) rounded-lg overflow-hidden text-xs">
              {pendingLoading ? (
                <div className="p-8 text-center text-muted-foreground">Loading pending playbooks...</div>
              ) : pending.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground">No pending playbooks waiting for approval.</div>
              ) : (
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-(--surface) border-b border-(--line) text-(--sea-ink-soft) font-semibold">
                      <th className="p-3">Execution ID</th>
                      <th className="p-3">Playbook Name</th>
                      <th className="p-3">Target / Detail</th>
                      <th className="p-3">Requested At</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pending.filter(Boolean).map((p, idx) => {
                      const pid = p.execution_id || `pending-${idx}`
                      return (
                      <tr key={pid} className="border-b border-(--line) last:border-0">
                        <td className="p-3 font-mono text-(--sea-ink-soft)">
                          {p.execution_id ? p.execution_id.slice(0, 8) : '—'}
                        </td>
                        <td className="p-3">
                          <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/20">
                            {p.playbook_name}
                          </Badge>
                        </td>
                        <td className="p-3 font-medium text-(--sea-ink)">{p.target || 'N/A'}</td>
                        <td className="p-3 text-(--sea-ink-soft)">{new Date(p.requested_at).toLocaleString()}</td>
                        <td className="p-3 text-right flex justify-end gap-2">
                          <Button
                            size="xs"
                            className="bg-green-600 hover:bg-green-700 text-white font-medium"
                            onClick={() => p.execution_id && approveMutation.mutate(p.execution_id)}
                            disabled={!p.execution_id || approveMutation.isPending}
                          >
                            <CheckCircle className="size-3 mr-1" />
                            Approve
                          </Button>
                          <Button
                            size="xs"
                            variant="destructive"
                            onClick={() => p.execution_id && abortMutation.mutate(p.execution_id)}
                            disabled={!p.execution_id || abortMutation.isPending}
                          >
                            <XCircle className="size-3 mr-1" />
                            Abort
                          </Button>
                        </td>
                      </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* ── Recent Activity ────────────────────────────────────────── */}
          <div className="rounded-xl border border-(--line) bg-white p-4 dark:bg-zinc-900 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-(--sea-ink) flex items-center gap-1.5">
                <Activity className="size-4 text-(--sea-ink-soft)" />
                Recent Activity
              </h2>
            </div>
            <RecentActivity />
          </div>
        </div>
      )}

      {/* ════════════════════════ RULES TAB ════════════════════════════ */}
      {activeTab === 'rules' && (
        <div className="rounded-xl border border-(--line) bg-white p-4 dark:bg-zinc-900 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-(--sea-ink)">Active Firewall Rules</h2>
            <Badge variant="outline" className="ml-2">
              {rules.length} total
            </Badge>
          </div>

          <div className="border border-(--line) rounded-lg overflow-hidden text-xs">
            {rulesLoading ? (
              <div className="p-8 text-center text-muted-foreground">Loading rules...</div>
            ) : rules.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">No firewall rules managed by SIEM found.</div>
            ) : (
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-(--surface) border-b border-(--line) text-(--sea-ink-soft) font-semibold">
                    <th className="p-3">Rule Name</th>
                    <th className="p-3">Source</th>
                    <th className="p-3">Destination</th>
                    <th className="p-3">Protocol</th>
                    <th className="p-3">Description</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rules.map((rule) => (
                    <tr key={rule.name} className="border-b border-(--line) last:border-0 hover:bg-(--link-bg-hover)">
                      <td className="p-3 font-semibold text-(--sea-ink)">{rule.name}</td>
                      <td className="p-3 font-mono text-(--sea-ink-soft)">{rule.src || '*'}</td>
                      <td className="p-3 font-mono text-(--sea-ink-soft)">
                        {rule.dst || '*'} {rule.ipprotocol ? `(${rule.ipprotocol})` : ''}
                      </td>
                      <td className="p-3 uppercase">{rule.protocol || 'Any'}</td>
                      <td className="p-3 text-(--sea-ink-soft)">{rule.descr || 'Managed block rule'}</td>
                      <td className="p-3 text-right">
                        <Button
                          size="xs"
                          variant="destructive"
                          onClick={() => {
                            if (confirm(`Remove firewall rule: ${rule.name}?`)) {
                              deleteRuleMutation.mutate(rule.name)
                            }
                          }}
                          disabled={deleteRuleMutation.isPending}
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ════════════════════════ ALIASES TAB ════════════════════════════ */}
      {activeTab === 'aliases' && (
        <div className="rounded-xl border border-(--line) bg-white p-4 dark:bg-zinc-900 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-(--sea-ink)">pfSense IP Aliases</h2>
              <Badge variant="outline">{aliases.length} aliases</Badge>
            </div>
            <Button size="sm" onClick={() => setCreateAliasOpen(true)}>
              <Plus className="size-3.5 mr-1" />
              New Alias
            </Button>
          </div>

          <div className="border border-(--line) rounded-lg overflow-hidden text-xs">
            {aliasesLoading ? (
              <div className="p-8 text-center text-muted-foreground">Loading aliases...</div>
            ) : aliases.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">No IP aliases found on pfSense.</div>
            ) : (
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-(--surface) border-b border-(--line) text-(--sea-ink-soft) font-semibold">
                    <th className="p-3">Alias Name</th>
                    <th className="p-3">Addresses</th>
                    <th className="p-3">Description</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {aliases.map((alias) => (
                    <tr
                      key={alias.id || alias.name}
                      className="border-b border-(--line) last:border-0 hover:bg-(--link-bg-hover)"
                    >
                      <td className="p-3 font-semibold text-(--sea-ink)">{alias.name}</td>
                      <td className="p-3 font-mono text-(--sea-ink-soft) max-w-xs truncate">
                        {alias.addresses ? alias.addresses.join(', ') : alias.address || '—'}
                      </td>
                      <td className="p-3 text-(--sea-ink-soft)">{alias.descr || 'No description'}</td>
                      <td className="p-3 text-right">
                        <Button
                          size="xs"
                          variant="destructive"
                          onClick={() => {
                            if (confirm(`Delete alias: ${alias.name}?`)) {
                              deleteAliasMutation.mutate(alias.id || alias.name)
                            }
                          }}
                          disabled={deleteAliasMutation.isPending}
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/*  DIALOGS                                                  */}
      {/* ═══════════════════════════════════════════════════════════════ */}

      {/* ── Block IP Dialog ────────────────────────────────────────── */}
      <Dialog open={dialog.open && dialog.kind === 'block-ip'} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Ban className="size-4 text-red-500" />
              Block IP Address
            </DialogTitle>
            <DialogDescription>
              Permanently block a malicious IP address on the active firewall.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-2 text-xs">
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-(--sea-ink-soft)">IP Address *</label>
              <Input
                type="text"
                placeholder="e.g. 10.0.0.5, 203.0.113.42"
                value={blockIp}
                onChange={(e) => setBlockIp(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-(--sea-ink-soft)">Reason (optional)</label>
              <Input
                type="text"
                placeholder="Why is this IP being blocked?"
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancel</Button>
            <Button
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={() => blockIpMutation.mutate()}
              disabled={!blockIp || blockIpMutation.isPending}
            >
              {blockIpMutation.isPending ? 'Blocking…' : 'Block IP'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Block Port Dialog ──────────────────────────────────────── */}
      <Dialog open={dialog.open && dialog.kind === 'block-port'} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Grip className="size-4 text-orange-500" />
              Block Port from IP
            </DialogTitle>
            <DialogDescription>
              Block a specific port from a source IP address (e.g. RDP 3389/tcp).
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-2 text-xs">
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-(--sea-ink-soft)">Source IP *</label>
              <Input
                type="text"
                placeholder="e.g. 10.0.0.5"
                value={bpIp}
                onChange={(e) => setBpIp(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-(--sea-ink-soft)">Port *</label>
                <Input
                  type="number"
                  placeholder="3389"
                  value={bpPort}
                  onChange={(e) => setBpPort(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-(--sea-ink-soft)">Protocol</label>
                <Select value={bpProto} onValueChange={(v) => setBpProto(v as 'tcp' | 'udp')}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tcp">TCP</SelectItem>
                    <SelectItem value="udp">UDP</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-(--sea-ink-soft)">Reason (optional)</label>
              <Input
                type="text"
                placeholder="e.g. Blocked RDP from suspicious IP"
                value={bpReason}
                onChange={(e) => setBpReason(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancel</Button>
            <Button
              className="bg-orange-600 hover:bg-orange-700 text-white"
              onClick={() => blockPortMutation.mutate()}
              disabled={!bpIp || !bpPort || blockPortMutation.isPending}
            >
              {blockPortMutation.isPending ? 'Blocking…' : 'Block Port'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Temp Block Dialog ──────────────────────────────────────── */}
      <Dialog open={dialog.open && dialog.kind === 'temp-block'} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Timer className="size-4 text-amber-500" />
              Temporary Block IP
            </DialogTitle>
            <DialogDescription>
              Temporarily block an IP for a specified duration in seconds.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-2 text-xs">
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-(--sea-ink-soft)">IP Address *</label>
              <Input
                type="text"
                placeholder="e.g. 10.0.0.5"
                value={tbIp}
                onChange={(e) => setTbIp(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-(--sea-ink-soft)">
                Duration (TTL seconds) *
              </label>
              <Input
                type="number"
                placeholder="1800"
                value={tbTtl}
                onChange={(e) => setTbTtl(e.target.value)}
              />
              <span className="text-[10px] text-(--sea-ink-soft)">
                Default 1800s (30 min). 3600s = 1 hour, 86400s = 24 hours.
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-(--sea-ink-soft)">Reason (optional)</label>
              <Input
                type="text"
                placeholder="Why is this being temporarily blocked?"
                value={tbReason}
                onChange={(e) => setTbReason(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancel</Button>
            <Button
              className="bg-amber-600 hover:bg-amber-700 text-white"
              onClick={() => tempBlockMutation.mutate()}
              disabled={!tbIp || !tbTtl || tempBlockMutation.isPending}
            >
              {tempBlockMutation.isPending ? 'Blocking…' : 'Temp Block'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Check IP Dialog ────────────────────────────────────────── */}
      <Dialog open={dialog.open && dialog.kind === 'check-ip'} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Search className="size-4 text-blue-500" />
              Check IP Block Status
            </DialogTitle>
            <DialogDescription>
              Check whether an IP address is currently blocked on the active firewall.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-2 text-xs">
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-(--sea-ink-soft)">IP Address *</label>
              <div className="flex gap-2">
                <Input
                  type="text"
                  placeholder="e.g. 10.0.0.5"
                  value={ciIp}
                  onChange={(e) => setCiIp(e.target.value)}
                  className="flex-1"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => checkIpMutation.mutate()}
                  disabled={!ciIp || checkIpMutation.isPending}
                >
                  {checkIpMutation.isPending ? 'Checking…' : 'Check'}
                </Button>
              </div>
            </div>

            {ciResult && (
              <div
                className={`rounded-lg border p-3 text-xs ${
                  ciResult.blocked
                    ? 'bg-red-500/10 border-red-500/20 text-red-600'
                    : 'bg-green-500/10 border-green-500/20 text-green-600'
                }`}
              >
                <p className="font-semibold flex items-center gap-1.5">
                  {ciResult.blocked ? (
                    <>
                      <Ban className="size-3.5" />
                      IP {ciIp} is BLOCKED
                    </>
                  ) : (
                    <>
                      <CheckCircle className="size-3.5" />
                      IP {ciIp} is NOT blocked
                    </>
                  )}
                </p>
                {ciResult.details && (
                  <p className="mt-1 text-[10px] opacity-80">{ciResult.details}</p>
                )}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Unblock IP Dialog ──────────────────────────────────────── */}
      <Dialog open={dialog.open && dialog.kind === 'unblock-ip'} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Unlock className="size-4 text-violet-500" />
              Unblock IP Address
            </DialogTitle>
            <DialogDescription>
              Remove the block rule for an IP address on the active firewall.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-2 text-xs">
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-(--sea-ink-soft)">IP Address *</label>
              <Input
                type="text"
                placeholder="e.g. 10.0.0.5"
                value={ubIp}
                onChange={(e) => setUbIp(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancel</Button>
            <Button
              className="bg-violet-600 hover:bg-violet-700 text-white"
              onClick={() => unblockIpMutation.mutate()}
              disabled={!ubIp || unblockIpMutation.isPending}
            >
              {unblockIpMutation.isPending ? 'Unblocking…' : 'Unblock IP'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Create Alias Dialog ────────────────────────────────────── */}
      <Dialog open={createAliasOpen} onOpenChange={setCreateAliasOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create pfSense IP Alias</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-4 text-xs">
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-(--sea-ink-soft)">Alias Name</label>
              <Input
                type="text"
                placeholder="e.g. Blocked_Threat_Actors"
                value={aliasName}
                onChange={(e) => setAliasName(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-(--sea-ink-soft)">IP Addresses (comma separated)</label>
              <Input
                type="text"
                placeholder="e.g. 192.168.1.100, 10.0.0.5"
                value={aliasAddresses}
                onChange={(e) => setAliasAddresses(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-(--sea-ink-soft)">Description</label>
              <Input
                type="text"
                placeholder="Description of this IP group"
                value={aliasDesc}
                onChange={(e) => setAliasDesc(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateAliasOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateAlias} disabled={createAliasMutation.isPending}>
              Create Alias
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
