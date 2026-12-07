"""Align stock API runtime config with the generated effective metadata.

`stk_mins` chunked by month without a datetime `date_format`, so a fresh install
would parse "2026-09-30 09:30:00" as YYYYMMDD and fail. `bak_daily` declares an
offset strategy while its pagination metadata says paging is unsupported. Both
values are read from `metadata/effective/stock_apis.json`, so the database ends
up identical to what a clean install imports.

Revision ID: 20261207_0042
Revises: 20261207_0041
"""

import json
from collections.abc import Sequence
from pathlib import Path

import sqlalchemy as sa

from alembic import op

revision: str = "20261207_0042"
down_revision: str | None = "20261207_0041"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

API_NAMES = ("stk_mins", "bak_daily")

LEGACY_PAGINATION = {"supported": False}
LEGACY_FETCH_STRATEGY = {
    "type": "date_and_code",
    "order": "code_first",
    "date": {"start_param": "start_date", "end_param": "end_date", "chunk_unit": "month"},
}


def _effective_records() -> dict[str, dict[str, object]]:
    root = Path(__file__).resolve().parents[2] / "metadata" / "effective"
    records = json.loads((root / "stock_apis.json").read_text(encoding="utf-8"))
    return {record["api_name"]: record for record in records}


def upgrade() -> None:
    bind = op.get_bind()
    records = _effective_records()
    for api_name in API_NAMES:
        record = records.get(api_name)
        if not record:
            continue
        bind.execute(
            sa.text(
                """UPDATE platform.api_metadata
                   SET fetch_strategy = CAST(:strategy AS json),
                       pagination = CAST(:pagination AS json),
                       updated_at = now()
                 WHERE api_name = :api_name"""
            ),
            {
                "api_name": api_name,
                "strategy": json.dumps(record.get("fetch_strategy") or {"type": "single"}),
                "pagination": json.dumps(record.get("pagination") or {"supported": False}),
            },
        )


def downgrade() -> None:
    bind = op.get_bind()
    bind.execute(
        sa.text(
            """UPDATE platform.api_metadata
               SET fetch_strategy = CAST(:strategy AS json), updated_at = now()
             WHERE api_name = 'stk_mins'"""
        ),
        {"strategy": json.dumps(LEGACY_FETCH_STRATEGY)},
    )
    bind.execute(
        sa.text(
            """UPDATE platform.api_metadata
               SET pagination = CAST(:pagination AS json), updated_at = now()
             WHERE api_name = 'bak_daily'"""
        ),
        {"pagination": json.dumps(LEGACY_PAGINATION)},
    )
