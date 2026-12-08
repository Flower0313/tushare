"""Backfill the documented 6000-row response cap for row-limited endpoints.

`daily_basic` 的官方说明是"单次请求最大返回 6000 条数据，可按日线循环提取全部历史"，
但导入时 `row_limit` 落成了 NULL：`daily` 靠 overrides 显式补了 6000，`daily_basic`
漏了。后果是同步拿到 6000 行时不会给出 `POSSIBLE_TRUNCATION` 告警（见
`SyncService` 末尾的告警判定），数据被上游截断却完全无声。

`adj_factor` 是同一类问题：实测 2021-01-01~2021-01-31 全代码只回 6000 行 / 2 个
交易日（应为 21 个交易日），单日 4168 行 —— 同样是 6000 行上限，同样落成 NULL。

配合本次对"全代码 + 日期区间"分片的修复（改为逐日下发），这个告警是最后一道
安全网：如果某个接口单日全市场仍然撞到上限，用户至少能在执行详情里看到告警。

Revision ID: 20261208_0043
Revises: 20261207_0042
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261208_0043"
down_revision: str | None = "20261207_0042"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ROW_LIMITS: dict[str, int] = {"daily_basic": 6000, "adj_factor": 6000}


def upgrade() -> None:
    bind = op.get_bind()
    for api_name, limit in ROW_LIMITS.items():
        bind.execute(
            sa.text(
                """UPDATE platform.api_metadata
                   SET row_limit = :limit,
                       updated_at = now()
                 WHERE api_name = :api_name
                   AND row_limit IS DISTINCT FROM :limit"""
            ),
            {"api_name": api_name, "limit": limit},
        )


def downgrade() -> None:
    bind = op.get_bind()
    for api_name, limit in ROW_LIMITS.items():
        # 只在值仍是本次写入的那个数时才回滚，避免覆盖运维手工调整过的上限
        bind.execute(
            sa.text(
                """UPDATE platform.api_metadata
                   SET row_limit = NULL,
                       updated_at = now()
                 WHERE api_name = :api_name
                   AND row_limit = :limit"""
            ),
            {"api_name": api_name, "limit": limit},
        )
