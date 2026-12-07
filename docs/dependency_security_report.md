# Frontend dependency security report

Assessment date: 2026-12-07 (supersedes the 2026-10-08 note).

## Current state

`npm audit` reports **0 vulnerabilities**. `npm audit --audit-level=high` exits 0.

```
$ npm audit
found 0 vulnerabilities          # exit 0

$ npm audit --audit-level=high
found 0 vulnerabilities          # exit 0
```

## What changed

The 2026-10-08 note recorded `GHSA-68fv-2mgg-jv7q` against `source-map-js` and claimed a clean
tree afterwards. That claim no longer held at review time: a fresh audit on 2026-12-07 (before
remediation) reported **11 advisories** — 1 critical, 3 high, 7 moderate:

| Package | Severity | Direct | Surface | Advisory class |
| --- | --- | --- | --- | --- |
| `cross-spawn` 7.0.6 | critical | no | dev (eslint) | Windows command injection |
| `react-router` | high | no | runtime | SSR route-manifest DoS / turbo-stream prototype pollution |
| `react-router-dom` 7.18.4 | high | yes | runtime | same chain as above |
| `vite` 7.3.6 | high | yes | build/dev server | dev-server request handling |
| `minimatch` / `@typescript-eslint/*` | moderate | no | dev | ReDoS |

`npm audit fix` (no `--force`, no major bump declared) upgraded transitive packages in place:
`added 1 package, changed 20 packages, and audited 342 packages`. The lockfile was regenerated
and the resulting tree audits clean.

## Why this matters for the launch gate

The previous document's "0 vulnerabilities" was load-bearing evidence in `docs/baseline.md`
("`npm audit --audit-level=high`: pass"). It was stale, and nothing in CI re-ran the audit, so
the drift was invisible. Two gaps are now closed:

1. The tree is clean again.
2. CI runs `npm run audit:high` on every push and pull request, so the next drift fails the build.

## Exposure assessment per class

- **`cross-spawn` (critical, dev-only)** — reached through ESLint. It never ships to the browser.
  Practical exposure requires running lint on a Windows host against attacker-controlled input;
  fixed anyway because a critical advisory should not sit in the tree.
- **`react-router*` (high, runtime)** — the SPA uses declarative `<Routes>` with no data loaders
  and no SSR, so the specific vulnerable paths (route-manifest generation, turbo-stream
  deserialisation) are not exercised. Still upgraded: this package does ship in the bundle.
- **`vite` (high, build-time)** — dev server and build only; not in the production image now that
  the frontend image is a static nginx build.
- **`minimatch` / `@typescript-eslint/*` (moderate, dev-only)** — lint tooling.

## Review cadence

Re-run `npm audit` on every dependency change and during routine security maintenance. CI now
enforces `--audit-level=high`. The backend lockfile is exact-pinned and verified separately by
`pip check`; see `docs/baseline.md` for the accepted reproducibility policy.
