# Tushare Data Platform

一个基于 Tushare Pro、PostgreSQL 与 Metadata Driven Architecture 的可视化数据采集平台。用户可以浏览接口、动态填写参数、预览或同步数据、管理定时任务、追踪执行过程，并通过审计化的数据生命周期操作维护业务表。

## Architecture

平台不会为每个 Tushare API 编写独立采集模块。接口差异由 Metadata 表达，手工执行、重跑和定时调度最终汇聚到同一条链路：

```text
React → FastAPI → Execution(PENDING) → PostgreSQL queue
                                           ↓
Scheduler → ScheduleFire ───────────────→ Worker
                                           ↓
Metadata → QueryStrategy → RequestExecutor → Tushare
                                           ↓
Transformer → SchemaManager → DataWriter → PostgreSQL
```

Web、Worker、Scheduler 与 Maintenance 是可独立部署的进程。Worker 使用 `FOR UPDATE SKIP LOCKED` 领取任务；Scheduler 只创建 Execution；Maintenance 负责 stale recovery、交易日历覆盖与健康事件归档。详细设计见 [Architecture](docs/architecture.md)。

## Quick Start

要求：Python 3.12+、Node.js 20+、PostgreSQL 15+（Docker 部署固定使用 17）。

1. 复制 `.env.example` 为 `.env`，至少填写 `DATABASE_URL` 和 `TUSHARE_TOKEN`。本地开发可留空 `AUTH_USERNAME` / `AUTH_PASSWORD` 关闭认证；**生产环境必须配置，且必须设 `APP_ENV=production`**，详见 [Deployment](#deployment)。

2. 初始化后端与数据库：

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e ".[dev]"
alembic upgrade head
```

3. 安装前端依赖：

```powershell
npm --prefix frontend install
```

4. Windows 可双击桌面启动脚本，或执行：

```powershell
.\scripts\dev.ps1 dev
```

访问前端 `http://localhost:5173`，OpenAPI 文档位于 `http://localhost:8000/docs`。

> 配置了 `AUTH_USERNAME` / `AUTH_PASSWORD` 后，浏览器首次访问会弹出原生 Basic 认证框。项目没有登录页，也没有“退出登录”入口，换账号需关闭浏览器或使用无痕窗口。

## Local Development

建议在不同终端分别启动，便于查看日志：

```powershell
.\scripts\dev.ps1 backend
.\scripts\dev.ps1 frontend
.\scripts\dev.ps1 worker
.\scripts\dev.ps1 scheduler
.\scripts\dev.ps1 maintenance
```

开发期可设置 `RUN_EMBEDDED_WORKER=true` 让 FastAPI 内嵌 Worker；此时不要再启动独立 Worker。生产环境应设为 `false`。Linux/macOS 可使用根目录 `Makefile`。

启动或重启 Web/Worker 后，特别是在受限终端中启动时，运行 `pwsh -NoProfile -ExecutionPolicy Bypass -File .\scripts\smoke-upstream.ps1`。它只预览一小段 `pro_bar` 数据，不写库；普通单元测试和 `/health` 无法发现进程被禁止连接 Tushare 的情况。Worker 还应通过一笔小范围 UPSERT 任务验收，并核对重复执行后的目标表行数不变。真实上游验收需遵守 Tushare 调用额度，不放入普通 CI。

## Environment Variables

`.env.example` 已按 APP、AUTH、DATABASE、TUSHARE、WORKER、SCHEDULER、RETRY、RATE LIMIT、数据生命周期、TRADE CALENDAR、HEALTH、RETENTION 与 FRONTEND 分区。常用配置：

- `APP_ENV`：`development` / `production`。设为 `production` 会启用两项强制校验（见下表）。
- `AUTH_USERNAME`、`AUTH_PASSWORD`：HTTP Basic 操作员凭据，保护除 `/health` 与 `/api/public/**` 之外的全部路由。任一为空即关闭认证，仅限本地开发。
- `RUNTIME_SECRET_KEY`：设置页保存的 Tushare Token 的加密密钥。`APP_ENV=production` 时必填，开发环境才回落到由 `DATABASE_URL` 派生。
- `DATABASE_URL`：SQLAlchemy asyncpg 连接串。
- `ANALYTICS_READ_DATABASE_URL`：SQL 数据集的独立只读角色连接串。未配置时 SQL 数据集**创建与执行一律拒绝**，不会退回写账号。
- `TUSHARE_TOKEN`：Tushare Pro Token，禁止提交版本库。Token 只经设置页写入并加密存库，接口只回传掩码（前 4 位 + `****`）与长度。
- `PUBLIC_APP_BASE_URL`、`PUBLIC_COOKIE_SECRET`：公开看板链接前缀与访问密码 Cookie 签名密钥。**启用看板访问密码时两者必填，且 `PUBLIC_APP_BASE_URL` 必须是 `https://` 开头**。
- `RUN_EMBEDDED_WORKER`：仅用于本地开发的内嵌 Worker 开关，生产必须为 `false`。
- `EXECUTION_STALE_TIMEOUT_SECONDS`：RUNNING 任务的心跳超时阈值。
- `TUSHARE_RETRY_*`：重试次数、指数退避与 jitter。
- `TRADE_CALENDAR_*`：本地交易日历覆盖与告警阈值。
- `UPSTREAM_HEALTH_RETENTION_DAYS`：上游原始健康事件保留天数。

完整说明和默认值以 [.env.example](.env.example) 为准。凭证类字段（`TUSHARE_TOKEN`、`DATABASE_URL`、`*_PASSWORD`、`RUNTIME_SECRET_KEY`、`PUBLIC_COOKIE_SECRET`、`AUTH_PASSWORD`）在启动日志与异常栈中一律脱敏；`GET /api/settings/tushare-token` 永不回传明文。

### 生产环境的两项强制校验

| 条件 | 缺失时的行为 | 校验位置 |
| --- | --- | --- |
| `APP_ENV=production` 且 `RUNTIME_SECRET_KEY` 为空 | `Settings` 构造失败，进程启动即退出 | `backend/app/core/config.py` |
| `APP_ENV=production` 且 `AUTH_USERNAME` / `AUTH_PASSWORD` 任一为空 | API 启动即抛 `RuntimeError` | `backend/app/api/auth.py` |

第二项只放在 HTTP 入口，不放在 `Settings`：Worker / Scheduler / Maintenance 同样以 `production` 运行，但它们不服务 HTTP，不应被要求配置账号。

## Database Migration

```powershell
cd backend
.\.venv\Scripts\python.exe -m alembic upgrade head
```

平台对象位于 `platform` schema；Tushare 业务表位于 `tushare` schema，业务字段名保持官方原名。首次同步自动建表，后续只安全增加缺失字段，不自动删除列或改变字段类型。

## 数据集与看板

在左侧“数据管理 → 数据看板”中，可以创建已登记 Tushare 单表数据集，或由独立只读数据库角色运行的 SQL 数据集。数据集全屏工作台提供 SQL 编辑、校验、最多 50 行预览和语义字段配置。图表全屏工作台支持指标卡、折线、柱状、饼图、散点、K 线、矩形树、漏斗、明细表及交叉表；常规图表统一由按需加载的 Apache ECharts 渲染。看板全局筛选器仅影响同名兼容字段，不修改源数据。数据集保存定义，不复制查询结果。

SQL 数据集只允许单条只读 SELECT / WITH 查询，可使用 JOIN、子查询、UNION、窗口函数和受控只读函数；表必须显式指定允许的 schema。SQL 经 PostgreSQL AST 验证后在只读事务及独立只读角色下运行；若未配置 `ANALYTICS_READ_DATABASE_URL`，创建与执行 SQL 数据集会拒绝而不是退回写入账号。部署角色步骤见 [SQL 数据集安全与部署](docs/analytics_sql_security.md)。统一查询模型继续参数化外围筛选值，并限制语句时间、结果行数与并发数。迁移 `20261024_0036` 保留既有 TABLE 数据集和旧图表配置。

## Backend

```powershell
.\scripts\dev.ps1 backend
```

主要入口：

- `/api/apis`：Metadata 目录、详情、Preview 与 Sync。
- `/api/executions`：执行历史、详情、重跑、取消与失败 Chunk 重试。
- `/api/schedules`：调度 CRUD、校验、启停、立即执行与历史。
- `/api/data`：Metadata 白名单约束下的数据浏览、删除预览、删除与范围重刷。
- `/api/system`：服务、交易日历与上游健康状态。
- `/api/public/**`：已发布看板的匿名只读访问（唯一不要求凭据的业务前缀）。
- `/health`、`/health/ready`：进程与依赖健康检查。

除 `/api/public/**`、`/health`、`/api/health` 与 `OPTIONS` 预检外，**所有路由（含 `/docs` 与 `/openapi.json`）都要求 HTTP Basic 凭据**，由纯 ASGI 中间件统一拦截，而不是逐个路由挂依赖 —— 避免新增路由时漏配。详见 [访问控制与部署注意](docs/access_control.md)。

## Frontend

```powershell
.\scripts\dev.ps1 frontend
```

前端使用 React、TypeScript、Vite 和 Ant Design。路由页面及大型调试弹窗按需加载；共享 Design Token、StatusBadge、PageHeader、EmptyState 与错误/告警 Presenter 保证全站一致性。主题支持 Light、Dark 与跟随系统，偏好保存在浏览器本地并在 React 挂载前生效，避免刷新闪烁。

样式分四层按 import 顺序叠加，越靠后越权威，不要回改旧层去做局部修补：

| 层 | 文件 | 职责 |
| --- | --- | --- |
| 1 | `frontend/tokens.css` | 表面层级（画布 / 卡片 / 浮层）、hairline 边框、阴影、动效、控件尺寸 |
| 2 | `src/styles/index.css` | 壳层与基础排版 |
| 3 | `src/styles/developer-platform.css` | 页面模块（目录、数据管理、看板等） |
| 4 | `src/styles/visual-system.css` | 权威覆盖层：组件质感、语义徽章、命令面板、响应式与空/错状态 |

新增页面样式写进第 4 层或页面模块，不要内联硬编码颜色；颜色一律取 `tokens.css` 的 CSS 变量（`--text-muted`、`--success`、`--color-*-soft` 等），否则明暗主题会失衡。`Ctrl+K / ⌘K` 是全局命令面板，页面内的局部搜索不要再抢占该组合键。

验收方式：`npm --prefix frontend run test:e2e` 中的 `ui-visual-regression.spec.ts`（1440×900 明暗双主题、390×844 移动端、命令面板、任务抽屉、面包屑、`<main>` 唯一性）与 `a11y-contrast-audit.spec.ts`（逐页扫描正文对比度，低于 4.5:1 即失败）。截图落在 `frontend/test-results/visual/`，该目录已被 git 忽略。

FastAPI OpenAPI 是 API Contract 的唯一来源。修改响应 Schema 或枚举后重新生成 TypeScript 契约：

```powershell
.\scripts\dev.ps1 generate-api
```

生成文件 `frontend/src/generated/api-types.ts` 禁止手工修改。Bundle 可视化分析使用：

```powershell
.\scripts\dev.ps1 analyze
```

产物为 `frontend/dist/bundle-stats.html` 与 `bundle-stats.json`。

## Worker

```powershell
.\scripts\dev.ps1 worker
```

Worker 从 PostgreSQL 队列领取 `PENDING` Execution，执行锁、QueryStrategy、限流、重试、转换、建表与批量写入。所有同步写入都基于 `effective_unique_keys` 和平台管理 UNIQUE Constraint 执行幂等 UPSERT；非同步数据操作显式记录为 `write_mode=NONE`。Execution 会记录精确的 `rows_inserted` 与 `rows_updated`。

唯一键分为 Metadata 默认值、用户 Override 和运行时 Effective 值。修改或恢复默认值必须先预览重复数据，再通过事务同步 PostgreSQL 平台 UNIQUE Constraint 与 Runtime Config。详细安全语义见 [Unique Key Management](docs/unique_key_management.md)。

## Scheduler

```powershell
.\scripts\dev.ps1 scheduler
```

Scheduler 使用 PostgreSQL advisory leader lock 防止多实例重复触发，并通过 ScheduleFire 的唯一约束保证同一 fire time 只创建一次 Execution。动态参数按 Schedule timezone 解析。

任务中心同时支持“宽表 SQL 写入”任务。先在 `SQL_TASK_ALLOWED_SCHEMAS` 白名单中的 schema（默认 `analytics,public`）创建目标宽表，然后在任务编辑器中选择目标表、按 SELECT 输出顺序选择目标列，并填写单条 `SELECT` 或 `WITH ... SELECT` 查询。平台会先使用 PostgreSQL `EXPLAIN` 校验查询与目标列，再由 Scheduler 创建 `SQL_TASK` Execution，最后交给独立 Worker 执行：

```sql
INSERT INTO analytics.daily_wide (trade_date, ts_code, close)
SELECT d.trade_date, d.ts_code, d.close
FROM tushare.daily AS d
WHERE d.trade_date = :trade_date
```

SQL 编辑器不接受 `INSERT`、`UPDATE`、`DELETE`、DDL、多语句或对 `platform`/系统 schema 的读取。可使用 `:execution_date` 参数；选择“交易日（来自本地 trade_cal）”时，还可使用 `:trade_date`。非交易日不会创建 Execution，而会留下 `NON_TRADING_DAY` 的 ScheduleFire 记录。目标表必须由用户预先创建，平台不会从自由 SQL 推断或创建宽表结构。

## Testing

```powershell
.\scripts\dev.ps1 test
.\scripts\dev.ps1 lint
```

一条命令跑完整门禁（Ruff → Pytest → ESLint → Vitest → TypeScript + Vite Build → Playwright）：

```bash
make verify                # Linux/macOS
pwsh -NoProfile -File .\scripts\verify.ps1   # Windows 无 make 时
```

当前基线：后端 `361 passed`（另有 PostgreSQL 集成与 `real_upstream` 默认跳过），前端组件 `37 passed`，浏览器 E2E `42 passed / 7 skipped`。最简证据保留在 [Baseline](docs/baseline.md)。

Pytest marker 分为 `unit`、`integration`、`e2e` 与 `real_upstream`。普通测试默认排除真实上游：

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -m "not real_upstream"
.\.venv\Scripts\python.exe -m pytest -m real_upstream
```

前端检查：`npm --prefix frontend run lint`、`npm --prefix frontend run build`。Ruff 与 ESLint 均启用适度的圈复杂度门槛；它用于发现职责过载，不作为机械拆文件的行数限制。

危险操作浏览器回归使用 Playwright 和确定性的 HTTP mock，不连接开发数据库，也不调用真实 Tushare：

```powershell
npm --prefix frontend run test:e2e
```

覆盖唯一键冲突、Delete Preview/Confirm、取消保护、Reset 策略门禁、Replace Range 与 `FAILED_AFTER_DELETE` 恢复入口。CI 还会重新生成 OpenAPI/TypeScript 契约并通过 `git diff --exit-code` 阻止契约漂移。

E2E 必须**可重复通过**，而不是跑一次碰巧通过。三条约束写死在用例里：

- 布局断言一律用 `expect.poll` 重试，不做单次采样 —— dev server 的模块是按需编译的，`boundingBox()` 在 Windows DPI 缩放下返回小数 CSS px。
- 请求计数断言按 `request_id` 比对“轮次”，不断言“恰好两个请求” —— dev 模式 `<StrictMode>` 会把每个挂载副作用执行两次。
- `playwright.config.ts` 中 `expect.timeout = 15s` 用于覆盖 dev server 冷编译，不放宽任何断言条件。

7 个 `test.skip` 的用例需要真实后端与已初始化的 `stock_basic` / `index_basic`，设 `E2E_LIVE_BACKEND=1` 才会执行 —— 这是如实跳过，不是伪装覆盖。

后端依赖由 `backend/requirements.lock.txt` 固定；Docker 和 CI 先按锁文件安装，再以 `--no-deps` 安装本项目。更新依赖时必须显式更新锁文件并执行完整测试。普通 CI 运行 Ruff、Pytest Unit、真实 PostgreSQL Integration、ESLint、TypeScript、Vitest 和前端 Build；`real_upstream` 仍保持人工执行。

## Deployment

### 前置条件

| 项 | 要求 | 说明 |
| --- | --- | --- |
| Docker / Compose | Docker 24+、Compose v2 | `docker compose version` 可执行；`${VAR:?}` 语法依赖 v2 |
| PostgreSQL | 17（compose 固定 `postgres:17-alpine`；自建库 ≥ 15） | 迁移链共 42 个版本，head 为 `20261207_0042` |
| 反向代理 | nginx / Caddy 等 | compose 只把端口绑在 `127.0.0.1`，对外暴露与 TLS 必须由它提供 |
| Tushare | 有效 Token 与足够接口额度 | 首次建表与交易日历补齐会消耗额度 |
| 磁盘 | 行情库按实际数据量估算 + 等量备份空间 | 日志已限 `20m × 5` / 服务，不构成主要占用 |
| 出口网络 | 可访问 `https://api.tushare.pro` | 受限网络会导致健康检查正常但同步全失败 |

### 必填环境变量

生产 `.env`（与 `docker-compose.yml` 同目录）至少包含：

```bash
APP_ENV=production                # compose 内已固定为 production
POSTGRES_USER=tushare             # 缺失 → compose 直接报错退出
POSTGRES_PASSWORD=<强口令>         # 缺失 → compose 直接报错退出
RUNTIME_SECRET_KEY=<长随机值>      # 缺失 → compose 报错 + 后端拒绝启动
AUTH_USERNAME=<操作员账号>         # 缺失 → compose 报错 + API 拒绝启动
AUTH_PASSWORD=<强口令>             # 缺失 → compose 报错 + API 拒绝启动
TUSHARE_TOKEN=<Token>             # 可留空，之后在设置页加密保存
```

生成口令（只含 `A-Za-z0-9`，避免破坏连接串）：

```bash
openssl rand -base64 32 | tr -d '/+='
```

### 首次部署

```bash
cd <repo>
cp .env.example .env        # 按上表填写，切勿提交
docker compose up -d --build
docker compose ps           # 等待 backend healthy、frontend healthy
```

1. `backend` 启动时会自动执行 `alembic upgrade head`；`worker` / `scheduler` / `maintenance` 都 `depends_on: backend: service_healthy`，因此不会在迁移完成前启动。
2. 反代把 `https://<你的域名>/` 转发到 `127.0.0.1:5173`，`/api/` 也经由该 nginx 容器反代到 `backend:8000`（`frontend/nginx.conf` 已配置），**不要**把 `/api/` 单独指到 8000 端口。
3. 浏览器首次访问业务页会弹 Basic 认证框。
4. 进入“设置”页保存 Tushare Token（加密存库），或依赖 `.env` 中的 `TUSHARE_TOKEN`。
5. 配置 SQL 数据集前，按 [SQL 数据集安全与部署](docs/analytics_sql_security.md) 创建只读登录角色并填入 `ANALYTICS_READ_DATABASE_URL`。
6. 用 `cd backend && python tools/backup_database.py --database-url ... --dry-run` 核对备份命令，再实跑一次（见 [备份与恢复](docs/backup_restore.md)）。

### 注意事项

- **必须使用 HTTPS。** Basic 认证每次请求都携带口令，明文 HTTP 等于明文传输账号密码。
- **反代不得剥离 `Authorization` 头。** 若前面还有 WAF、CDN 或二级反代，需确认它们放行该头，否则全部业务请求 401。
- **compose 端口只绑 `127.0.0.1`。** `postgres:5432`、`backend:8000`、`frontend:5173` 都不对外，这是有意设计。若要远程直连数据库，请用 SSH 隧道而不是改绑定地址。
- **宿主端口冲突需改映射。** 前端容器内部监听 `8080`，compose 映射到宿主 `5173`；若该端口已被占用，改 `docker-compose.yml` 里 `frontend.ports` 的宿主侧（反代目标随之调整）。同理 `5432`、`8000` 也需按宿主实际情况调整。
- **`X-Forwarded-For` 只在可信反代下有效。** 后端以 `--forwarded-allow-ips=*` 启动，前提是 backend 端口只被同宿主 nginx 访问。一旦把 8000 端口对外暴露，必须把该值收紧为具体代理地址，否则任何人都能伪造 XFF 绕过公开看板限流。
- **数据库口令字符集受限。** compose 用 `postgresql+asyncpg://${POSTGRES_USER}:${POSTGRES_PASSWORD}@...` 拼接连接串，口令中出现未编码的 `@ : / # ?` 会截断连接串。建议只用 `A-Za-z0-9`。
- **`RUNTIME_SECRET_KEY` 决定已存库 Token 的密文可解性。** 更换该值会让设置页保存的 Token 失效，必须先重新保存或调用 `DELETE /api/settings/tushare-token` 回落到环境变量，再换密钥。
- **健康检查用 `/health` 而非 `/health/ready`。** 后者依赖 Worker / Scheduler / Maintenance 心跳，而这三个服务又 `depends_on: backend: service_healthy`，用作容器探针会造成启动死锁。就绪检查请由监控系统单独调用，不要写入 compose。
- **公开看板是匿名可读的。** 发布即等于“知道链接的人都能看”，按 key 访问。启用访问密码还需 `PUBLIC_COOKIE_SECRET` 且 `PUBLIC_APP_BASE_URL` 以 `https://` 开头，否则发布接口会拒绝。
- **`ANALYTICS_READ_DATABASE_URL` 未配置时 SQL 数据集一律拒绝执行**（fail closed），这是刻意行为，不要用写账号代替。
- **迁移不可盲目回滚。** `alembic downgrade` 中 `20261207_0042` 的降级不是严格互逆（4 个字段只还原 2 个），仅在明确知道后果时使用。生产回滚优先使用备份 + `alembic upgrade head`。
- **备份不是自动的。** 仓库只提供 `backend/tools/backup_database.py` 与步骤，定时排程与 WAL 归档需在部署环境自行落实。
- **"全部代码 + 长区间"同步按天计请求量。** Tushare 单次最多返回 6000 行，而全市场一天就有 4000~5000 行，所以全代码模式会逐日下发：行情类接口（声明了 `trade_date`）按交易日历，公告类接口（只有 `start_date/end_date`）按自然日——公告在周末与节假日也会发布，按交易日切会漏数据。一次 5 年 `daily_basic` 约 1436 次请求。各接口限频差异极大（`report_rc` 仅 1 次/分钟），同一区间可能跑一整天，不要把它排成日常任务；指定具体股票时仍按月分片，开销很小。

### 备份与恢复

```bash
cd backend
python tools/backup_database.py --database-url "$BACKUP_DATABASE_URL" --output-dir /var/backups/tushare
pg_restore --dbname "$DATABASE_URL" --clean --if-exists --no-owner /var/backups/tushare/<dumpfile>
alembic upgrade head && alembic current
```

口令不进入命令行：脚本拆分为 `--host/--port/--username/--dbname`，仅通过 `PGPASSWORD` 传递。完整排程建议与尚未覆盖项见 [备份与恢复](docs/backup_restore.md)。

### 上线前 checklist

- [ ] `.env` 六项必填变量齐全，且 `POSTGRES_PASSWORD` 只含 `A-Za-z0-9`
- [ ] `docker compose up -d --build` 后 `ps` 全为 healthy
- [ ] 外层反代 HTTPS 生效，未剥离 `Authorization`，`/api/` 走前端 nginx
- [ ] `curl -u user:pass https://<域名>/api/apis` 返回 200；不带凭据返回 401
- [ ] `curl https://<域名>/health` 匿名返回 200
- [ ] 设置页保存 Token 后只显示掩码；`GET /api/settings/tushare-token` 无明文
- [ ] 一笔小范围同步任务跑通，重复执行后目标表行数不变（幂等）
- [ ] `pg_dump → pg_restore` 在测试库完整演练一次，`alembic current` 与关键表行数核对一致
- [ ] 监控已接 `/health/ready`、trade_cal 剩余覆盖天数与上游健康事件

## Metadata Import

运行时不抓取官方文档。开发工具将官方文档导入 official metadata，再与 platform overrides 合并：

```powershell
.\scripts\dev.ps1 metadata-import
```

离线重建时可直接运行 `backend/tools/import_stock_metadata.py`（不带 `--refresh`）。Inventory、兼容性与审查报告位于 `docs/`。

## Validation Runner

```powershell
.\scripts\dev.ps1 validation
```

Validation Runner 根据每个 API 的 `validation_scenarios` 提交低流量验收任务，并将结果写入 `platform.api_validation_result`。`real_upstream` 验收会消耗上游额度，不属于默认 CI。

## Data Lifecycle

删除必须经过 Preview Token；空条件整表删除被禁止。当前产品化 Replace Range 语义是 `DELETE → 异步 SYNC`，不是长事务或伪回滚。若同步失败，操作会标记 `FAILED_AFTER_DELETE`，可只重试同步步骤而不会再次删除。详见 [Replace Range](docs/replace_range.md) 和 [幂等写入兼容说明](docs/append_mode.md)。

`RESET_AND_RESYNC` 默认关闭。只有 Metadata 配置明确完整性策略时才允许提交，并且最终 SUCCESS 必须同时满足删除成功、同步成功和完整性校验通过。SYNC 成功但覆盖不足会显示 `INCOMPLETE`。

仓库仍保留早期 staging atomic replacement 基础设施用于兼容和迁移参考，但不应被理解为当前默认产品路径；状态见 [Legacy Audit](docs/legacy_audit.md)。

## Troubleshooting

数据看板支持草稿与不可变发布版本、独立访问页、类型化 SQL 参数及查询控件。部署和 URL 规则见 [数据看板发布与查询控件](docs/dashboard_publication.md)。

- 页面无法加载：检查 `http://localhost:8000/health/ready` 和 `VITE_API_BASE_URL`。
- Execution 一直 PENDING：确认 Worker 正在运行且心跳正常。
- 调度不触发：确认 Scheduler、timezone、Schedule enabled 状态与 ScheduleFire。
- Tushare 超时：在执行详情查看人类可读错误、自动重试次数和 Raw Error。
- UNIQUE 创建失败：先使用重复检测工具定位历史重复数据，平台不会自动删除。
- trade_cal 告警：启动 Maintenance，由系统 Execution 补齐未来覆盖。
- Replace Range 同步失败：在数据操作历史点击“重新同步”，不要再次执行删除。
- `docker compose up` 报 `必须显式设置 ...`：`.env` 缺少必填变量，或 `.env` 不在 compose 同目录。
- 启动即退出并提示 `APP_ENV=production 时必须配置 ...`：缺少 `RUNTIME_SECRET_KEY` 或认证账号。
- 浏览器反复弹认证框、业务请求全部 401：反向代理剥离了 `Authorization` 头，或 `AUTH_USERNAME` / `AUTH_PASSWORD` 与所输不一致。
- 公开看板限流对所有访客串联触发：反代未透传 `X-Forwarded-For`，或后端未以 `--proxy-headers` 启动。
- 设置页保存 Token 后报解密失败：`RUNTIME_SECRET_KEY` 被更换过，重新保存 Token 或删除后回落到环境变量。
- 发布带密码的看板被拒绝：未配置 `PUBLIC_COOKIE_SECRET`，或 `PUBLIC_APP_BASE_URL` 不是 `https://` 开头。

更多文档：[访问控制与部署注意](docs/access_control.md)、[备份与恢复](docs/backup_restore.md)、[Execution State Machine](docs/execution_state_machine.md)、[Error and Warning Catalog](docs/error_catalog.md)、[Engineering Risk Register](docs/engineering_risk_register.md)、[Dependency Security Report](docs/dependency_security_report.md)、[Legacy Audit](docs/legacy_audit.md)、[Baseline](docs/baseline.md) 与 [ADR](docs/adr/)。

前端供应链高危门禁可运行 `npm run audit:high`。已评估但暂时无法升级的传递依赖必须记录在 Dependency Security Report 中，并注明实际暴露面与复查日期，不能通过 `--force` 静默绕过。
