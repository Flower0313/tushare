from datetime import UTC, datetime

import pytest

from app.core.exceptions import ScheduleError
from app.services.scheduler.cron import CronSchedule


def test_cron_uses_schedule_timezone() -> None:
    next_run = CronSchedule.next_run(
        "30 16 * * *",
        "Asia/Shanghai",
        datetime(2026, 10, 1, 7, tzinfo=UTC),
    )
    assert next_run.isoformat() == "2026-10-01T16:30:00+08:00"


def test_invalid_cron_and_timezone_are_rejected() -> None:
    with pytest.raises(ScheduleError):
        CronSchedule.validate("bad cron", "Asia/Shanghai")
    with pytest.raises(ScheduleError):
        CronSchedule.validate("30 16 * * *", "Mars/Olympus")


def test_next_run_is_strictly_after_an_exact_occurrence() -> None:
    """触发时刻恰好等于 Cron 命中时间时，下一次必须落到次日。

    回归用例：调度在 17:01:00 触发后，引擎用 scheduled_at 作为基准求下一次运行时间。
    若返回同一时刻，next_run_at 会停在被触发的那一次，调度就永远"到期"，而每次重试
    都会撞上 (schedule_id, scheduled_at) 唯一约束后静默 continue —— 任务从此不再运行。
    """
    fired = datetime(2026, 12, 8, 9, 1, tzinfo=UTC)  # 2026-12-08 17:01 Asia/Shanghai
    next_run = CronSchedule.next_run("1 17 * * *", "Asia/Shanghai", fired)
    assert next_run.isoformat() == "2026-12-09T17:01:00+08:00"


def test_next_run_advances_for_a_top_of_hour_schedule() -> None:
    fired = datetime(2026, 12, 8, 9, 0, tzinfo=UTC)  # 2026-12-08 17:00 Asia/Shanghai
    next_run = CronSchedule.next_run("0 17 * * *", "Asia/Shanghai", fired)
    assert next_run.isoformat() == "2026-12-09T17:00:00+08:00"


def test_next_run_advances_for_every_minute_schedule() -> None:
    fired = datetime(2026, 12, 8, 9, 1, tzinfo=UTC)
    next_run = CronSchedule.next_run("* * * * *", "Asia/Shanghai", fired)
    assert next_run.isoformat() == "2026-12-08T17:02:00+08:00"


def test_next_run_keeps_sub_minute_precision_before_the_occurrence() -> None:
    """基准早于命中时间时，仍应返回当天的命中时间（不能被机械地推后一分钟）。"""
    basis = datetime(2026, 12, 8, 9, 0, 30, tzinfo=UTC)  # 17:00:30
    next_run = CronSchedule.next_run("1 17 * * *", "Asia/Shanghai", basis)
    assert next_run.isoformat() == "2026-12-08T17:01:00+08:00"
