import { http } from '#/lib/axios'

export interface ReportPayload {
  start_date: string
  end_date: string
  format: 'pdf' | 'excel' | 'csv'
  incident_ids?: string[]
}

export async function generateReport(payload: ReportPayload): Promise<Blob> {
  // Step 1: Submit the generation request — backend returns a job ID
  const { data: job } = await http.post<{ job_id: string; status: string }>(
    '/api/v1/reports/generate',
    payload,
  )

  const { job_id } = job

  // Step 2: Poll status until the report is ready or failed
  const maxAttempts = 30
  const pollInterval = 1000
  for (let i = 0; i < maxAttempts; i++) {
    const { data: status } = await http.get<{ status: string }>(
      `/api/v1/reports/status/${job_id}`,
    )

    if (status.status === 'ready') break
    if (status.status === 'failed') {
      throw new Error('Report generation failed on the server.')
    }

    await new Promise((r) => setTimeout(r, pollInterval))
  }

  // Step 3: Download the generated file as a blob
  const { data: blob } = await http.get<Blob>(
    `/api/v1/reports/download/${job_id}`,
    { responseType: 'blob' },
  )

  return blob
}

export type IncidentSeverity = 'INFO' | 'WARNING' | 'HIGH' | 'CRITICAL'
export type IncidentStatus =
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'FALSE_POSITIVE'

export interface IncidentRule {
  id: string
  name: string
}

export interface RelatedEntities {
  hosts?: string[]
  users?: string[]
  ips?: string[]
}

export interface Incident {
  id: string
  rule_id: string
  triggered_at: string
  severity: IncidentSeverity
  confidence_score: number
  status: IncidentStatus
  summary: string
  related_entities: RelatedEntities
  assigned_to: string | null
  resolved_at: string | null
  batch_manifest_id: string | null
  rule: IncidentRule
}

export interface DashboardStats {
  critical_alerts: number
  high_alerts: number
  open_incidents: number
  logs_per_hour: number
  top_attackers: string[]
  system_status: string
}

export interface TimelineBucket {
  bucket_start: string
  bucket_end: string
  label: string
  count: number
}

export interface TopSource {
  source_ip: string
  count: number
  percentage: number
}

export interface ThreatType {
  type: string
  key: string
  count: number
  percentage: number
}

export interface LoginFailure {
  bucket_start: string
  bucket_end: string
  label: string
  count: number
  threat_level: string
  description: string
}

export interface HeatmapCell {
  day: string
  hour_block: string
  score: number
  level: string
  description: string
}

export interface DashboardOverview {
  generated_at: string
  interval: string
  stats: DashboardStats
  severity_distribution: Record<string, number>
  events_timeline: TimelineBucket[]
  top_sources: TopSource[]
  threat_types: ThreatType[]
  login_failures: LoginFailure[]
  suspicious_activity_heatmap: HeatmapCell[]
}

export interface OverviewQuery {
  interval?: string
  source_type?: string
}

export interface IncidentFilters {
  status?: IncidentStatus
  severity?: IncidentSeverity
  from?: string
  to?: string
}

export async function listIncidents(
  filters?: IncidentFilters,
): Promise<Incident[]> {
  const query = new URLSearchParams()
  if (filters) {
    for (const [key, value] of Object.entries(filters)) {
      if (value) query.set(key, value)
    }
  }
  const qs = query.toString()
  const { data } = await http.get<Incident[]>(
    `/api/v1/incidents${qs ? `?${qs}` : ''}`,
  )
  return data
}

export async function getIncident(id: string): Promise<Incident> {
  const { data } = await http.get<Incident>(`/api/v1/incidents/${id}`)
  return data
}

export interface UpdateIncidentPayload {
  status: 'IN_PROGRESS' | 'RESOLVED' | 'FALSE_POSITIVE'
  summary?: string
  assigned_to?: string
}

export async function updateIncident(
  id: string,
  payload: UpdateIncidentPayload,
): Promise<Incident> {
  const { data } = await http.patch<Incident>(
    `/api/v1/incidents/${id}`,
    payload,
  )
  return data
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const { data } = await http.get<DashboardStats>('/api/v1/dashboard/stats')
  return data
}

export async function getDashboardOverview(
  query?: OverviewQuery,
): Promise<DashboardOverview> {
  const params = new URLSearchParams()
  if (query?.interval) params.set('interval', query.interval)
  if (query?.source_type) params.set('source_type', query.source_type)
  const qs = params.toString()
  const { data } = await http.get<DashboardOverview>(
    `/api/v1/dashboard/overview${qs ? `?${qs}` : ''}`,
  )
  return data
}

export async function verifyBatchIntegrity(batchId: string): Promise<import('#/types').IntegrityStatus> {
  const { data } = await http.get<import('#/types').IntegrityStatus>(
    `/api/v1/audit/integrity/${encodeURIComponent(batchId)}`
  )
  return data
}

export async function listReports(): Promise<import('#/types').ReportJob[]> {
  const response = await http.get('/api/v1/reports/list')
  const body = response.data
  if (Array.isArray(body)) return body
  if (body && Array.isArray(body.data)) return body.data
  if (body && Array.isArray(body.reports)) return body.reports
  return []
}

