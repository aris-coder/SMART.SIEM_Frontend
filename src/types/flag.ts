export type FlagStatus = 'OPEN' | 'INVESTIGATING' | 'RESOLVED' | 'FALSE_POSITIVE'

export interface FlaggedEvent {
  ingestion_hash: string
  reason: string | null
  flagged_at: string
  status: FlagStatus
  username: string
  investigation_id: string | null
  event_snapshot: Record<string, unknown> | null
}

export interface FlagEventPayload {
  ingestion_hash: string
  reason?: string
  event_snapshot?: Record<string, unknown>
}

export interface FlaggedEventSearchParams {
  status?: FlagStatus
  from?: number
  size?: number
  investigation_id?: string
}

export interface FlaggedEventResponse {
  items: FlaggedEvent[]
  total: number
}
