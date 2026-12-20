# AI usage and reflection – Smart Task Manager

## Phase 1 – Requirements

The group used Claude Opus 5.5 via claude.ai to explore voice input, draft the specification and review the [requirements](../Project%20Definition%20%26%20Requirements/requirements.md).

**Feasibility.** The group asked how wake words work and whether a small device could turn spoken commands into tasks. Claude suggested a Raspberry Pi, USB speakerphone, openWakeWord and Whisper. The estimated €250–400 hardware cost and the remaining 2.5 months led the group to defer voice and AI input (US-12 and US-13).

**Original specification prompt**, accompanied by the Phase 1 assignment

> _"Now let's focus on the following: the plan is to build an application called 'Smart Task Manager – Task Management with automatic prioritization'. This application should have backend and frontend where user can input their tasks via web app (in a browser) and get an automatic prioritization suggested by a system or user can prioritize on their own. Below is the full description of what needs to be done. Input is a mix of English and German, output should be in English."_

Claude drafted 14 stories, 20 functional requirements, 10 non-functional requirements and 12 scoring examples. The group expanded the [MVP](../Project%20Definition%20%26%20Requirements/mvp.md) from six to eight stories by including deletion, filtering and search. It retained the 30/55 score thresholds and the 200/2,000 character limits for titles and descriptions.

**Requirements review prompt**

> _"Review the requirements, user stories and MVP scope for contradictions, gaps, ambiguities and requirements that cannot be tested. For each finding, state the problem and propose a fix."_

Claude reviewed its own draft in the same session. The group separately reviewed the documents and discussed inconsistencies.

| Issue | Decision |
| --- | --- |
| Ambiguous priorities and score boundaries | Use deterministic rules, examples E1–E12 and tests at 29/30 and 54/55. |
| Manual overrides and changing deadlines | Keep the manual value until reset. Defer the warning about a higher suggestion to US-10. |
| Local dates and backend scoring | Send the browser time zone to the backend. Accept past deadlines as overdue. Undated tasks can reach Medium automatically. |
| Ambiguous interaction count | Measure task creation on one form within 30 seconds with at least three first-time users. |
| Accounts and privacy | Early drafts disagreed on login. The group classified US-09 as Should and limited the prototype to local use. |

## Phase 2 – Architecture

AI compared architecture options, drafted C4 diagrams, the data model, API contract and decision records, and identified hosting risks. The group chose an Angular SPA with Zard UI, a Supabase Edge Function and PostgreSQL. The backend computes priorities on each read so deadline changes take effect without scheduled updates.

The AI draft assumed user accounts throughout the diagrams and API. The group checked the Phase 1 priorities and removed that dependency. The local MVP blocks direct browser access to the table. [ADR-0004](../Architecture%20%26%20Design/0004-session-cookie-authentication.md) describes the later move to Supabase Auth and per-user policies. Hosted deployment still requires privacy, cost and access checks.

## Phase 3 – Implementation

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

A regression test reproduced incorrect timestamp ordering. Codex generated boundary and integration tests and reviewed the task lifecycle against Phase 1. The earlier AI-assisted API test used HIGH for both the override and the recalculated suggestion. Ignoring the override could still pass. The revised test requires MEDIUM before reset and HIGH afterwards, with a separate reload check in Chromium. [Tests and review findings](testing.md)
