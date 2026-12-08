const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/$/, '')

import type { ContractApiErrorResponse, ContractErrorCode } from '../types/contracts'

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly details: Record<string, unknown> = {},
    public readonly code: ContractErrorCode | string = 'HTTP_ERROR',
    public readonly executionId: string | null = null,
  ) {
    super(message)
    this.name = 'ApiRequestError'
  }
}

/**
 * Operator authentication is a session-level condition, not a per-page one: one 401
 * means the browser has no working credentials, so every open page is affected.
 * The request layer records it once and notifies the shell, which renders one banner
 * instead of every page inventing its own message.
 */
export const AUTH_REQUIRED_EVENT = 'tushare:auth-required'

let authRequired = false

export function isAuthRequired(): boolean {
  return authRequired
}

export function markAuthRequired(): void {
  if (authRequired) return
  authRequired = true
  window.dispatchEvent(new Event(AUTH_REQUIRED_EVENT))
}

export function clearAuthRequired(): void {
  if (!authRequired) return
  authRequired = false
  window.dispatchEvent(new Event(AUTH_REQUIRED_EVENT))
}

export function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiRequestError && error.status === 401
}

/** 401 from a proxy or gateway may arrive as HTML, so keep a readable fallback. */
const UNAUTHORIZED_MESSAGE = '需要操作员认证：当前浏览器没有有效的访问凭据。'


type ErrorBody = Partial<ContractApiErrorResponse> & { detail?: string }

async function requestJson<T>(
  path: string,
  init: RequestInit,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: { Accept: 'application/json', ...init.headers },
    signal,
  })

  if (response.status === 401) {
    markAuthRequired()
    throw new ApiRequestError(UNAUTHORIZED_MESSAGE, 401, { path }, 'UNAUTHORIZED')
  }
  // Any authenticated response proves the credentials work again.
  clearAuthRequired()

  if (!response.ok) {
    let message = `请求失败 (${response.status})`
    let details: Record<string, unknown> = {}
    let code: ContractErrorCode | string = 'HTTP_ERROR'
    let executionId: string | null = null
    try {
      const body = (await response.json()) as ErrorBody
      if (body.detail) message = body.detail
      if (body.error?.message) message = body.error.message
      details = body.error?.details ?? {}
      code = body.error?.code ?? code
      executionId = body.error?.execution_id ?? null
    } catch {
      // Keep the safe fallback when the response is not JSON.
    }
    throw new ApiRequestError(message, response.status, details, code, executionId)
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export function putJson<TResponse, TBody>(path: string, body: TBody): Promise<TResponse> {
  return requestJson<TResponse>(path, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

export function deleteJson<T = void>(path: string): Promise<T> {
  return requestJson<T>(path, { method: 'DELETE' })
}

export function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  return requestJson<T>(path, { method: 'GET' }, signal)
}

export function postJson<TResponse, TBody>(
  path: string,
  body: TBody,
  signal?: AbortSignal,
): Promise<TResponse> {
  return requestJson<TResponse>(
    path,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    signal,
  )
}
