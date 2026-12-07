"""数据库备份：生成 pg_dump 命令并可选执行。

上线前必须有可执行的恢复路径：本模块只负责安全地构造与运行备份命令，
恢复流程见 docs/backup_restore.md。
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import unquote, urlparse


@dataclass(frozen=True)
class BackupPlan:
    command: list[str]
    target: Path
    password: str | None = None


def build_backup_plan(database_url: str, output_dir: Path, *, now: datetime | None = None) -> BackupPlan:
    """Translate a SQLAlchemy URL into a pg_dump invocation.

    连接参数逐个拆开传入，口令只通过 PGPASSWORD 环境变量传递：
    若把整个 DSN 放进 --dbname，口令就会出现在 argv（ps、进程审计、崩溃日志里都能看到）。
    """
    scheme, _, rest = database_url.partition("://")
    if scheme not in {"postgresql", "postgresql+asyncpg", "postgres"}:
        raise ValueError("仅支持 PostgreSQL 备份")
    parsed = urlparse("postgresql://" + rest)

    command = ["pg_dump"]
    if parsed.hostname:
        command += ["--host", parsed.hostname]
    if parsed.port:
        command += ["--port", str(parsed.port)]
    if parsed.username:
        command += ["--username", unquote(parsed.username)]
    database = unquote(parsed.path.lstrip("/"))
    if database:
        command += ["--dbname", database]

    stamp = (now or datetime.now(UTC)).strftime("%Y%m%dT%H%M%SZ")
    target = output_dir / f"tushare-{stamp}.dump"
    command += ["--format", "custom", "--no-owner", "--file", str(target)]
    return BackupPlan(command=command, target=target, password=unquote(parsed.password or "") or None)


def run_backup(plan: BackupPlan, password: str | None = None) -> int:
    if shutil.which("pg_dump") is None:
        raise RuntimeError("未找到 pg_dump，请先安装 PostgreSQL 客户端工具")
    environment = dict(os.environ)
    secret = password or plan.password
    if secret:
        environment["PGPASSWORD"] = secret
    plan.target.parent.mkdir(parents=True, exist_ok=True)
    completed = subprocess.run(plan.command, env=environment, check=False)  # noqa: S603
    return completed.returncode


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="备份 Tushare 平台数据库")
    parser.add_argument("--database-url", default=os.environ.get("BACKUP_DATABASE_URL", ""))
    parser.add_argument("--output-dir", default="backups")
    parser.add_argument("--dry-run", action="store_true", help="只打印命令，不执行")
    args = parser.parse_args(argv)
    if not args.database_url:
        parser.error("需要 --database-url 或 BACKUP_DATABASE_URL")

    plan = build_backup_plan(args.database_url, Path(args.output_dir))
    print(" ".join(plan.command))
    if args.dry_run:
        return 0
    return run_backup(plan, os.environ.get("BACKUP_PASSWORD"))


if __name__ == "__main__":
    raise SystemExit(main())
