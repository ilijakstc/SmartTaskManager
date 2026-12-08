# Single-user MVP

The app opens directly to one local task list. US-01 through US-08 cover capture, priority suggestions, sorting, overrides, completion with undo, editing, confirmed deletion and combined search and filters. Each story has a corresponding branch under `mvp/us-*`. The integrated branch is `mvp/prototype`.

Angular renders the editor and list. Actions use the official Zard button and priorities use the Zard badge. The component source and merge utility live under `src/shared` with the upstream license. Tailwind v4 compiles their variant classes. The registry sources are [button](https://zardui.com/r/button.json), [badge](https://zardui.com/r/badge.json) and [utilities](https://zardui.com/r/utils.json).

The browser sends a public project key and its time zone to a local Supabase Edge Function. PostgreSQL persists tasks across restarts. The function owns validation and CRUD, and its service-role key stays server-side. Row-level security and revoked public grants block browser access to the underlying task table. Startup binds published Docker ports to loopback. Keep this single-user service local.

The priority function accepts a calendar date, importance and optional deadline. On every read, the backend calculates urgency and importance points, maps the score to a level and explains it. A stored manual override wins until reset. Ties use score, deadline and creation time. Completion uses a conditional update to preserve the original completion timestamp on retries.

The verification workflow builds Angular, runs the rule and validation tests, checks the real local API and exercises the browser workflow. It also measures 500 tasks in a disposable database. The timed usability exercise with three first-time users requires human participants.
