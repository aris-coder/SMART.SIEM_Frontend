import { http } from '#/lib/axios'
import type { UebaProfile, UebaStats } from '#/types'

export interface UebaFilterParams {
  min_risk?: number
  max_risk?: number
}

// List all UEBA risk profiles sorted by risk score (desc)
export async function listUebaProfiles(
  params?: UebaFilterParams,
): Promise<UebaProfile[]> {
  const { data } = await http.get<UebaProfile[]>('/api/v1/ueba/users', { params })
  return data
}

// Get specific user risk profile baseline and score
export async function getUebaProfile(
  userPrincipal: string,
): Promise<UebaProfile> {
  const { data } = await http.get<UebaProfile>(
    `/api/v1/ueba/users/${encodeURIComponent(userPrincipal)}`,
  )
  return data
}

// Get system-wide UEBA statistics
export async function getUebaStats(): Promise<UebaStats> {
  const { data } = await http.get<UebaStats>('/api/v1/ueba/stats')
  return data
}

// Trigger manual baseline rebuild for all users
export async function triggerBaselineRebuild(): Promise<void> {
  await http.post('/api/v1/ueba/baselines/rebuild')
}
