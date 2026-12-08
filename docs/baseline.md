# Stable Platform Baseline

Baseline captured on **2026-10-14** after the Phase 12 data-safety work, the
Phase 12.6 verification pass and the idempotent-write convergence.

Refreshed on **2026-12-07** after the pre-launch security review (operator authentication,
masked token responses, dashboard update semantics, state-machine write guards, dependency
remediation and deployment hardening).

## Runtime versions

| Component | Verified local version |
| --- | --- |
| Python | 3.13.12 (project supports Python 3.12+) |
| Node.js | 24.14.0 |
| npm | 11.9.0 |
| PostgreSQL | 17.11 x86_64-windows |
| Alembic head | `20261208_0043` |

## Verification baseline

- Backend unit/API suite: `361 passed, 24 skipped, 3 deselected` (real upstream excluded;
  PostgreSQL integration tests are skipped in this run and executed separately below).
- Frontend component tests: `37 passed` across 13 files.
- Browser E2E: `42 passed, 7 skipped`. Every test mocks HTTP via `page.route`; the 7 skipped
  cases require a live backend with seeded `stock_basic` / `index_basic` metadata and only run
  with `E2E_LIVE_BACKEND=1`. The extra 12 over the previous 30 are the visual/system layer:
  `ui-visual-regression.spec.ts` (11 — light/dark desktop screenshots of every page, command
  palette, schedule drawer without clipping, breadcrumb, single `<main>`, KPI strip, 401 state,
  390px mobile) and `a11y-contrast-audit.spec.ts` (1 — walks every text node on every page in
  both themes and fails below 4.5:1).
  The suite must be green on repeated runs, not just once: layout assertions poll instead of
  sampling once (the Vite dev server compiles modules on first request, and `boundingBox()`
  returns fractional CSS px under Windows DPI scaling), and request-count assertions compare
  `request_id` per round instead of assuming "exactly two initial requests" — dev-mode
  `<StrictMode>` invokes every mount effect twice. `expect: { timeout: 15_000 }` in
  `playwright.config.ts` covers dev-server cold compile. Verified with 7 consecutive full runs.
- Ruff, ESLint, TypeScript and Vite production build: pass.
- `npm audit --audit-level=high`: 0 vulnerabilities (see `docs/dependency_security_report.md`).
- OpenAPI generation is deterministic and checked for drift in CI.

Test counts describe this baseline and may increase. CI commands, rather than these numbers,
remain the source of truth.

## Architecture decisions carried by this baseline

- Metadata remains the source of API shape; runtime code does not branch on individual API names.
- Manual, rerun and scheduled work all enqueue an `Execution` consumed by PostgreSQL-backed workers.
- UPSERT is idempotent only when Effective Unique Keys and the managed PostgreSQL constraint agree.
- Sync accepts only idempotent UPSERT and requires synchronized effective unique keys; non-sync operations use write mode NONE.
- PostgreSQL RETURNING classifies every batch row as inserted or updated and persists exact execution totals.
- Reset succeeds only after delete, sync and the configured completeness policy all succeed.
- `DATE_COVERAGE` defaults to boundary checks; strict `EXPECTED_DATES` must be explicitly enabled.
- CUSTOM completeness logic is an in-process allow-list registry, never a metadata-driven import path.
- Delete, unique-key cleanup and reset require preview/confirmation workflows and audit records.
- Replace Range uses the documented delete-then-async-sync state machine; it is not a long transaction.
- Worker, Scheduler and Maintenance remain independently deployable processes.
- Every non-anonymous HTTP route requires HTTP Basic operator credentials (`AUTH_USERNAME` /
  `AUTH_PASSWORD`). `APP_ENV=production` refuses to start without them; public dashboards and
  health probes stay anonymous. See `app/api/auth.py` and `docs/access_control.md`.
- The Tushare token is encrypted at rest and never returned in cleartext; the API exposes only
  `token_masked` and `token_length`.
- Execution state writes are guarded by a transition table (`app/core/execution_states.py`):
  terminal states cannot be overwritten by a late stale sweep or a racing worker.
- `APP_ENV=production` requires an explicit `RUNTIME_SECRET_KEY`; the key never falls back to a
  `DATABASE_URL`-derived value in production.
- Database backups use `backend/tools/backup_database.py`; see `docs/backup_restore.md`.

## Dependency reproducibility

- Backend production and CI installs use exact versions from `backend/requirements.lock.txt`, then
  install the local package with `--no-deps`.
- Frontend and CI use `npm ci` with `frontend/package-lock.json`.
- The current backend toolchain does not include hash-locked requirements. Exact versions plus
  isolated CI installation are the accepted baseline; adding hashes should not introduce a second
  package manager or bypass normal dependency review.
