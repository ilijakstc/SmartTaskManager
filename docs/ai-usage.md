# AI-assisted implementation

The instruction for this iteration was “just the mvp scope so no login and use zard ui”. Earlier task code provided a starting point for the task API and editor. The following development steps describe how Codex adapted and checked that code.

| Development task (summarized) | Implementation and review |
| --- | --- |
| Implement the eight stories in order. | Added creation and validation first, then scoring, ordering, overrides and the remaining task operations on stacked Git branches. The pure score function has tests for E1–E12, calendar-date changes and the 29/30 and 54/55 boundaries. |
| Correct the previous account dependency. | The previous implementation required a user token before the first list read. Removed that dependency from the client, API and schema. Kept the privileged database key in the local backend and added an integration check for blocked direct database access. |
| Use Zard in the actual workflow. | Replaced the previous custom buttons and priority labels with official Zard components. The browser test checks Zard's rendered button marker before submitting a task. |
| Refactor and test the core workflow. | The API applies edits only to supplied fields. The completion operation is idempotent and the browser cancels obsolete list requests. Automated checks exercise invalid dates, completion retries, editing, filtering, deletion and reload. |

These are AI-assisted implementation and verification records. The group can explain the result by tracing one task from the Angular form through the Edge Function to PostgreSQL, then following the priority calculation on the next list read.

The first live run exposed an obsolete setup dependency. With Supabase Auth disabled, the CLI omitted the publishable key from its status output. The browser only needs the loopback function URL, so setup and requests now use that URL directly.

The initial 500-task browser run took 1.29 seconds. Review found each row created three full button components for plain text actions. The repeated actions now share the official Zard variant classes. The editor and dialog still use Zard button components, and the task list uses its badge component.

## Phase 4 – Quality assurance

Codex generated boundary and integration tests and reviewed the task lifecycle against Phase 1. The earlier AI-assisted API test used HIGH for both the override and the recalculated suggestion. Ignoring the override could still pass. The revised test requires MEDIUM before reset and HIGH afterwards, with a separate reload check in Chromium. [Tests and review findings](testing.md)
