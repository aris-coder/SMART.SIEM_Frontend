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
  const response = await http.get(`/api/v1/soar/check-ip/${encodeURIComponent(ip)}`)
  const body = response.data
  if (body?.blocked !== undefined) {
    return { blocked: body.blocked, details: body.details || body.message }
  }
  // Handle wrapped response {code, status, data: {blocked, ...}}
  if (body?.data?.blocked !== undefined) return body.data
  // Handle nested in a "result" or "response" key
  if (body?.result?.blocked !== undefined) return body.result
  return { blocked: false, details: body?.message || 'Unknown response format' }
}

// Unblock IP
export async function unblockIp(payload: UnblockIpDto): Promise<void> {
  await http.post('/api/v1/soar/unblock-ip', payload)
}

// List active firewall rules
export async function listFirewallRules(): Promise<SoarRule[]> {
  const response = await http.get('/api/v1/soar/rules')
  return extractArray<SoarRule>(response.data, ['rules', 'data'])
}

// Delete firewall rule by name
export async function deleteFirewallRule(name: string): Promise<void> {
  await http.delete(`/api/v1/soar/rule/${encodeURIComponent(name)}`)
}

// ── helpers ────────────────────────────────────────────────────────────

/** Walk an unknown response body trying to extract an array of T */
function extractArray<T>(body: unknown, extraKeys: string[] = []): T[] {
  if (Array.isArray(body)) return body
  if (body && typeof body === 'object') {
    // Try well-known wrapper keys first
    for (const key of ['data', 'response', 'result', ...extraKeys]) {
      const val = (body as Record<string, unknown>)[key]
      if (Array.isArray(val)) return val
      if (val && typeof val === 'object') {
        const nested = extractArray<T>(val)
        if (nested.length > 0) return nested
      }
    }
  }
  return []
}

// Get firewall provider health status
export async function getFirewallHealth(): Promise<{ healthy: boolean; status?: string }> {
  const response = await http.get('/api/v1/soar/health')
  const body = response.data
  if (body?.healthy !== undefined) {
    return { healthy: body.healthy, status: body.status || body.message }
  }
  // Handle wrapped response {code, status, response_id, data: {healthy, status}}
  if (body?.data?.healthy !== undefined) return body.data
  // Handle nested {healthy} in the response
  if (body?.healthy === undefined && body?.status === 'ok') {
    return { healthy: true, status: body.message }
  }
  return { healthy: false }
}

// Get firewall provider detailed status
export async function getFirewallStatus(): Promise<SoarStatus> {
  const response = await http.get('/api/v1/soar/status')
  const body = response.data
  // If already the right shape
  if (body?.provider !== undefined) return body as SoarStatus
  // Handle wrapped response {code, status, data: {provider, ...}}
  if (body?.data?.provider !== undefined) return body.data as SoarStatus
  return { provider: 'Unknown', rules_count: 0, healthy: false }
}

// List all playbooks execution pending analyst approval (CONFIRM mode)
export async function getPendingExecutions(): Promise<SoarPendingExecution[]> {
  const response = await http.get('/api/v1/soar/pending')
  let items = extractArray<any>(response.data, ['pending'])
  if (items.length === 0) return []

  // Normalize: backend pfSense may return items with `id` instead of `execution_id`
  // Filter out null/undefined entries from the array
  return items
    .filter((item): item is NonNullable<typeof item> => item != null)
    .map((item: any) => ({
      ...item,
      execution_id: item.execution_id ?? item.id ?? '',
    }))
}

// Approve pending playbook execution
export async function approveExecution(executionId: string): Promise<void> {
  await http.post(`/api/v1/soar/approve/${encodeURIComponent(executionId)}`)
}

// List aliases from pfSense
export async function listAliases(): Promise<SoarAlias[]> {
  const response = await http.get('/api/v1/soar/aliases')
  return extractArray<SoarAlias>(response.data, ['aliases'])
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
  const response = await http.get('/api/v1/soar/actions', {
    params: { incident_id: incidentId },
  })
  return extractArray<SoarAction>(response.data)
}

// Undo SOAR action
export async function undoSoarAction(id: string): Promise<void> {
  await http.post(`/api/v1/soar/actions/${encodeURIComponent(id)}/undo`)
}
