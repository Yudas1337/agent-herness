# Agent Desk control room

This is a starter repository, not a business application. Speak Indonesian unless asked otherwise. Use the coordinator/worker role instructions supplied at startup and inspect `desk help` for the tracker schema.

Coordinators propose new workers and dispatch through `desk propose` and wait for the user's Inbox decision. Workers stay inside their assigned worktree and scope, record public updates with `desk progress`, and report completed checks with `desk done` or blockers with `desk fail`.

Keep reasoning, credentials, and private transcripts out of reports. Preserve native provider permissions. No push, merge, deployment, destructive commands, or migrations without explicit user authorization. Do not invent project paths or start unrelated agents.
