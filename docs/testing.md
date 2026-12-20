# Phase 4 – Testing and AI review

The single-user MVP uses the [Phase 1 criteria](../Project%20Definition%20%26%20Requirements/requirements.md) as the test oracle. Expected scores come from E1–E12. Fixed dates keep boundary cases reproducible.

| Layer | What a failure tells us |
| --- | --- |
| Node unit tests | AC-01.3–4, AC-02.1–4, AC-03.1 and AC-04.2 isolate input limits, malformed JSON, score thresholds (29/30 and 54/55), calendar changes, ordering and overrides. |
| HTTP → Edge Function → PostgreSQL | Three tests cover the task lifecycle and access restrictions, rejection of a partial invalid edit (AC-06.3), and completion retries plus sorted undo (AC-05.1–2). Fresh reads check persisted state. UUIDs isolate test records. |
| Playwright Chromium | At 375 px, create a task, inspect its explanation, override, reload, edit, reset, complete, undo, search, clear, cancel deletion and confirm it (US-01–08). |

## Reproduce

Use Node 24, Docker and a disposable local Supabase workspace. Leave port 4200 free.

```sh
npm ci
npm run test:coverage
npm run build
npm run backend:start
npm run test:integration
npx playwright-core install chromium
npm run test:browser
npm run backend:stop
```

**Local results** — 22/22 unit tests passed. Node measured 99.11% lines and 96.00% branches across input.ts, tasks.ts and priority.ts. Priority branch coverage reached 100% (NFR-04 target ≥90%). This excludes routing, Angular and storage. The completion defect below illustrates that gap.

**[GitHub Actions run 11](https://github.com/ilijakstc/SmartTaskManager/actions/runs/50590999633)** — Build passed, 3/3 HTTP tests and 1/1 Chromium workflow passed. With 500 tasks, API p95 was 24 ms over 20 warm reads and all rows appeared in 499 ms on one refresh. Both fell within the NFR-01 thresholds on CI. The specified development-machine measurement remains open.

## Systematic AI review

Codex traced the Angular form through the API, validation, sorting and database grants at `d088100`, then checked the tests against the criteria.

| Finding | Evidence and resolution |
| --- | --- |
| High · completion | The route accepted uppercase actions but compared them case-sensitively. A retry of `/COMPLETE` selected reopen. Normalize the action and verify the original timestamp and both lists after retry. |
| Medium · sorting | Locale comparison put `00.1+00:00` before `00+00:00` within the same minute. The regression failed before the fix. Compare instants and preserve PostgreSQL microseconds for ties. |
| Validation and errors | A status alone cannot prove atomic rejection. Check the 400 field and reload all attempted changes. Malformed JSON must also return a client error. |
| Security | The service key stays in the function. Direct anonymous access and foreign origins are tested. The API accepts clients without an Origin header, so keep it on loopback. Account isolation remains outside this MVP. |
| Maintainability | Creation and editing share validators. Both timestamp orderings now use one comparator. Status filtering happens in SQL, so a prefiltered unit fixture alone cannot prove it works. |
