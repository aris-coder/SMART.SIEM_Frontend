export type UserRole = 'READER' | 'ANALYST' | 'ADMIN'

export interface User {
  id: string
  username: string
  role: UserRole
  is_active?: boolean
  mfa_enabled?: boolean
  created_at?: string
  last_login?: string
}

export interface SignInDto {
  username?: string
  password?: string
}

export interface VerifyMfaDto {
  session_id: string
  code: string
}

export interface SignUpDto {
  email: string
}

export interface EnableMfaDto {
  email: string
}

export interface IncidentUpdateDto {
  status?: 'IN_PROGRESS' | 'RESOLVED' | 'FALSE_POSITIVE'
  summary?: string
  assigned_to?: string
}

export interface CreateCorrelationRuleDto {
  id: string
  name: string
  tactic?: string
  technique?: string
  definition: Record<string, unknown>
  confidence_weight?: number
  is_active?: boolean
}

export interface UpdateCorrelationRuleDto {
  name?: string
  definition?: Record<string, unknown>
  tactic?: string
  technique?: string
  confidence_weight?: number
  is_active?: boolean
}

export interface PlaybookExecutionDto {
  incident_id: string
  playbook_name:
    | 'block_ip'
    | 'isolate_endpoint'
    | 'disable_account'
    | 'block_port'
    | 'temporary_block'
    | 'remove_rule'
    | 'create_alias'
    | 'delete_alias'
    | 'check_ip'
    | 'notify_teams'
  mode: 'AUTO' | 'CONFIRM'
}

export interface AbortPlaybookDto {
  execution_id: string
}

export interface DirectBlockIpDto {
  ip: string
  reason?: string
}

export interface DirectBlockPortDto {
  ip: string
  port: number
  protocol: 'tcp' | 'udp'
  reason?: string
}

export interface DirectTempBlockDto {
  ip: string
  ttl_seconds: number
  reason?: string
}

export interface UnblockIpDto {
  ip: string
}

export interface DirectAliasDto {
  name: string
  addresses: string[]
  description?: string
}

export interface CreateUserDto {
  username: string
  password: string
  role: UserRole
}

export interface UpdateUserDto {
  role?: UserRole
  is_active?: boolean
}

export interface UpdateRetentionDto {
  policy_id: number
  duration_days: number
}

export interface ReportGenerationDto {
  start_date: string
  end_date: string
  format: 'pdf' | 'excel' | 'csv'
  incident_ids?: string[]
}

// ── Additional API Models ──

export interface RetentionPolicy {
  policy_id: number
  policy_name: string
  duration_days: number
}

export interface SoarStatus {
  provider: string
  version?: string
  rules_count: number
  healthy: boolean
}

export interface SoarRule {
  name: string
  descr?: string
  disabled?: boolean
  interface?: string
  ipprotocol?: string
  protocol?: string
  src?: string
  dst?: string
}

export interface SoarAlias {
  id?: string
  name: string
  type?: string
  address?: string
  descr?: string
  addresses?: string[] // PfSense might return array or single address
}

export interface SoarAction {
  id: string
  incident_id: string
  action_type: 'block' | 'unblock' | 'isolate' | 'unisolate' | string
  target: string
  executed_by: string
  executed_at: string
  status: 'SUCCESS' | 'FAILED' | 'PENDING' | string
}

export interface SoarPendingExecution {
  execution_id: string
  incident_id: string
  playbook_name: string
  mode: 'CONFIRM'
  target?: string
  requested_at: string
  requested_by?: string
}

export interface UebaProfile {
  user_principal: string
  risk_score: number
  last_anomaly_detected?: string
  anomaly_reasons?: string[]
  baseline_metrics?: Record<string, unknown>
}

export interface UebaStats {
  total_users: number
  average_risk_score: number
  critical_anomalies_count: number
  monitored_hosts_count?: number
}

export interface IntegrityStatus {
  batch_id: string
  verified: boolean
  hash: string
  checked_at: string
}

export interface ReportJob {
  jobId: string
  status: 'pending' | 'processing' | 'ready' | 'failed'
  format: 'pdf' | 'excel' | 'csv'
  start_date: string
  end_date: string
  created_at: string
}
