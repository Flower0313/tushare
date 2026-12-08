from datetime import datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from apscheduler.triggers.cron import CronTrigger

from app.core.exceptions import ScheduleError


class CronSchedule:
    @staticmethod
    def validate(expression: str, timezone: str) -> None:
        CronSchedule.trigger(expression, timezone)

    @staticmethod
    def trigger(expression: str, timezone: str) -> CronTrigger:
        try:
            zone = ZoneInfo(timezone)
        except ZoneInfoNotFoundError as exc:
            raise ScheduleError("无效的时区", details={"timezone": timezone}) from exc
        try:
            return CronTrigger.from_crontab(expression, timezone=zone)
        except ValueError as exc:
            raise ScheduleError(
                "无效的 Cron 表达式", details={"cron_expression": expression}
            ) from exc

    @staticmethod
    def next_run(expression: str, timezone: str, after: datetime) -> datetime:
        """Return the first occurrence strictly later than ``after``.

        APScheduler 的 ``get_next_fire_time`` 允许返回值等于基准时间：基准被向上取整到
        秒后，若恰好命中 Cron（例如 17:01:00 对 ``1 17 * * *``），它会原样返回基准。
        引擎正是用 ``scheduled_at``（一次命中的时刻）作为基准求下一次运行时间，于是
        ``next_run_at`` 会停在被触发的那一次，调度永远"到期"，而每次重放都撞
        ``(schedule_id, scheduled_at)`` 唯一约束后被跳过——任务从此不再运行。
        传入 ``previous_fire_time`` 让 APScheduler 自己把基准推进一个微秒，从而得到
        严格大于基准的下一次触发时间。
        """
        trigger = CronSchedule.trigger(expression, timezone)
        localized = after.astimezone(trigger.timezone)
        result = trigger.get_next_fire_time(localized, localized)
        if result is None:
            raise ScheduleError("Cron 表达式无法产生下一次运行时间")
        return result
