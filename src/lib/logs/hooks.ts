import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { searchLogs, getFlaggedEvents, flagEvent, updateFlagStatus, unflagEvent } from '#/lib/logs/api'
import type { LogSearchParams, FlaggedEventSearchParams, FlagEventPayload, FlagStatus, FlaggedEventResponse } from '#/types'

export function useLogSearch(params: LogSearchParams) {
  return useQuery({
    queryKey: ['logs', 'search', params],
    queryFn: () => searchLogs(params),
    placeholderData: keepPreviousData,
    staleTime: 10_000,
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
