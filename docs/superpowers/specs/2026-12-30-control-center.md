# Herdr control center expansion

Authorized by the user's request to add the pictured navigation/features/style, their explicit selection of both GitHub and GitLab, and the supplied summary screenshot. Continue the existing app rather than asking for another overall approval.

Navigation: Inbox, PR, Issue, Kanban, Ringkasan, Files, Changes, Worker. Retain the native agent terminal and three-panel layout. Match charcoal/monospace/lime, square bordered cards, compact tabs, and worker summary/detail/history/board controls. Full-width overlays for Inbox, remote lists, Kanban, and Ringkasan; the right panel shows the selected worker.

Inbox: pending and historical local workflow decisions plus links to native provider approval terminals. PR/Issue: read-only GitHub and GitLab/self-hosted project APIs, per-project filtering, search, browser links, explicit refresh/cache/error state, token setup if needed. Infer provider from well-known remote hosts, otherwise use a user-configured per-host provider. Preserve previous data on network failure; label pagination truncation. Do not publish, merge or close remote items.

Kanban: Backlog / Siap / Dikerjakan / Review / Selesai, persistent task metadata/priority/category, creation and assignment, explicit enqueue to run a task, manual stage changes independent of actual execution state, links to worker sessions. Stage movement alone must not execute or cancel work.

Worker: public last report, phase/next action, metadata and live Git worktree details, persistent chronological timeline. Extend CLI with public progress/report commands; do not capture internal reasoning or raw transcripts.

Ringkasan: 7/14/30 local Jakarta calendar days, KPI cards and genuine daily charts for task intake/completion, worker launches, Inbox intake/resolution, work categories and observed worker health. Data is derived from durable events with an idempotent migration for existing records. Zero activity remains zero. Unsupported billing data is unavailable. Add Claude per-session statusline metadata tracking for provider-reported API-equivalent cost and token totals; treat the first observation as baseline, count positive deltas only, never represent it as actual subscription billing. Codex dollar cost remains unavailable if its CLI does not report it.

Credentials: use existing CLI/environment auth where applicable, only on the matching host. Optional tokens from a masked native dialog are staged briefly in a workspace-local file, consumed/deleted immediately, then protected with Windows DPAPI CurrentUser. Never store tokens in shared UI state, SQLite, plaintext persistent files, logs, argv, or Git. API calls use verified HTTPS, fixed-origin pagination, and GET only. Remote titles/descriptions are rendered as data and never dispatched automatically.

Preserve the desktop runtime. Native testing uses a separate app home and HC_SESSION; never recreate the previously fixed production pipe conflict. Existing live model verification remains dependent on the normal user's credentials/native permissions.
