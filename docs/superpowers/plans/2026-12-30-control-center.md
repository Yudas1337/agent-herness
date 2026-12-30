# Herdr Control Center Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Implement the requested navigation, functional screens, genuine summary charts, and reference style in the existing native Herdr dashboard.
**Architecture:** Extend the existing SQLite/CLI services with events, task tracking, summaries and repository integrations; split native GPUI views into focused modules. Keep worker execution/permissions unchanged.
**Tech stack:** Node 24 built-ins, SQLite, Windows DPAPI, provider REST APIs, native Herdr GPUI JS.
**Spec:** ../specs/2026-12-30-control-center.md

## Global constraints
- GitHub and GitLab, including configured self-hosted instances; read-only remote operations.
- Real history and metadata, no fabricated charts/billing or reasoning capture.
- Preserve user runtime and worktrees; isolate every native test session.

## Review focus
- Concurrent queue/approval behavior must remain correct after adding events.
- Remote pagination/host validation must not leak credentials or hide partial/error states.
- Summary timestamps use Jakarta dates and completion times, not arbitrary last edits.
- Native views must render in narrow/wide layouts and not use unsupported HTML/Node APIs.
- Secrets must be consumed/deleted promptly and never persisted in plain UI state.

### Task 1: Events, tasks, worker reports and summaries
Files: scripts/store.mjs, tracking.mjs, summary.mjs, usage.mjs; tests/tracking.test.mjs, summary.test.mjs, usage.test.mjs.
- [x] Add failing tests for migration idempotency, chronological events, task stages vs execution, reporting, date windows, metrics and cumulative usage deltas.
- [x] Implement durable events and local tracking APIs; extend CLI and worker instructions.
- [x] Run the complete suite green.

### Task 2: GitHub/GitLab integration and credentials
Files: scripts/forge.mjs, credentials.mjs, repository.mjs; tests/forge.test.mjs, credentials.test.mjs.
- [x] Test SSH/HTTPS remotes, nested GitLab paths, canonical URLs, pagination, provider selection, GET-only auth, partial cache/error behavior, and secret handling.
- [x] Implement remote cache/sync and per-host connections; expose CLI commands with sanitized output.
- [x] Run complete suite and a bounded public-repo read smoke check.

### Task 3: Native navigation, screens, tracker details and style
Files: config/mods/desk/{main,ui,screens,charts,tracker}.js, mod.json, layouts/agent-desk.json.
- [x] Implement all eight navigation items, full-width screens, inbox filter/history, PR/Issue filters, Kanban creation/movement/assignment, summary controls/charts, and worker tabs/timeline.
- [x] Wire DPAPI connection setup with masked input and file-based token handoff.
- [x] Run native checks, then use a separate test app home/core to inspect each screen and screenshot. Cleanly stop only that test runtime.

### Task 4: Verification and handoff
- [x] Fresh independent final code review under executing-plans; fix important findings with regression tests.
- [x] Run suite/native checks, update README and verification record; commit locally on the existing feature branch. Tell user what is working and which real-account connections require their credentials.

Execution: native in this session, already authorized by the user's concrete feature request. Maintain progress in docs/progress.md; do not stop for another plan approval.
