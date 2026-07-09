import { redirect } from '@tanstack/react-router'
import { hasAuthToken, LOGIN_PATH } from '#/lib/auth/session'
import type { QueryClient } from '@tanstack/react-query'
import type { UserRole, User } from '#/types'
import { getCurrentUser } from '#/lib/auth/api'

type GuardContext = {
  cause?: string
  context?: {
    queryClient: QueryClient
  }
}

function isPreload(context?: GuardContext) {
  return context?.cause === 'preload'
}

export function requireAuth(args: { context: { queryClient: QueryClient } }) {
  if (typeof window !== 'undefined' && !hasAuthToken()) {
    throw redirect({ to: LOGIN_PATH, replace: true })
  }
}

export function redirectIfAuthenticated() {
  if (typeof window !== 'undefined' && hasAuthToken()) {
    throw redirect({ to: '/', replace: true })
  }
}

export function requireRole(allowedRoles: UserRole[]) {
  return async ({ context }: { context: { queryClient: QueryClient } }) => {
    if (typeof window === 'undefined') return

    if (!hasAuthToken()) {
      throw redirect({ to: LOGIN_PATH, replace: true })
    }

    try {
      const user = await context.queryClient.ensureQueryData<User>({
        queryKey: ['auth', 'profile'],
        queryFn: getCurrentUser,
        staleTime: 5 * 60 * 1000,
      })

      if (!user || !allowedRoles.includes(user.role)) {
        throw redirect({ to: '/', replace: true })
      }
    } catch (err) {
      if (err && typeof err === 'object' && 'to' in err) {
        throw err
      }
      // If fetching the user fails, clear token and send to login
      throw redirect({ to: LOGIN_PATH, replace: true })
    }
  }
}
