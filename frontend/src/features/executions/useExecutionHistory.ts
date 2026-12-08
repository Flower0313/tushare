import { message } from 'antd'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { cancelExecution, getExecution, listExecutions, markStaleExecutionFailed, requeueStaleExecution, rerunExecution, retryFailedChunks } from '../../api/executions'
import { listApis } from '../../api/metadata'
import { operationError } from '../../locales/zh-CN'
import type { ApiMetadataSummary, ExecutionListResponse, ExecutionRecord } from '../../types/metadata'

function statusForView(view?: string) {
  if (view === 'running') return 'RUNNING'
  if (view === 'exceptions') return 'FAILED'
  return ''
}

export function useExecutionHistory() {
  const { view } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const linkedExecutionId = searchParams.get('execution')
  const [query, setQuery] = useState({ page: 1, pageSize: 20, apiName: '', status: statusForView(view), sortOrder: 'desc' as 'asc' | 'desc', includeSystem: false })
  const [data, setData] = useState<ExecutionListResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [refreshError, setRefreshError] = useState<Error | null>(null)
  const [detail, setDetail] = useState<ExecutionRecord | null>(null)
  const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null)
  const [rerunning, setRerunning] = useState(false)
  const [controlling, setControlling] = useState(false)
  const [apis, setApis] = useState<ApiMetadataSummary[]>([])
  const [apisLoading, setApisLoading] = useState(true)
  // Monotonic request ids: a slow response for an abandoned filter must never win.
  const listRequest = useRef(0)
  const detailRequest = useRef(0)
  const pendingDetail = useRef<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    void listApis(controller.signal)
      .then(setApis)
      .catch((caught) => {
        if (!(caught instanceof DOMException && caught.name === 'AbortError')) setApis([])
      })
      .finally(() => { if (!controller.signal.aborted) setApisLoading(false) })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const status = statusForView(view)
    setQuery((current) => current.status === status ? current : { ...current, page: 1, status })
  }, [view])

  const load = useCallback(async (signal?: AbortSignal, background = false) => {
    const requestId = ++listRequest.current
    if (background) setRefreshing(true)
    else { setLoading(true); setError(null) }
    try {
      const result = await listExecutions(query, signal)
      if (requestId !== listRequest.current) return
      setData(result)
      setUpdatedAt(new Date())
      setRefreshError(null)
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === 'AbortError') return
      if (requestId !== listRequest.current) return
      const failure = caught instanceof Error ? caught : new Error('执行历史加载失败')
      // 后台刷新失败时保留上一次可读结果，只把失败写在工具栏里。
      if (background) setRefreshError(failure)
      else setError(failure)
    } finally {
      if (requestId === listRequest.current) {
        if (background) setRefreshing(false)
        else setLoading(false)
      }
    }
  }, [query])

  useEffect(() => {
    const controller = new AbortController(); void load(controller.signal)
    return () => controller.abort()
  }, [load])

  useEffect(() => {
    const active = data?.items.some((item) => ['PENDING', 'RUNNING', 'CANCEL_REQUESTED', 'RECOVERING'].includes(item.status))
    if (!active) return
    const timer = window.setInterval(() => void load(undefined, true), 3000)
    return () => window.clearInterval(timer)
  }, [data?.items, load])

  const writeLinkedId = useCallback((executionId: string | null) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      if (executionId) next.set('execution', executionId)
      else next.delete('execution')
      return next
    }, { replace: true })
  }, [setSearchParams])

  const openDetail = useCallback(async (executionId: string, syncUrl = true) => {
    if (syncUrl) writeLinkedId(executionId)
    const requestId = ++detailRequest.current
    pendingDetail.current = executionId
    setDetailLoadingId(executionId)
    try {
      const record = await getExecution(executionId)
      if (requestId !== detailRequest.current) return
      setDetail(record)
    } catch {
      if (requestId !== detailRequest.current) return
      message.error(operationError('执行详情加载失败'))
      writeLinkedId(null)
    } finally {
      if (requestId === detailRequest.current) setDetailLoadingId(null)
      if (pendingDetail.current === executionId) pendingDetail.current = null
    }
  }, [writeLinkedId])

  const closeDetail = useCallback(() => {
    detailRequest.current += 1
    setDetail(null)
    setDetailLoadingId(null)
    writeLinkedId(null)
  }, [writeLinkedId])

  // `/history?execution=<id>` opens that run directly — the overview links here.
  useEffect(() => {
    if (!linkedExecutionId) return
    if (detail?.execution_id === linkedExecutionId) return
    // Writing the link for a click we already handle must not fire a second fetch.
    if (pendingDetail.current === linkedExecutionId) return
    void openDetail(linkedExecutionId, false)
  }, [linkedExecutionId, detail?.execution_id, openDetail])

  async function rerun() {
    if (!detail) return
    setRerunning(true)
    try {
      const result = await rerunExecution(detail.execution_id)
      message.success(`已提交重跑任务：${result.execution_id}`); void openDetail(result.execution_id); await load(undefined, true)
    } catch { message.error(operationError('重新执行提交失败')) }
    finally { setRerunning(false) }
  }

  async function handleStale(action: 'requeue' | 'fail') {
    if (!detail) return
    setControlling(true)
    try {
      if (action === 'requeue') {
        const result = await requeueStaleExecution(detail.execution_id); message.success(`恢复任务已入队：${result.execution_id}`)
      } else { await markStaleExecutionFailed(detail.execution_id); message.success('已将失活任务标记为失败') }
      void openDetail(detail.execution_id); await load(undefined, true)
    } catch { message.error(operationError('任务恢复操作失败')) }
    finally { setControlling(false) }
  }

  async function cancel() {
    if (!detail) return
    setControlling(true)
    try { await cancelExecution(detail.execution_id); void openDetail(detail.execution_id); await load(undefined, true); message.success('取消请求已提交') }
    catch { message.error(operationError('取消请求提交失败')) }
    finally { setControlling(false) }
  }

  async function retryChunks() {
    if (!detail) return
    setControlling(true)
    try { const result = await retryFailedChunks(detail.execution_id); message.success(`仅失败 Chunk 已重新入队：${result.execution_id}`); void openDetail(result.execution_id); await load(undefined, true) }
    catch { message.error(operationError('失败分片重试提交失败')) }
    finally { setControlling(false) }
  }

  return {
    query, setQuery, data, loading, refreshing, updatedAt, refreshError,
    error, reload: () => void load(undefined, true),
    apis, apisLoading,
    detail, setDetail, detailLoadingId, detailLoading: detailLoadingId !== null,
    openDetail, closeDetail,
    rerunning, controlling, rerun, handleStale, cancel, retryChunks,
  }
}

export type ExecutionHistoryController = ReturnType<typeof useExecutionHistory>
