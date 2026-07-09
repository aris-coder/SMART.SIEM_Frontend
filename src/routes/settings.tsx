import { useState, useEffect } from 'react'
import type { FormEvent } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useCurrentUser } from '#/lib/auth/hooks'
import { updateCurrentUser, enableMfa, disableMfa } from '#/lib/auth/api'
import { getRetentionPolicies, updateRetentionPolicy } from '#/lib/admin/api'
import { requireAuth } from '#/lib/auth/guards'
import { getApiErrorMessage } from '#/lib/api/errors'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { env } from '#/env'
import {
  Settings as SettingsIcon,
  Sun,
  Moon,
  Laptop,
  User as UserIcon,
  ShieldCheck,
  Globe,
  Save,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'

export const Route = createFileRoute('/settings')({
  beforeLoad: requireAuth,
  component: SettingsPage,
})

type ThemeMode = 'light' | 'dark' | 'auto'

function SettingsPage() {
  const queryClient = useQueryClient()
  const { data: user } = useCurrentUser()
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      const stored = window.localStorage.getItem('theme')
      if (stored === 'light' || stored === 'dark' || stored === 'auto') {
        return stored
      }
    }
    return 'auto'
  })
  const [profileUsername, setProfileUsername] = useState('')
  const [profilePassword, setProfilePassword] = useState('')
  const [profilePasswordConfirm, setProfilePasswordConfirm] = useState('')
  const [profileSuccess, setProfileSuccess] = useState('')
  const [profileError, setProfileError] = useState('')

  // MFA states
  const [mfaEmail, setMfaEmail] = useState('')
  const [mfaSuccess, setMfaSuccess] = useState('')
  const [mfaError, setMfaError] = useState('')

  // Retention states
  const [selectedPolicy, setSelectedPolicy] = useState<number | null>(null)
  const [retentionDays, setRetentionDays] = useState('30')
  const [retentionSuccess, setRetentionSuccess] = useState('')
  const [retentionError, setRetentionError] = useState('')

  const role = user?.role ?? 'READER'
  const isAdmin = role === 'ADMIN'

  // Query for retention policies
  const { data: retentionPolicies = [], isLoading: retentionLoading } = useQuery({
    queryKey: ['admin', 'retention'],
    queryFn: getRetentionPolicies,
    enabled: isAdmin,
  })

  // Mutations
  const enableMfaMutation = useMutation({
    mutationFn: () => enableMfa({ email: mfaEmail }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['auth'] })
      setMfaSuccess('MFA enabled successfully.')
      setMfaEmail('')
      setMfaError('')
    },
    onError: (err) => {
      setMfaError(getApiErrorMessage(err, 'Failed to enable MFA.'))
      setMfaSuccess('')
    },
  })

  const disableMfaMutation = useMutation({
    mutationFn: disableMfa,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['auth'] })
      setMfaSuccess('MFA disabled successfully.')
      setMfaError('')
    },
    onError: (err) => {
      setMfaError(getApiErrorMessage(err, 'Failed to disable MFA.'))
      setMfaSuccess('')
    },
  })

  const updateRetentionMutation = useMutation({
    mutationFn: (payload: { policy_id: number; duration_days: number }) =>
      updateRetentionPolicy(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'retention'] })
      setRetentionSuccess('Retention policy updated successfully.')
      setRetentionError('')
    },
    onError: (err) => {
      setRetentionError(getApiErrorMessage(err, 'Failed to update retention policy.'))
      setRetentionSuccess('')
    },
  })

  const handleUpdateRetention = useCallback(async (e: FormEvent) => {
    e.preventDefault()
    setRetentionSuccess('')
    setRetentionError('')
    if (selectedPolicy === null) {
      setRetentionError('Please select a policy to update.')
      return
    }
    await updateRetentionMutation.mutateAsync({
      policy_id: selectedPolicy,
      duration_days: Number(retentionDays),
    })
  }, [selectedPolicy, retentionDays, updateRetentionMutation])

  useEffect(() => {
    if (user) {
      setProfileUsername(user.username)
    }
  }, [user])

  useEffect(() => {
    applyThemeMode(theme)
  }, [theme])

  const updateMutation = useMutation({
    mutationFn: (payload: { username?: string; password?: string }) =>
      updateCurrentUser(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['auth'] })
    },
  })

  function applyThemeMode(mode: ThemeMode) {
    const prefersDark = window.matchMedia(
      '(prefers-color-scheme: dark)',
    ).matches
    const resolved = mode === 'auto' ? (prefersDark ? 'dark' : 'light') : mode
    document.documentElement.classList.remove('light', 'dark')
    document.documentElement.classList.add(resolved)
    if (mode === 'auto') {
      document.documentElement.removeAttribute('data-theme')
    } else {
      document.documentElement.setAttribute('data-theme', mode)
    }
    document.documentElement.style.colorScheme = resolved
    window.localStorage.setItem('theme', mode)
  }

  const handleProfileSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setProfileSuccess('')
    setProfileError('')

    if (profilePassword && profilePassword !== profilePasswordConfirm) {
      setProfileError('Les mots de passe ne correspondent pas.')
      return
    }

    try {
      const payload: { username?: string; password?: string } = {}
      if (profileUsername.trim()) payload.username = profileUsername.trim()
      if (profilePassword) payload.password = profilePassword

      if (Object.keys(payload).length === 0) {
        setProfileError('Aucune modification à sauvegarder.')
        return
      }

      await updateMutation.mutateAsync(payload)
      setProfileSuccess('Profil mis à jour avec succès.')
      setProfilePassword('')
      setProfilePasswordConfirm('')
    } catch (error: unknown) {
      setProfileError(
        getApiErrorMessage(error, 'Erreur lors de la mise à jour du profil.'),
      )
    }
  }

  const themeOptions: Array<{
    value: ThemeMode
    icon: React.ReactNode
    label: string
  }> = [
    { value: 'light', icon: <Sun className="size-4" />, label: 'Light' },
    { value: 'dark', icon: <Moon className="size-4" />, label: 'Dark' },
    { value: 'auto', icon: <Laptop className="size-4" />, label: 'System' },
  ]

  return (
    <div className="flex flex-col gap-6 overflow-auto p-4 lg:p-6">
      <div className="flex items-center gap-2">
        <SettingsIcon className="size-5 text-(--sea-ink)" />
        <h1 className="text-lg font-semibold text-(--sea-ink)">Settings</h1>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Profile */}
        <div className="rounded-xl border border-(--line) bg-white p-6 dark:bg-zinc-900">
          <div className="flex items-center gap-2 mb-6">
            <UserIcon className="size-4 text-(--sea-ink)" />
            <h2 className="text-sm font-semibold text-(--sea-ink)">Profile</h2>
          </div>

          {!user ? (
            <p className="text-xs text-muted-foreground animate-pulse h-40 flex items-center justify-center">
              Loading...
            </p>
          ) : (
            <form
              onSubmit={handleProfileSubmit}
              className="flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-(--sea-ink-soft)">
                  Username
                </label>
                <Input
                  value={profileUsername}
                  onChange={(e) => setProfileUsername(e.target.value)}
                  placeholder="Username"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-(--sea-ink-soft)">
                  New password
                </label>
                <Input
                  type="password"
                  value={profilePassword}
                  onChange={(e) => setProfilePassword(e.target.value)}
                  placeholder="Leave blank to keep current"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-(--sea-ink-soft)">
                  Confirm password
                </label>
                <Input
                  type="password"
                  value={profilePasswordConfirm}
                  onChange={(e) => setProfilePasswordConfirm(e.target.value)}
                  placeholder="Confirm new password"
                />
              </div>

              <div className="flex items-center gap-2 text-xs text-(--sea-ink-soft)">
                <Badge variant="outline">{user.role}</Badge>
                <span>Role</span>
              </div>

              {profileSuccess && (
                <p className="flex items-center gap-1.5 rounded-lg border border-green-900/40 bg-green-950/40 px-3 py-2 text-sm text-green-200">
                  <CheckCircle2 className="size-4" />
                  {profileSuccess}
                </p>
              )}
              {profileError && (
                <p className="flex items-center gap-1.5 rounded-lg border border-red-900/40 bg-red-950/40 px-3 py-2 text-sm text-red-200">
                  <AlertCircle className="size-4" />
                  {profileError}
                </p>
              )}

              <Button type="submit" disabled={updateMutation.isPending}>
                <Save className="size-4" />
                {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </form>
          )}
        </div>

        {/* Theme */}
        <div className="rounded-xl border border-(--line) bg-white p-6 dark:bg-zinc-900">
          <div className="flex items-center gap-2 mb-6">
            <Sun className="size-4 text-(--sea-ink)" />
            <h2 className="text-sm font-semibold text-(--sea-ink)">
              Appearance
            </h2>
          </div>

          <div className="flex flex-col gap-3">
            <p className="text-xs text-(--sea-ink-soft)">Theme</p>
            <div className="grid grid-cols-3 gap-2">
              {themeOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setTheme(option.value)}
                  className={`flex flex-col items-center gap-2 rounded-lg border p-4 text-xs font-medium transition-colors ${
                    theme === option.value
                      ? 'border-(--sea-ink) bg-(--sea-ink)/5 text-(--sea-ink)'
                      : 'border-(--line) text-(--sea-ink-soft) hover:bg-(--link-bg-hover)'
                  }`}
                >
                  {option.icon}
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {/* System info */}
          <div className="mt-8">
            <div className="flex items-center gap-2 mb-4">
              <Globe className="size-4 text-(--sea-ink)" />
              <h2 className="text-sm font-semibold text-(--sea-ink)">System</h2>
            </div>
            <div className="flex flex-col gap-2 text-xs">
              <div className="flex justify-between">
                <span className="text-(--sea-ink-soft)">API URL</span>
                <span className="font-mono text-(--sea-ink)">
                  {env.VITE_API_URL}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Security */}
        <div className="rounded-xl border border-(--line) bg-white p-6 dark:bg-zinc-900">
          <div className="flex items-center gap-2 mb-6">
            <ShieldCheck className="size-4 text-(--sea-ink)" />
            <h2 className="text-sm font-semibold text-(--sea-ink)">Security</h2>
          </div>

          <div className="flex flex-col gap-4 text-xs text-(--sea-ink-soft)">
            <p>
              Manage your Multi-Factor Authentication (MFA) configuration.
            </p>
            <div className="rounded-lg border border-(--line) bg-(--surface) p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-(--sea-ink)">MFA Status</span>
                <Badge variant={user?.mfa_enabled ? 'default' : 'outline'}>
                  {user?.mfa_enabled ? 'Active' : 'Inactive'}
                </Badge>
              </div>

              {user?.mfa_enabled ? (
                <div className="mt-2 flex flex-col gap-2">
                  <p>MFA is enabled on your account. You will receive an OTP code via email upon login.</p>
                  <Button
                    variant="destructive"
                    size="sm"
                    className="w-full text-xs mt-1"
                    onClick={() => disableMfaMutation.mutate()}
                    disabled={disableMfaMutation.isPending}
                  >
                    Disable Multi-Factor Authentication
                  </Button>
                </div>
              ) : (
                <div className="mt-2 flex flex-col gap-3">
                  <p>Secure your account by activating email OTP verification.</p>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-semibold text-(--sea-ink-soft) uppercase">OTP Delivery Email</label>
                    <div className="flex gap-2">
                      <Input
                        type="email"
                        placeholder="your-email@siem-corp.local"
                        value={mfaEmail}
                        onChange={(e) => setMfaEmail(e.target.value)}
                        className="h-8 text-xs"
                      />
                      <Button
                        size="sm"
                        onClick={() => enableMfaMutation.mutate()}
                        disabled={enableMfaMutation.isPending || !mfaEmail.trim()}
                      >
                        Enable MFA
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {mfaSuccess && (
                <p className="mt-2 text-green-600 dark:text-green-400 font-semibold">{mfaSuccess}</p>
              )}
              {mfaError && (
                <p className="mt-2 text-red-600 dark:text-red-400 font-semibold">{mfaError}</p>
              )}
            </div>
          </div>
        </div>

        {/* Retention */}
        <div className="rounded-xl border border-(--line) bg-white p-6 dark:bg-zinc-900">
          <div className="flex items-center gap-2 mb-6">
            <Globe className="size-4 text-(--sea-ink)" />
            <h2 className="text-sm font-semibold text-(--sea-ink)">
              Data Retention
            </h2>
          </div>

          <div className="flex flex-col gap-4 text-xs text-(--sea-ink-soft)">
            {isAdmin ? (
              <form onSubmit={handleUpdateRetention} className="flex flex-col gap-4">
                <p>Configure log retention policies across CTU storage hosts (ADMIN only).</p>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-semibold text-(--sea-ink-soft) uppercase">Select Policy</label>
                  <select
                    value={selectedPolicy ?? ''}
                    onChange={(e) => {
                      const id = Number(e.target.value)
                      setSelectedPolicy(id)
                      const found = retentionPolicies.find(p => p.policy_id === id)
                      if (found) setRetentionDays(String(found.duration_days))
                    }}
                    className="rounded-md border border-(--line) bg-transparent px-2.5 py-1.5 text-xs text-(--sea-ink) outline-none"
                  >
                    <option value="" disabled>-- Choose a policy --</option>
                    {retentionPolicies.map(p => (
                      <option key={p.policy_id} value={p.policy_id}>
                        {p.policy_name} ({p.duration_days} days)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-semibold text-(--sea-ink-soft) uppercase">Retention Duration (Days)</label>
                  <Input
                    type="number"
                    value={retentionDays}
                    onChange={(e) => setRetentionDays(e.target.value)}
                    className="h-8 text-xs"
                    min={1}
                  />
                </div>

                {retentionSuccess && (
                  <p className="text-green-600 dark:text-green-400 font-semibold">{retentionSuccess}</p>
                )}
                {retentionError && (
                  <p className="text-red-600 dark:text-red-400 font-semibold">{retentionError}</p>
                )}

                <Button
                  type="submit"
                  disabled={updateRetentionMutation.isPending || selectedPolicy === null}
                  size="sm"
                >
                  Update Retention Policy
                </Button>
              </form>
            ) : (
              <div>
                <p>Data retention policies are configured by the administrator.</p>
                <p className="mt-2">
                  Log data is retained according to the policies defined in the admin panel.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
