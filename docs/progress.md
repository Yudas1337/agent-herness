# Herdr implementation ledger

Scope: docs/implementation.md. The user selected both Claude Code and Codex, approved implementation, then pivoted to the actual Herdr base and asked to begin work. The standalone React/SDK plan was replaced by native Herdr customization.

Completed: portable verified official releases, local app/core state, native layout/mod, project selection and worker dialogs, worktrees, coordinator proposal flow, SQLite tasks/decisions, durable queue, monitor, native worker wrappers, Windows launcher, help and usage documentation.

Ruling: Use a portable workspace-local installation instead of the official installer's AppData/registry changes — writable workspace constraint; cost: launch from the supplied .cmd rather than Start menu.
Ruling: Workflow decisions belong to dashboard; native provider command/trust permissions remain in the provider terminal — preserve native permission semantics; cost: not every approval can be answered directly on the board.
Ruling: Do not approve native trust or copy credentials to work around restricted-session provider failures — normal Windows launcher handles user-owned credentials; cost: actual live model work cannot be certified in this session.

Final independent review performed read-only by herdr_review under executing-plans. Important findings: cancellation could fail offline/resurrect in-flight sends; first-reopen guard ignored object-shaped working statuses. Both fixed with regression tests observed failing before changes, then green suite. Real native probe also exposed wrapped-node foreground and object status shape; adapter normalization now uses the observed protocol and contract fixture tests.

Review fix pass: cancel persistently before native interrupt; keep cancellation after outstanding delivery and issue a second best-effort interrupt; expose offline cancellation; guard resets on both real native status and durable active tasks; fail closed when inspection cannot be read.

No deferred minor findings. Reviewer declined live model/permission/restart/overlay verification because native mutations were excluded from the read-only assignment. Ruling: author verified native status, dashboard and worker/help dialogs by APIs/screenshots; live model and first normal-Windows restart stay explicitly unverified because of the environment restriction. Cost: user must complete native startup/login and run an initial task after launching outside this coding session.

Final checks and exact counts are recorded in docs/verification.md. Publication is tracked below.

First Windows launch correction: user reported named-pipe Access denied because the test core was still owned by the restricted coding session. Confirmed that this session could access it while the desktop launcher could not. Verified no active model tasks, only initial Claude folder-trust and an idle PowerShell; closed the test window and stopped its isolated core from the original owning session. Native stop acknowledged {stopped:true}; tracked test processes were absent afterward. Do not start the native core from the coding session again before the user retries the normal launcher. Added friendly launch-error handling and a regression test; full suite 19/19 passed. Actual normal-user launch still needs user verification.

Control Center tasks 1–3 complete: durable public event history, task lifecycle and reports, Jakarta summaries, observed Claude cost metadata, read-only GitHub/GitLab sync, DPAPI connection entry, eight navigation items, native full screens, tracker tabs, and charts. Public API reads verified; private-account DPAPI/live provider execution explicitly unverified here.

Final control-center review: important token cross-host selection and cumulative-cost decrease issues fixed with regressions. Real GitHub canonical numeric pagination accepted safely. GitLab fallback uses its supported auth status --show-token command internally without exposing diagnostics.

Scope additions authorized by user: public GitHub publication with README/screenshots and 20 themes. Added fresh-machine setup/provider discovery, configuration example, template starter repo, Windows CI, Apache-2.0 license/NOTICE, documentation and five native fixture screenshots. Removed local runtime profile from tracked files. Fixed nested starter template exclusion in .gitignore.

Theme task complete: catalog/generator of 20 native palettes, reactive semantic UI colors, persistent picker with settings CAS and explicit appearance selection; tests and native dark/light inspection. Fixed alpha-border suffix discovered visually in worker timeline. Focused new-scope review identified only missing fresh-layout defaults; fixed with a test observed failing then passing. Theme settings tests cover preserving unrelated preferences and refusing malformed input.

Initial publication complete: GitHub main matches 808e62ad092218a261d55494255d86f5a31b1a6b; README, five screenshots, twenty themes and successful Windows CI verified. An archive of the committed source passed all 42 tests without relying on ignored development files. The default Windows credential vault/TLS context was inaccessible; a device login used a temporary in-memory credential without writing tokens into Git, docs, argv or credential files.

User-requested secret audit: Gitleaks 8.30.1 scanned all four published commits and reported no leaks; additional all-object inspection reviewed 117 blobs. Only dummy test credentials matched the custom scanner; no real token/key/password or local credential/database file was found. Older history contains a Windows profile path, not a credential.

New scope: English default + persistent EN/ID controls, English README. Added a pure UI catalog/date formatter, native shared-state locale selection, translated labels/forms/charts/help/statuses, and English DEMO screenshots. User-authored project/task/report text stays original. Native language switching and persistence across app reopen verified in isolated preview. Focused review caught two out-of-scope task-variable references; meaningful runtime-view tests reproduced both before fixing. Updated suite 47/47 green. Language update awaits final commit/push after checks; publication authorization continues from the user's existing request.
