"""Make ETF snapshot APIs fetch in a single request instead of self-referencing code batches.

`etf_basic` and `etf_index` are full-snapshot endpoints whose optional `ts_code`
filter makes the generic engine treat them as code batches whose code source is
their own table. On a fresh deployment that table is empty, so the very first
sync failed after 35 ms with `Code source tushare.etf_basic contains no usable
codes`. Both upstream payloads fit in a single response (1960 and 563 rows
against a 5000 row limit), so they are imported as `single` requests, matching
`stock_basic` and `index_basic`.

Revision ID: 20261207_0041
Revises: 20261030_0040
"""

import json
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261207_0041"
down_revision: str | None = "20261030_0040"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SNAPSHOT_APIS: dict[str, dict[str, object]] = {
    "etf_basic": {"type": "single", "code_param": "ts_code", "all_codes_mode": "omit"},
    "etf_index": {"type": "single", "code_param": "ts_code", "all_codes_mode": "omit"},
}

LEGACY_CODE_BATCH: dict[str, dict[str, object]] = {
    "etf_basic": {
        "type": "code_batch",
        "code_param": "ts_code",
        "code_source": "etf_basic",
        "source_field": "ts_code",
        "status_field": "list_status",
        "status_values": ["L"],
        "batch_size": 1,
        "all_codes_mode": "omit",
    },
    "etf_index": {
        "type": "code_batch",
        "code_param": "ts_code",
        "code_source": "etf_index",
        "source_field": "ts_code",
        "status_field": None,
        "status_values": [],
        "batch_size": 1,
        "all_codes_mode": "omit",
    },
}


def _apply(strategies: dict[str, dict[str, object]]) -> None:
    bind = op.get_bind()
    for api_name, strategy in strategies.items():
        bind.execute(
            sa.text(
                """UPDATE platform.api_metadata
                   SET fetch_strategy = CAST(:strategy AS json),
                       updated_at = now()
                 WHERE api_name = :api_name"""
            ),
            {"api_name": api_name, "strategy": json.dumps(strategy)},
        )


def upgrade() -> None:
    _apply(SNAPSHOT_APIS)


def downgrade() -> None:
    _apply(LEGACY_CODE_BATCH)
