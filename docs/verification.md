# Verification — 2026-12-30

Verified in this coding session:

- Official Windows app 0.1.21 and core 0.1.23 archives match their release manifest SHA-256 checksums.
- Core starts in isolated session `agent-desk`; app opens with workspace-local configuration and state.
- Native `herdr-app check` passes for personal `desk` mod. App `status` reports layout `agent-desk` and no errors. Dashboard and worker creation dialog screenshots inspected.
- Unit/integration tests use real SQLite databases and disposable Git repositories. Tests cover persistence, once-only decisions, worktree isolation with Windows paths/spaces/shell characters, proposal approval/rejection, delivery failure, queue waiting for a verified provider, refusing messages to shells, concurrent-task exclusion, restart guards, and Windows profile selection.
- Original launcher regression suite: **19 tests passed**, subsequently expanded as recorded below. Includes the actual object-shaped hc get status and known Node wrapper, both scalar and object status normalization, first-reopen fail-closed checks, preserving an agent paused on a task permission, cancellation with an offline core, preventing cancellation from being overwritten by delayed send completion, cross-connection SQLite task claiming/two-task limit, and friendly handling of an inaccessible Windows runtime pipe.
- Actual worker launch creates unique branches/worktrees and native Herdr spaces/tabs. Claude launches and reaches its native trust dialog; it has not been approved automatically.
- Codex existing ChatGPT login is detected via read-only login status. Starting an interactive session from this coding environment fails because writes to the user's existing Codex databases outside the writable workspace are denied. The CLI's generic “database appears damaged” message is not evidence of database corruption: the observed underlying error is inability to open the database in this restricted session. User data was not repaired, reset, or copied.
- Native mod check reports that gpui-shell's optional storage directory under AppData cannot be created in this restricted environment. The personal mod persists through Herdr shared state and SQLite under the workspace and does not depend on that storage.

Not verified here:

- Live model response, resume, coding edits, and provider command permission handling end-to-end for both providers. These require running the supplied launcher from the user's normal Windows session, completing native trust/login, and testing on the starter repo. No fixture output is presented as a real model run.
- Private-repo account connections and DPAPI encryption/decryption under the normal desktop Windows account. The restricted session cannot exercise CurrentUser DPAPI successfully. Credential persistence tests inject a deterministic protector and do not prove desktop DPAPI integration.

First launcher report: a normal desktop process could not access the named pipe owned by the original coding-session core. A desktop launcher cannot gracefully stop a core whose pipe is inaccessible. The original test runtime must be stopped from its owning coding session before the normal Windows launcher starts it. No pipe ACL changes or privilege elevation are needed. The launcher now reports a readable error if it encounters a core owned by a different session.

The first normal Windows launch recreates only the test core session so its holders inherit the normal user context; then it starts the saved idle worker sessions. Native provider trust/login prompts remain for the user. Queued tasks are never sent to an idle shell or a provider blocked at a trust/permission screen.

## Control Center and themes — final verification

- Full suite expanded to **42 tests**: real SQLite/Git fixture integration plus events, task stages, completion reporting, date windows, cumulative usage, provider remotes, auth host binding, safe pagination, stale cache, setup/provider discovery, and 20 palettes/settings persistence.
- Public read-only API smoke checks succeeded against `herdrdev/herdr-app` on GitHub (100 PRs / 39 issues with bounded pagination) and `gitlab-org/cli` on GitLab (100 MRs / 100 issues, marked partial). No account token was needed or printed.
- Native mod checker passed. Optional AppData storage warnings are caused by the restricted coding context. UI source uses supported native views; no browser/web rendering substitution.
- Separate `.preview` app home and `agent-desk-ui-preview` core session used for native UI checks. Inbox, PR, Issue, Kanban, new-task and connection dialogs, summary, and worker detail/history were inspected. Screenshots in README contain clearly identified fixtures; no actual model work or real cost is claimed.
- Twenty native JSON themes generated and checked. Native Ocean dark switching and Paper light switching observed; Paper application wrote appearance=light and theme_light=agent-desk-paper while preserving other settings. Switching back to Charcoal Lime observed. Theme picker calls the same CAS settings-save helper tested through the isolated native driver. Production runtime was not started.
- Native inspection found a timeline color suffix appended to an already alpha-bearing border; removed the extra suffix and recaptured worker history after the fix.
- Independent final control-center review found host-bound token selection and cost high-water issues; both fixed with regression coverage. A focused review of new installer/theme scope found missing fresh-install layout selection; fixed with a regression proving initial defaults and preservation of existing user preferences. No further Critical/Important findings reported.
- Installer `--check` reports existing local runtime/profile ready. Fresh installer archive integrity/path handling and defaults are tested; a full new-machine download/install and live model run remain unverified. Installer fetches latest official releases; tested native versions are app 0.1.21/core 0.1.23.

Summary API-equivalent Claude cost is derived only from observed positive cumulative deltas after a baseline. It is not a subscription bill. Codex dollar cost and remaining provider quota are not synthesized. Historical activity that was never recorded is unavailable.

## Publication, secret audit, and language update

- Initial publication verified on GitHub main at 808e62ad092218a261d55494255d86f5a31b1a6b, with README, five screenshots, twenty palettes, and successful Windows CI. A Git archive of the committed source also passed all 42 tests, independently of ignored local runtime files.
- Secret audit on the initial four-commit history: Gitleaks v8.30.1 scanned approximately 268 KB and reported no leaks. Its official archive SHA-256 was checked before use. An additional all-object audit covered 117 blobs and found no sensitive credential/database paths; its only signature match was a deliberately fake credential URL in a test. Test token literals were inspected as fixtures. No push credential was persisted or committed. An older Windows profile path remains in history; it is not a credential.
- English is the default interface language, with only en/id selections. Native EN/ID switching was visually inspected for summary, task board, forms, themes, and worker labels. Locale id persisted across a real close/reopen of the isolated preview application, and the reopened interface displayed Indonesian controls while preserving English fixture reports.
- Translation/date tests and runtime screen regressions extend the suite to **47 tests**. A minimal fluent-element host executes the real form and Kanban functions with existing tasks in both languages, including project/search filters and user names that happen to match interface labels. This complements, rather than replaces, native screenshots.
- Focused language review identified incorrect task references outside summary scope. Both locations were fixed with regressions observed failing first, then passing. Inbox count and timeline answer labels were completed. README and screenshots were refreshed in English with DEMO data.

## Named sidebar groups

- Optional SQLite groups table adds named sidebar organization without changing repository paths, worker project IDs, worktrees, or execution. Existing and orphaned project memberships remain visible under Ungrouped; old installations need no manual migration.
- Real SQLite tests cover group creation and reopening, case-insensitive duplicate names, atomic rename/member changes, transfers, invalid inputs, explicit ungrouping, and removal preserving projects/workers/tasks. Runtime-view tests cover groups, collapse state, legacy data, and both dialog languages. Full suite: **52 tests**.
- Native isolated preview inspected Airpay (Demo) containing adminpanel-be and auth-service with separate workers, the group editor in English/Indonesian, repository group picker, and collapsed state. Collapse state survived a real preview window close/reopen. App checker passed; production core was not started or reset.
- Focused independent review reported no Critical/Important findings. Seven focused backend/native-view tests passed in review. Demo screenshots remain clearly labeled and contain no real model execution or account data.
