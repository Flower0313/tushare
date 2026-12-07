"""备份命令构造：口令不得出现在命令行参数里。"""

from datetime import UTC, datetime
from pathlib import Path

import pytest

from tools.backup_database import build_backup_plan, main


def test_backup_command_uses_custom_format_and_timestamped_target():
    plan = build_backup_plan(
        "postgresql+asyncpg://tushare:secret@db:5432/platform",
        Path("backups"),
        now=datetime(2026, 12, 7, 23, 0, tzinfo=UTC),
    )

    assert plan.command[:1] == ["pg_dump"]
    assert "--format" in plan.command
    assert plan.command[plan.command.index("--format") + 1] == "custom"
    assert plan.target.name == "tushare-20261207T230000Z.dump"
    assert str(plan.target) in plan.command


def test_password_is_never_passed_on_the_command_line():
    plan = build_backup_plan(
        "postgresql+asyncpg://tushare:secret@db:5432/platform", Path("backups")
    )

    assert all("secret" not in token for token in plan.command)


def test_dry_run_prints_the_plan_and_masks_the_dsn(capsys):
    exit_code = main(
        ["--database-url", "postgresql://u:p@db:5432/x", "--output-dir", "backups", "--dry-run"]
    )

    printed = capsys.readouterr().out
    assert exit_code == 0
    assert "pg_dump" in printed
    assert "u:p@" not in printed


def test_non_postgres_urls_are_rejected():
    with pytest.raises(ValueError):
        build_backup_plan("mysql://u:p@host/db", Path("backups"))
