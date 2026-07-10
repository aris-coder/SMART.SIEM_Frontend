import { http } from '#/lib/axios'
import type {
  LogSearchResponse,
  LogSearchParams,
  FlaggedEvent,
  FlagEventPayload,
  FlaggedEventSearchParams,
  FlagStatus,
  FlaggedEventResponse,
  UniqueValuesResponse,
} from '#/types'

export async function searchLogs(
  params: LogSearchParams,
): Promise<LogSearchResponse> {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      if (Array.isArray(value)) {
        for (const item of value) {
          query.append(key, item)
        }
      } else {
        query.set(key, String(value))
      }
    }
  }

  const queryString = query.toString()
  const url = `/api/v1/logs/search${queryString ? `?${queryString}` : ''}`

  const { data } = await http.get<LogSearchResponse>(url)
  return data
}

// ── Unique Values (filter autocomplete) ─────────────────────────

export async function getUniqueValues(
  field: string,
  q?: string,
): Promise<string[]> {
  const query = new URLSearchParams({ field })
  if (q) query.set('q', q)
  const { data } = await http.get<UniqueValuesResponse>(
    `/api/v1/logs/unique-values?${query}`,
  )
  return data.values
}

// ── Flagged Events ──────────────────────────────────────────────

export async function flagEvent(
  payload: FlagEventPayload,
): Promise<FlaggedEvent> {
  const { data } = await http.post<FlaggedEvent>('/api/v1/logs/flagged', payload)
  return data
}

export async function getFlaggedEvents(
  params?: FlaggedEventSearchParams,
): Promise<FlaggedEventResponse> {
  const query = new URLSearchParams()
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== '') {
        query.set(key, String(value))
      }
    }
  }
  const qs = query.toString()
  const { data } = await http.get<FlaggedEventResponse>(
    `/api/v1/logs/flagged${qs ? `?${qs}` : ''}`,
  )
  return data
}

export async function updateFlagStatus(
  ingestionHash: string,
  status: FlagStatus,
): Promise<FlaggedEvent> {
  const { data } = await http.patch<FlaggedEvent>(
    `/api/v1/logs/flagged/${encodeURIComponent(ingestionHash)}`,
    { status },
  )
  return data
}

export async function unflagEvent(
  ingestionHash: string,
): Promise<void> {
  await http.delete(
    `/api/v1/logs/flagged/${encodeURIComponent(ingestionHash)}`,
  )
}

export async function linkFlags(
  fromHash: string,
  toHash: string,
): Promise<void> {
  await http.post(
    `/api/v1/logs/flagged/${encodeURIComponent(fromHash)}/link/${encodeURIComponent(toHash)}`,
  )
}
