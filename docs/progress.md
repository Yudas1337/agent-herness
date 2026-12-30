# Herdr implementation ledger

Scope: docs/implementation.md. The user selected both Claude Code and Codex, approved implementation, then pivoted to the actual Herdr base and asked to begin work. The standalone React/SDK plan was replaced by native Herdr customization.

Completed: portable verified official releases, local app/core state, native layout/mod, project selection and worker dialogs, worktrees, coordinator proposal flow, SQLite tasks/decisions, durable queue, monitor, native worker wrappers, Windows launcher, help and usage documentation.

Ruling: Use a portable workspace-local installation instead of the official installer's AppData/registry changes — writable workspace constraint; cost: launch from the supplied .cmd rather than Start menu.
Ruling: Workflow decisions belong to dashboard; native provider command/trust permissions remain in the provider terminal — preserve native permission semantics; cost: not every approval can be answered directly on the board.
Ruling: Do not approve native trust or copy credentials to work around restricted-session provider failures — normal Windows launcher handles user-owned credentials; cost: actual live model work cannot be certified in this session.

Final independent review performed read-only by herdr_review under executing-plans. Important findings: cancellation could fail offline/resurrect in-flight sends; first-reopen guard ignored object-shaped working statuses. Both fixed with regression tests observed failing before changes, then green suite. Real native probe also exposed wrapped-node foreground and object status shape; adapter normalization now uses the observed protocol and contract fixture tests.

Review fix pass: cancel persistently before native interrupt; keep cancellation after outstanding delivery and issue a second best-effort interrupt; expose offline cancellation; guard resets on both real native status and durable active tasks; fail closed when inspection cannot be read.

No deferred minor findings. Reviewer declined live model/permission/restart/overlay verification because native mutations were excluded from the read-only assignment. Ruling: author verified native status, dashboard and worker/help dialogs by APIs/screenshots; live model and first normal-Windows restart stay explicitly unverified because of the environment restriction. Cost: user must complete native startup/login and run an initial task after launching outside this coding session.

Final checks and exact counts are recorded in docs/verification.md. No push or publication performed.

First Windows launch correction: user reported named-pipe Access denied because the test core was still owned by the restricted coding session. Confirmed that this session could access it while the desktop launcher could not. Verified no active model tasks, only initial Claude folder-trust and an idle PowerShell; closed the test window and stopped its isolated core from the original owning session. Native stop acknowledged {stopped:true}; tracked test processes were absent afterward. Do not start the native core from the coding session again before the user retries the normal launcher. Added friendly launch-error handling and a regression test; full suite 19/19 passed. Actual normal-user launch still needs user verification.
