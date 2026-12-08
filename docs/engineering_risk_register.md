# Engineering risk register

## Technical Debt

- Error/Warning presenter coverage is intentionally partial; fallback behavior is tested, while frequent codes should receive localized guidance as operational evidence grows.
- Legacy staging storage and compatibility exports remain present behind one facade.

## Known Limitations

- The legacy `APPEND` contract has been removed. Sync accepts only `UPSERT`; non-sync operations use `NONE`.
- Cancellation is cooperative at Chunk, retry, pre-write, and SQL-return boundaries; a running SQL statement is not force-terminated.
- New sync executions persist exact `rows_inserted` and `rows_updated`; historical rows can remain null.
- The shared frontend runtime is larger than ideal, but has no warning or observed blocking regression; avoid manual chunk complexity without measured need.
- `DATE_COVERAGE` remains a boundary check unless Metadata explicitly selects `coverage_mode=EXPECTED_DATES`. Strict mode uses the local `trade_cal` and fails closed when expected dates are unavailable.
- Rows that are physically identical have the same fingerprint and therefore cannot be selected individually across requests; manual cleanup rejects the ambiguity instead of deleting an arbitrary row.
- Without Effective Unique Keys, cross-request exact single-row delete is disabled; only Metadata-filtered Preview/Delete is supported.
- 全代码 + 日期区间按**逐日**请求，不按月合并：Tushare 单次最多返回 6000 行，而一个自然月的全市场数据约 11 万行。实测 `daily_basic` 用 `start_date/end_date` 取 2021-01 整月只返回 6000 行、仅覆盖 20210128–20210129 两个交易日；改成 `trade_date=20210104` 单日返回 4122 行且完整。因此全代码区间同步的请求数约等于天数（2021-01-01~2026-12-07 为 1436 次），耗时以天计；指定具体股票时仍按月分片。
- 逐日切片的粒度取决于日期参数语义：接口声明了 `trade_date`（行情/指标类，如 `daily`、`daily_basic`、`adj_factor`）按**交易日历**切片；只声明 `start_date/end_date`（公告类，如 `report_rc`、`share_float`、`forecast`）按**自然日**切片。实测 `report_rc` 在 2024-01-01（元旦，非交易日）仍返回 270 行，若只遍历交易日会静默丢掉周末与节假日公告。
- `single` 策略的接口若同时支持"全部代码 + 日期区间"，也必须逐日下发，否则同样撞 6000 行上限：实测 `adj_factor` 取 2021-01 整月全代码只返回 6000 行 / 2 个交易日（应为 20 个交易日），单日 4168 行。当前命中该形态的只有 `adj_factor` 与 `income_vip`（其余 `date_and_code`、`code_batch`、`offset` 策略本身已分批）。
- `income_vip` 单期全市场实测返回 7260 行未被截断（VIP 接口上限高于 6000），因此它的 `row_limit` 保持为空；真正风险在单期数据量继续增长，届时需要按 `ts_code` 分批。

## Operational Follow-ups

- Continue production validation of 93 VERIFIED/PRODUCTION-scope APIs.
- Monitor local `trade_cal` future coverage in the long-running environment.
- Add weekly/monthly health aggregates only if retained daily volume or query latency crosses an observed threshold.
- Remove staging storage only after compatibility dependencies and historical cleanup obligations reach zero.
- Populate and review `reset_completeness_policy` before enabling Reset for individual APIs; the safe default is disabled.
- Review each `CODE_COVERAGE.code_source` for the intended security universe before production Reset is enabled.
- Register and test each future CUSTOM completeness handler in the explicit server-side allow-list before Metadata references it.
- 升级后确认存量定时任务的 `next_run_at` 已恢复：历史上"按点触发过一次"的调度会停在那个时刻不再前进（`CronSchedule.next_run` 曾返回同一时刻，每次 tick 撞 `uq_schedule_fire_scheduled_at` 后被跳过）。新引擎会在冲突时自动把 `next_run_at` 推进到下一次，但当天错过的那次不会补跑，需要人工"立即执行"一次。
- 全代码长区间同步放开前，评估上游额度：一次 5 年 `daily_basic` 全市场约 1436 次请求，按 180 次/分钟约 8 分钟，并产生同等数量的 chunk 记录。注意各接口限频差异极大：`report_rc` 是 1 次/分钟，同样 1436 个自然日分片需要约 24 小时，不宜作为全代码长区间同步的常规任务。
