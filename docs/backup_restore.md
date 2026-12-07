# 备份与恢复

数据平台自带 Reset、Delete、Replace Range 等破坏性操作，任何一次误操作都可能删掉已落库的
行情数据。上线前必须具备可执行的恢复路径；本文件描述最小可用方案。

## 备份命令

```bash
cd backend
python tools/backup_database.py \
  --database-url "$BACKUP_DATABASE_URL" \
  --output-dir /var/backups/tushare
```

口令**不进入命令行**：脚本拆分 `--host/--port/--username/--dbname`，仅通过 `PGPASSWORD`
传递口令，避免出现在 `ps`、进程审计与崩溃日志中。先用 `--dry-run` 打印命令核对：

```
$ python tools/backup_database.py \
    --database-url "postgresql+asyncpg://tushare:secret@127.0.0.1:5432/tushare_platform" --dry-run
pg_dump --host 127.0.0.1 --port 5432 --username tushare --dbname tushare_platform \
        --format custom --no-owner --file backups/tushare-YYYYMMDDTHHMMSSZ.dump
```

## 恢复命令

```bash
pg_restore --dbname "$DATABASE_URL" --clean --if-exists --no-owner \
  /var/backups/tushare/tushare-YYYYMMDDTHHMMSSZ.dump
```

恢复后必须重跑迁移并核对版本：

```bash
cd backend && alembic upgrade head && alembic current
```

## 建议的排程

- 每日一次全库 `pg_dump`（custom 格式，可并行恢复），保留 14 天。
- 生产库开启 WAL 归档并把 `archive_command` 指向独立存储，以获得时间点恢复（PITR）能力。
  本仓库不管理 PostgreSQL 实例配置，需在部署环境落实。
- 因 Tushare 数据可从上游重放，备份的优先级是**元数据与业务配置**（`platform`、`analytics`
  两个 schema）高于行情表；即便如此仍建议整库备份，避免恢复后口径不一致。

## 尚未覆盖

- 本仓库**没有**内置定时备份任务；上面是手动/外部调度可用的工具与步骤。
- 未做恢复演练。上线前应在测试库完整执行一次 `pg_dump → pg_restore`，并核对
  `alembic current` 与关键表行数。
