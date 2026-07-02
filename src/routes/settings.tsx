import { useState, useEffect } from 'react'
import type { FormEvent } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCurrentUser } from '#/lib/auth/hooks'
import { updateCurrentUser } from '#/lib/auth/api'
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
              MFA (Multi-Factor Authentication) settings are managed by the
              administrator.
            </p>
            <p>
              Contact your SOC administrator to enable or disable MFA for your
              account.
            </p>
            <div className="rounded-lg border border-(--line) bg-(--surface) p-3">
              <p className="font-medium text-(--sea-ink) mb-1">
                MFA is active on this platform
              </p>
              <p>
                If MFA is enabled for your account, you will be prompted for a
                verification code after entering your credentials.
              </p>
            </div>
          </div>
        </div>

        {/* Retention (placeholder) */}
        <div className="rounded-xl border border-(--line) bg-white p-6 dark:bg-zinc-900">
          <div className="flex items-center gap-2 mb-6">
            <Globe className="size-4 text-(--sea-ink)" />
            <h2 className="text-sm font-semibold text-(--sea-ink)">
              Data Retention
            </h2>
          </div>

          <div className="flex flex-col gap-4 text-xs text-(--sea-ink-soft)">
            <p>Data retention policies are configured by the administrator.</p>
            <p>
              Log data is retained according to the policies defined in the
              admin panel.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
