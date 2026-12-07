import { deleteJson, getJson, putJson } from './client'

export interface TushareTokenStatus {
  configured: boolean
  source: 'RUNTIME_OVERRIDE' | 'ENVIRONMENT' | 'NONE'
  /** 服务端只回传掩码值，真实 Token 永不离开后端进程。 */
  token_masked: string
  token_length: number
  updated_at: string | null
}

export function getTushareTokenStatus(signal?: AbortSignal) {
  return getJson<TushareTokenStatus>('/settings/tushare-token', signal)
}

export function replaceTushareToken(token: string) {
  return putJson<TushareTokenStatus, { token: string }>('/settings/tushare-token', { token })
}

export function restoreEnvironmentTushareToken() {
  return deleteJson<TushareTokenStatus>('/settings/tushare-token')
}
