import { useState, useCallback } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { requireRole } from '#/lib/auth/guards'
import { useCurrentUser } from '#/lib/auth/hooks'
import {
  listUebaProfiles,
  getUebaStats,
  triggerBaselineRebuild,
  getUebaProfile,
} from '#/lib/ueba/api'
import type { UebaProfile } from '#/types'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '#/components/ui/sheet'
import {
  Brain,
  Activity,
  AlertTriangle,
  Users,
  RefreshCw,
  Search,
  ChevronRight,
  TrendingUp,
} from 'lucide-react'

export const Route = createFileRoute('/ueba')({
  beforeLoad: requireRole(['READER', 'ANALYST', 'ADMIN']),
  component: UebaPage,
})

function getRiskBadgeColor(score: number) {
  if (score >= 75) return 'bg-red-500/10 text-red-500 border-red-500/20'
  if (score >= 40) return 'bg-amber-500/10 text-amber-500 border-amber-500/20'
  return 'bg-green-500/10 text-green-500 border-green-500/20'
}

function UebaPage() {
  const queryClient = useQueryClient()
  const { data: user } = useCurrentUser()
  const role = user?.role ?? 'READER'
  const canRebuild = role === 'ANALYST' || role === 'ADMIN'

  const [searchQuery, setSearchQuery] = useState('')
  const [selectedUser, setSelectedUser] = useState<string | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)

  // Queries
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['ueba', 'stats'],
    queryFn: getUebaStats,
    staleTime: 30_000,
  })

  const { data: profiles = [], isLoading: profilesLoading } = useQuery({
    queryKey: ['ueba', 'profiles'],
    queryFn: () => listUebaProfiles(),
  })

  const { data: detailedProfile, isLoading: profileDetailLoading } = useQuery({
    queryKey: ['ueba', 'profile', selectedUser],
    queryFn: () => (selectedUser ? getUebaProfile(selectedUser) : null),
    enabled: !!selectedUser,
  })

  // Mutation
  const rebuildMutation = useMutation({
    mutationFn: triggerBaselineRebuild,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ueba'] })
      alert('Baseline rebuild request submitted successfully.')
    },
    onError: (err) => {
      alert('Failed to rebuild baseline: ' + (err as Error).message)
    },
  })

  const handleSelectUser = useCallback((userPrincipal: string) => {
    setSelectedUser(userPrincipal)
    setDetailsOpen(true)
  }, [])

  const handleCloseDetails = useCallback(() => {
    setDetailsOpen(false)
    setSelectedUser(null)
  }, [])

  const filteredProfiles = profiles.filter((p) =>
    p.user_principal.toLowerCase().includes(searchQuery.toLowerCase()),
  )

  return (
    <div className="flex flex-col gap-6 p-4 lg:p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-(--sea-ink) flex items-center gap-2">
            <Brain className="size-5 text-(--lagoon)" />
            UEBA Analytics
          </h1>
          <p className="text-xs text-(--sea-ink-soft)">
            User and Entity Behavior Analytics for anomaly detection
          </p>
        </div>
        {canRebuild && (
          <Button
            size="sm"
            onClick={() => {
              if (
                confirm(
                  'Are you sure you want to rebuild baseline models for all users? This might take a few minutes.',
                )
              ) {
                rebuildMutation.mutate()
              }
            }}
            disabled={rebuildMutation.isPending}
          >
            <RefreshCw className={`size-3.5 mr-1 ${rebuildMutation.isPending ? 'animate-spin' : ''}`} />
            Rebuild Baselines
          </Button>
        )}
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          {
            label: 'Monitored Principals',
            value: stats?.total_users ?? '—',
            icon: <Users className="size-5 text-blue-500" />,
            desc: 'Total active users indexed',
          },
          {
            label: 'Average Risk Score',
            value: stats?.average_risk_score ? `${stats.average_risk_score.toFixed(1)}/100` : '—',
            icon: <TrendingUp className="size-5 text-amber-500" />,
            desc: 'System baseline mean score',
          },
          {
            label: 'Critical Anomalies',
            value: stats?.critical_anomalies_count ?? '—',
            icon: <AlertTriangle className="size-5 text-red-500" />,
            desc: 'Active alerts needing triage',
          },
        ].map((item, i) => (
          <div
            key={i}
            className="rounded-xl border border-(--line) bg-white p-4 dark:bg-zinc-900"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs text-(--sea-ink-soft)">{item.label}</span>
              {item.icon}
            </div>
            <p className="mt-2 text-2xl font-bold text-(--sea-ink)">
              {statsLoading ? '...' : item.value}
            </p>
            <p className="mt-1 text-[10px] text-(--sea-ink-soft)">{item.desc}</p>
          </div>
        ))}
      </div>

      {/* Profiles Search and List */}
      <div className="rounded-xl border border-(--line) bg-white p-4 dark:bg-zinc-900 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Search className="size-4 text-(--sea-ink-soft) ml-2" />
          <Input
            type="text"
            placeholder="Search users by principal (email/username)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-9 max-w-sm"
          />
        </div>

        <div className="border border-(--line) rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-(--surface) border-b border-(--line) text-(--sea-ink-soft) font-semibold">
                <th className="p-3">User Principal</th>
                <th className="p-3">Risk Score</th>
                <th className="p-3">Last Anomaly Detected</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {profilesLoading ? (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-muted-foreground">
                    Loading profiles...
                  </td>
                </tr>
              ) : filteredProfiles.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-muted-foreground">
                    No UEBA profiles found matching query.
                  </td>
                </tr>
              ) : (
                filteredProfiles.map((profile) => (
                  <tr
                    key={profile.user_principal}
                    className="border-b border-(--line) last:border-0 hover:bg-(--link-bg-hover)"
                  >
                    <td className="p-3 font-medium text-(--sea-ink)">
                      {profile.user_principal}
                    </td>
                    <td className="p-3">
                      <Badge className={getRiskBadgeColor(profile.risk_score)} variant="outline">
                        {profile.risk_score}/100
                      </Badge>
                    </td>
                    <td className="p-3 text-(--sea-ink-soft)">
                      {profile.last_anomaly_detected
                        ? new Date(profile.last_anomaly_detected).toLocaleString()
                        : 'No anomaly detected'}
                    </td>
                    <td className="p-3 text-right">
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => handleSelectUser(profile.user_principal)}
                      >
                        Details
                        <ChevronRight className="size-3" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Details Sheet */}
      <Sheet open={detailsOpen} onOpenChange={handleCloseDetails}>
        <SheetContent side="right" className="w-full sm:max-w-xl overflow-y-auto p-6">
          <SheetHeader>
            <SheetTitle className="sr-only">UEBA Profile Details</SheetTitle>
          </SheetHeader>

          {profileDetailLoading ? (
            <div className="py-12 text-center text-xs text-muted-foreground animate-pulse">
              Loading detailed risk profile...
            </div>
          ) : detailedProfile ? (
            <div className="flex flex-col gap-6">
              <div className="flex items-start gap-3 border-b border-(--line) pb-4">
                <Brain className="size-6 text-(--lagoon) mt-0.5" />
                <div>
                  <h2 className="text-lg font-semibold text-(--sea-ink)">
                    {detailedProfile.user_principal}
                  </h2>
                  <p className="text-xs text-(--sea-ink-soft)">
                    UEBA Risk Analysis
                  </p>
                </div>
              </div>

              {/* Score indicator */}
              <div className="flex items-center gap-4 p-4 rounded-xl border border-(--line) bg-(--surface)">
                <div className="flex flex-col">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-(--sea-ink-soft)">
                    Risk Score
                  </span>
                  <span className="text-3xl font-black text-(--sea-ink) mt-1">
                    {detailedProfile.risk_score}
                  </span>
                </div>
                <div className="flex-1">
                  <div className="h-2 w-full bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        detailedProfile.risk_score >= 75
                          ? 'bg-red-500'
                          : detailedProfile.risk_score >= 40
                            ? 'bg-amber-500'
                            : 'bg-green-500'
                      }`}
                      style={{ width: `${detailedProfile.risk_score}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[10px] text-(--sea-ink-soft)">
                    {detailedProfile.risk_score >= 75
                      ? 'Critical alert status. Immediate analyst review suggested.'
                      : detailedProfile.risk_score >= 40
                        ? 'Suspicious events detected. Monitor baseline changes.'
                        : 'Normal behavior pattern. Baseline verified.'}
                  </p>
                </div>
              </div>

              {/* Anomaly reasons */}
              <div>
                <h3 className="mb-2 text-xs font-semibold text-(--sea-ink-soft) uppercase tracking-wider">
                  Flagged Anomalous Reasons
                </h3>
                {detailedProfile.anomaly_reasons && detailedProfile.anomaly_reasons.length > 0 ? (
                  <ul className="flex flex-col gap-2">
                    {detailedProfile.anomaly_reasons.map((reason, i) => (
                      <li
                        key={i}
                        className="p-3 rounded-lg border border-red-500/10 bg-red-500/5 text-xs text-red-600 dark:text-red-400 flex items-start gap-2"
                      >
                        <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                        <span>{reason}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground bg-(--surface) border border-(--line) rounded-lg p-4">
                    No specific baseline anomalies flagged.
                  </p>
                )}
              </div>

              {/* Baseline Metrics */}
              <div>
                <h3 className="mb-2 text-xs font-semibold text-(--sea-ink-soft) uppercase tracking-wider">
                  Baseline Profile Metrics
                </h3>
                {detailedProfile.baseline_metrics ? (
                  <div className="border border-(--line) rounded-lg overflow-hidden text-xs">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="bg-(--surface) border-b border-(--line) text-(--sea-ink-soft) font-semibold">
                          <th className="p-2.5">Indicator</th>
                          <th className="p-2.5">Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(detailedProfile.baseline_metrics).map(([key, val]) => (
                          <tr key={key} className="border-b border-(--line) last:border-0">
                            <td className="p-2.5 font-mono text-(--sea-ink-soft)">{key}</td>
                            <td className="p-2.5 text-(--sea-ink) font-medium">
                              {typeof val === 'object' ? JSON.stringify(val) : String(val)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">No baseline metrics generated yet.</p>
                )}
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-muted-foreground">
              User details not found.
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}
