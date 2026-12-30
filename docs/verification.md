# Verification — 2026-12-30

Verified in this coding session:

- Official Windows app 0.1.21 and core 0.1.23 archives match their release manifest SHA-256 checksums.
- Core starts in isolated session `agent-desk`; app opens with workspace-local configuration and state.
- Native `herdr-app check` passes for personal `desk` mod. App `status` reports layout `agent-desk` and no errors. Dashboard and worker creation dialog screenshots inspected.
- Unit/integration tests use real SQLite databases and disposable Git repositories. Tests cover persistence, once-only decisions, worktree isolation with Windows paths/spaces/shell characters, proposal approval/rejection, delivery failure, queue waiting for a verified provider, refusing messages to shells, concurrent-task exclusion, restart guards, and Windows profile selection.
- Regression suite: **19 tests passed** after the first launcher error report. Includes the actual object-shaped hc get status and known Node wrapper, both scalar and object status normalization, first-reopen fail-closed checks, preserving an agent paused on a task permission, cancellation with an offline core, preventing cancellation from being overwritten by delayed send completion, cross-connection SQLite task claiming/two-task limit, and friendly handling of an inaccessible Windows runtime pipe. A fresh independent review identified the cancellation/reopen issues; they were fixed and verified with regression tests.
- Actual worker launch creates unique branches/worktrees and native Herdr spaces/tabs. Claude launches and reaches its native trust dialog; it has not been approved automatically.
- Codex existing ChatGPT login is detected via read-only login status. Starting an interactive session from this coding environment fails because writes to the user's existing Codex databases outside the writable workspace are denied. The CLI's generic “database appears damaged” message is not evidence of database corruption: the observed underlying error is inability to open the database in this restricted session. User data was not repaired, reset, or copied.
- Native mod check reports that gpui-shell's optional storage directory under AppData cannot be created in this restricted environment. The personal mod persists through Herdr shared state and SQLite under the workspace and does not depend on that storage.

Not verified here:

- Live model response, resume, coding edits, and provider command permission handling end-to-end for both providers. These require running the supplied launcher from the user's normal Windows session, completing native trust/login, and testing on the starter repo. No fixture output is presented as a real model run.
- GitHub/GitLab issue/PR sync and provider billing/quota APIs are outside this version.

First launcher report: a normal desktop process could not access the named pipe owned by the original coding-session core. A desktop launcher cannot gracefully stop a core whose pipe is inaccessible. The original test runtime must be stopped from its owning coding session before the normal Windows launcher starts it. No pipe ACL changes or privilege elevation are needed. The launcher now reports a readable error if it encounters a core owned by a different session.

The first normal Windows launch recreates only the test core session so its holders inherit the normal user context; then it starts the saved idle worker sessions. Native provider trust/login prompts remain for the user. Queued tasks are never sent to an idle shell or a provider blocked at a trust/permission screen.
