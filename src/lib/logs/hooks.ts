import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { searchLogs, getFlaggedEvents, flagEvent, updateFlagStatus, unflagEvent, getUniqueValues } from '#/lib/logs/api'
import type { LogSearchParams, FlaggedEventSearchParams, FlagEventPayload, FlagStatus, FlaggedEventResponse } from '#/types'

export function useLogSearch(params: LogSearchParams) {
  return useQuery({
    queryKey: ['logs', 'search', params],
    queryFn: () => searchLogs(params),
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  })
}

// ── Unique Values (filter autocomplete) ─────────────────────────
// Cache aggressively — values change slowly if at all
export function useUniqueValues(field: string, q?: string) {
  return useQuery({
    queryKey: ['logs', 'unique-values', field, q ?? ''],
    queryFn: () => getUniqueValues(field, q),
    staleTime: 5 * 60 * 1000,   // 5 min — no refetch while user types
    gcTime: 10 * 60 * 1000,     // keep in garbage-can for 10 min
    retry: false,               // 400 errors won't resolve on retry
    enabled: field.length > 0,  // don't fire without a field name
  })
}

// ── Flagged Events Hooks ────────────────────────────────────────

export function useFlaggedEvents(params?: FlaggedEventSearchParams) {
  return useQuery<FlaggedEventResponse>({
    queryKey: ['logs', 'flagged', params],
    queryFn: () => getFlaggedEvents(params),
    staleTime: 10_000,
    placeholderData: keepPreviousData,
  })
}

export function useFlagEvent() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: FlagEventPayload) => flagEvent(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['logs', 'flagged'] })
    },
  })
}

export function useUpdateFlagStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ ingestionHash, status }: { ingestionHash: string; status: FlagStatus }) =>
      updateFlagStatus(ingestionHash, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['logs', 'flagged'] })
    },
  })
}

export function useUnflagEvent() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (ingestionHash: string) => unflagEvent(ingestionHash),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['logs', 'flagged'] })
    },
  })
}
