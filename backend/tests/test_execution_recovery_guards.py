"""stale 恢复的守卫：在线 worker 与已请求取消的执行都不得自动重排。"""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

from app.services.sync.recovery import ExecutionRecoveryService, RecoveryPolicy


def build_stale(**overrides):
    values = {
        "id": uuid4(),
        "api_name": "daily",
        "write_mode": "UPSERT",
        "operation_type": "SYNC",
        "recovery_count": 0,
        "max_recovery_attempts": 2,
        "request_params": {"trade_date": "20260929"},
        "request_fields": ["ts_code", "trade_date", "close"],
        "task_key": "a" * 64,
        "target_schema": "tushare",
        "target_table": "daily",
        "source": "MANUAL",
    }
    values.update(overrides)
    return SimpleNamespace(**values)


def build_service(executions, *, heartbeats=None):
    metadata = AsyncMock()
    metadata.get_by_name.return_value = SimpleNamespace(
        effective_unique_keys=["ts_code", "trade_date"],
        metadata_review="VERIFIED",
        maturity="VERIFIED",
        status="ACTIVE",
    )
    return ExecutionRecoveryService(
        executions,
        metadata,
        stale_timeout=timedelta(minutes=10),
        policy=RecoveryPolicy.REQUEUE_SAFE,
        heartbeats=heartbeats,
    )


@pytest.mark.asyncio
async def test_online_worker_execution_is_left_untouched() -> None:
    """心跳过期但 worker 仍在线：不能标 STALE、不能 fail chunk，否则存活 worker
    返回的 SUCCESS 会被状态机拒绝，执行永久停在 STALE 且数据已写入。"""
    stale = build_stale(worker_instance_id="worker-a")
    executions = AsyncMock()
    executions.find_stale.return_value = [stale]
    heartbeats = AsyncMock()
    heartbeats.is_online.return_value = True
    service = build_service(executions, heartbeats=heartbeats)

    result = await service.recover_stale_executions(datetime.now(UTC))

    assert result.stale == 1
    assert result.requeued == 0
    executions.enqueue.assert_not_awaited()
    executions.mark_stale.assert_not_awaited()


@pytest.mark.asyncio
async def test_cancel_requested_execution_is_finalised_not_requeued() -> None:
    """已请求取消的执行即使心跳过期，也不能被重新排队；应收尾为 CANCELLED。"""
    stale = build_stale(cancel_requested_at=datetime.now(UTC))
    executions = AsyncMock()
    executions.find_stale.return_value = [stale]
    service = build_service(executions)

    result = await service.recover_stale_executions(datetime.now(UTC))

    assert result.requeued == 0
    executions.enqueue.assert_not_awaited()
    executions.mark_cancelled.assert_awaited_once()


@pytest.mark.asyncio
async def test_offline_worker_execution_is_still_requeued() -> None:
    """守卫不能误伤：真正离线的 stale 执行仍应被重排。"""
    stale = build_stale(worker_instance_id="worker-a")
    executions = AsyncMock()
    executions.find_stale.return_value = [stale]
    heartbeats = AsyncMock()
    heartbeats.is_online.return_value = False
    service = build_service(executions, heartbeats=heartbeats)

    result = await service.recover_stale_executions(datetime.now(UTC))

    assert result.requeued == 1
    executions.enqueue.assert_awaited_once()
