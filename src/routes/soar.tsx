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
} from '#/lib/soar/api'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '#/components/ui/dialog'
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
  RefreshCw,
  Search,
} from 'lucide-react'

export const Route = createFileRoute('/soar')({
  beforeLoad: requireRole(['ANALYST', 'ADMIN']),
  component: SoarPage,
})

function SoarPage() {
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<'overview' | 'rules' | 'aliases'>('overview')
  const [createAliasOpen, setCreateAliasOpen] = useState(false)

  // Alias form state
  const [aliasName, setAliasName] = useState('')
  const [aliasAddresses, setAliasAddresses] = useState('')
  const [aliasDesc, setAliasDesc] = useState('')

  // Queries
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

  // Mutations
  const approveMutation = useMutation({
    mutationFn: approveExecution,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['soar', 'pending'] })
      queryClient.invalidateQueries({ queryKey: ['soar', 'status'] })
    },
  })

  const abortMutation = useMutation({
    mutationFn: (executionId: string) => abortPlaybook({ execution_id: executionId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['soar', 'pending'] })
    },
  })

  const deleteRuleMutation = useMutation({
    mutationFn: deleteFirewallRule,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['soar', 'rules'] })
      queryClient.invalidateQueries({ queryKey: ['soar', 'status'] })
    },
  })

  const createAliasMutation = useMutation({
    mutationFn: createAlias,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['soar', 'aliases'] })
      setCreateAliasOpen(false)
      setAliasName('')
      setAliasAddresses('')
      setAliasDesc('')
    },
  })

  const deleteAliasMutation = useMutation({
    mutationFn: deleteAlias,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['soar', 'aliases'] })
    },
  })

  const handleCreateAlias = useCallback(async () => {
    if (!aliasName || !aliasAddresses) {
      alert('Name and addresses are required')
      return
    }
    const addrs = aliasAddresses.split(',').map((a) => a.trim()).filter(Boolean)
    await createAliasMutation.mutateAsync({
      name: aliasName,
      addresses: addrs,
      description: aliasDesc,
    })
  }, [aliasName, aliasAddresses, aliasDesc, createAliasMutation])

  const isHealthy = health?.healthy ?? status?.healthy ?? true

  return (
    <div className="flex flex-col gap-6 p-4 lg:p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-(--sea-ink) flex items-center gap-2">
            <Zap className="size-5 text-(--lagoon)" />
            SOAR Automation
          </h1>
          <p className="text-xs text-(--sea-ink-soft)">
            Orchestrate firewall blocking, endpoint isolation, and playbooks approval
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

      {/* Tabs */}
      <div className="flex gap-1 border-b border-(--line)">
        {[
          { id: 'overview', label: 'Overview & Approvals' },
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

      {/* Content tabs */}
      {activeTab === 'overview' && (
        <div className="flex flex-col gap-6">
          {/* Status grid */}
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

          {/* Pending Executions Section */}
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
                    {pending.map((p) => (
                      <tr key={p.execution_id} className="border-b border-(--line) last:border-0">
                        <td className="p-3 font-mono text-(--sea-ink-soft)">{p.execution_id.slice(0, 8)}</td>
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
                            onClick={() => approveMutation.mutate(p.execution_id)}
                            disabled={approveMutation.isPending}
                          >
                            <CheckCircle className="size-3 mr-1" />
                            Approve
                          </Button>
                          <Button
                            size="xs"
                            variant="destructive"
                            onClick={() => abortMutation.mutate(p.execution_id)}
                            disabled={abortMutation.isPending}
                          >
                            <XCircle className="size-3 mr-1" />
                            Abort
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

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

      {/* Create Alias Dialog */}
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
