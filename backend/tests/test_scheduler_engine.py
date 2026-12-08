from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

from app.core.exceptions import ScheduleConflictError
from app.services.scheduler.service import SchedulerEngine


class Lock:
    def __init__(self, acquired: bool = True):
        self.acquired = acquired

    @asynccontextmanager
    async def acquire(self):
        yield self.acquired


@pytest.mark.asyncio
async def test_only_leader_scheduler_fires_due_jobs() -> None:
    schedules = AsyncMock()
    service = AsyncMock()
    schedules.due.return_value = [
        SimpleNamespace(next_run_at=datetime.now(UTC), misfire_policy="RUN_ONCE")
    ]
    engine = SchedulerEngine(schedules, service, Lock())  # type: ignore[arg-type]
    assert await engine.tick() == 1
    service._fire.assert_awaited_once()

    follower = SchedulerEngine(schedules, service, Lock(False))  # type: ignore[arg-type]
    assert await follower.tick() == 0


@pytest.mark.asyncio
async def test_misfire_skip_creates_fire_without_execution() -> None:
    now = datetime.now(UTC)
    schedule = SimpleNamespace(
        id=uuid4(),
        next_run_at=now - timedelta(hours=1),
        misfire_policy="SKIP",
        cron_expression="30 16 * * *",
        timezone="Asia/Shanghai",
        fields=[],
        write_mode="UPSERT",
    )
    schedules = AsyncMock()
    schedules.due.return_value = [schedule]
    engine = SchedulerEngine(schedules, AsyncMock(), Lock(), misfire_grace_seconds=60)  # type: ignore[arg-type]
    assert await engine.tick(now) == 0
    assert schedules.create_fire_and_execution.await_args.kwargs["status"] == "MISFIRED"
    assert schedules.create_fire_and_execution.await_args.kwargs["create_execution"] is False


@pytest.mark.asyncio
async def test_conflicting_fire_time_advances_instead_of_sticking() -> None:
    """同一 scheduled_at 已存在 fire 时，必须推进 next_run_at 而不是原地重试。

    线上事故：next_run_at 曾是 2026-12-08 17:01（已触发的那一次），此后每次 tick 都
    重新计算同一个 scheduled_at，唯一约束报冲突后 continue，next_run_at 永不前进，
    任务从 17:01 起彻底停摆。这里断言冲突路径同样把 next_run_at 推到未来。
    """
    now = datetime(2026, 12, 8, 13, 26, tzinfo=UTC)  # 21:26 Asia/Shanghai
    schedule = SimpleNamespace(
        id=uuid4(),
        next_run_at=datetime(2026, 12, 8, 9, 1, tzinfo=UTC),  # 17:01 已经触发过
        misfire_policy="RUN_ONCE",
        cron_expression="1 17 * * *",
        timezone="Asia/Shanghai",
        fields=[],
        write_mode="UPSERT",
    )
    schedules = AsyncMock()
    schedules.due.return_value = [schedule]
    service = AsyncMock()
    service._fire.side_effect = ScheduleConflictError("同一调度时间已创建任务")
    engine = SchedulerEngine(schedules, service, Lock())  # type: ignore[arg-type]

    assert await engine.tick(now) == 0
    schedules.update.assert_awaited()
    advanced = schedules.update.await_args.kwargs["next_run_at"]
    assert advanced > now
    # 目标时刻是上海时区次日 17:01，等价于 UTC 09:01
    assert advanced.astimezone(UTC).isoformat() == "2026-12-09T09:01:00+00:00"


@pytest.mark.asyncio
async def test_resolution_failure_is_recorded_and_schedule_advances() -> None:
    now = datetime.now(UTC)
    schedule = SimpleNamespace(
        id=uuid4(),
        next_run_at=now,
        misfire_policy="RUN_ONCE",
        cron_expression="30 16 * * *",
        timezone="Asia/Shanghai",
        fields=[],
        write_mode="UPSERT",
    )
    schedules = AsyncMock()
    schedules.due.return_value = [schedule]
    service = AsyncMock()
    service._fire.side_effect = RuntimeError("calendar unavailable")
    engine = SchedulerEngine(schedules, service, Lock())  # type: ignore[arg-type]
    assert await engine.tick(now) == 0
    kwargs = schedules.create_fire_and_execution.await_args.kwargs
    assert kwargs["status"] == "FAILED_TO_CREATE"
    assert kwargs["create_execution"] is False
    assert kwargs["next_run_at"] > now
