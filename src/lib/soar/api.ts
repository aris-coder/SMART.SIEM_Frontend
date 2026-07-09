import { http } from '#/lib/axios'
import type {
  PlaybookExecutionDto,
  AbortPlaybookDto,
  DirectBlockIpDto,
  DirectBlockPortDto,
  DirectTempBlockDto,
  UnblockIpDto,
  DirectAliasDto,
  SoarStatus,
  SoarRule,
  SoarAlias,
  SoarAction,
  SoarPendingExecution,
} from '#/types'

// Execute playbook from incident
export async function executePlaybook(
  payload: PlaybookExecutionDto,
): Promise<{ success: boolean; execution_id?: string }> {
  const { data } = await http.post('/api/v1/soar/execute', payload)
  return data
}

// Abort playbook
export async function abortPlaybook(
  payload: AbortPlaybookDto,
): Promise<{ success: boolean }> {
  const { data } = await http.post('/api/v1/soar/abort', payload)
  return data
}

// Direct block IP
export async function directBlockIp(payload: DirectBlockIpDto): Promise<void> {
  await http.post('/api/v1/soar/block-ip', payload)
}

// Direct block port
export async function directBlockPort(
  payload: DirectBlockPortDto,
): Promise<void> {
  await http.post('/api/v1/soar/block-port', payload)
}

// Direct temporary block
export async function directTempBlock(
  payload: DirectTempBlockDto,
): Promise<void> {
  await http.post('/api/v1/soar/temporary-block', payload)
}

// Check if IP is blocked
export async function directCheckIp(
  ip: string,
): Promise<{ blocked: boolean; details?: string }> {
  const { data } = await http.get(`/api/v1/soar/check-ip/${encodeURIComponent(ip)}`)
  return data
}

// Unblock IP
export async function unblockIp(payload: UnblockIpDto): Promise<void> {
  await http.post('/api/v1/soar/unblock-ip', payload)
}

// List active firewall rules
export async function listFirewallRules(): Promise<SoarRule[]> {
  const { data } = await http.get<SoarRule[]>('/api/v1/soar/rules')
  return data
}

// Delete firewall rule by name
export async function deleteFirewallRule(name: string): Promise<void> {
  await http.delete(`/api/v1/soar/rule/${encodeURIComponent(name)}`)
}

// Get firewall provider health status
export async function getFirewallHealth(): Promise<{ healthy: boolean; status?: string }> {
  const { data } = await http.get('/api/v1/soar/health')
  return data
}

// Get firewall provider detailed status
export async function getFirewallStatus(): Promise<SoarStatus> {
  const { data } = await http.get<SoarStatus>('/api/v1/soar/status')
  return data
}

// List all playbooks execution pending analyst approval (CONFIRM mode)
export async function getPendingExecutions(): Promise<SoarPendingExecution[]> {
  const { data } = await http.get<SoarPendingExecution[]>('/api/v1/soar/pending')
  return data
}

// Approve pending playbook execution
export async function approveExecution(executionId: string): Promise<void> {
  await http.post(`/api/v1/soar/approve/${encodeURIComponent(executionId)}`)
}

// List aliases from pfSense
export async function listAliases(): Promise<SoarAlias[]> {
  const { data } = await http.get<SoarAlias[]>('/api/v1/soar/aliases')
  return data
}

// Create new IP alias on pfSense
export async function createAlias(payload: DirectAliasDto): Promise<void> {
  await http.post('/api/v1/soar/aliases', payload)
}

// Delete IP alias
export async function deleteAlias(id: string): Promise<void> {
  await http.post(`/api/v1/soar/aliases/${encodeURIComponent(id)}/delete`)
}

// List actions executed for an incident
export async function listIncidentActions(incidentId: string): Promise<SoarAction[]> {
  const { data } = await http.get<SoarAction[]>('/api/v1/soar/actions', {
    params: { incident_id: incidentId },
  })
  return data
}

// Undo SOAR action
export async function undoSoarAction(id: string): Promise<void> {
  await http.post(`/api/v1/soar/actions/${encodeURIComponent(id)}/undo`)
}
