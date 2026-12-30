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

## Local 0.5.0: Git, Jira, and session lifecycle

- Full Node suite: 99 tests; real Git uses temporary repositories and local bare remotes, Jira/OAuth uses HTTP fixtures, and session lifecycle uses mocked native commands. No real remote push or live agent closure was performed.
- Native mod checker passed. The optional AppData storage warning remains specific to the restricted coding context. Preview status reported no errors after fixes; inspected Changes, Jira search, API/OAuth connection forms, workflow transitions, and session archive dialog.
- Independent Git/Jira review: destination fingerprint now hashes raw remote settings privately while UI URLs remain redacted. Independent session review: abandoned archive claims can be retried after confirmed owner exit and fresh terminal inspection. Regression coverage added for both. Initial Changes loading state also has a render regression.
- Credentials are configured by the user in the app. Live DPAPI round trips, OAuth browser consent, private GitHub/GitLab pushes, and real Jira writes remain unverified here. Native state can change outside this dashboard; archive checks native idle state before the explicit close but the core does not expose an atomic compare-and-kill operation.
- All application updates remain local under the user's deferred-publication instruction.

Final scope additions: grouped icon menus, a single Add Agent form with Worker/Coordinator roles, official OpenAI provider glyph (CC0 Simple Icons), localhost browser launch, Gemini lifecycle adapter, multiple host/account profiles, optional GitLab HTTPS password, date-filtered archives, selective permanent deletion, continuous transparency slider, and Codex terminal-palette mode. Native preview rendered the new archive/deletion/slider views without errors. Deletion tests remove only temporary Git worktrees and mock native terminal deletion; no real user session or folder was deleted by these verification commands.

Important review fixes now covered: deletion content fingerprints and immediate recheck; preserved historical terminal references for later decision cleanup; exact managed-folder containment including legacy starter names; transactional restart/removal fencing; Gemini original defaults/JSONC/custom-validation handling; CAS rollback on failed theme/transparency saves; and HTTPS-only explicit account binding. The actual starter ownership mismatch was diagnosed read-only, and normal-user archive-delete-info succeeded after exact per-command Git trust was applied. No global Git trust or ownership/ACL changes were made.

Actual private Git authentication, live Jira writes/OAuth consent, Gemini model runs, and Codex prompt rendering with a live model session remain unverified. User-entered transparency settings in the tracked layout are local preferences and are excluded from the application commit.

Final native check passed under the normal desktop account using .preview/config-desktop and agent-desk-ui-preview-desktop after the coding permission context changed. Preview controls and screenshots contain DEMO data only. Full suite completed 99/99 successfully. The actual user archive was inspected read-only to verify ownership handling; its files and terminal records were not removed by the assistant.

## Latest local checks: groups, retry and macOS preparation

- Windows full suite: **109/109 passed**. Later desktop-environment and canonical temporary-directory adjustments were checked with focused environment/credential/archive tests. Native mod checker passed and the isolated desktop preview rendered the grouped toolbar, group/repository tree, provider icons and worker panel without a render error. Pointer-drag state transitions and persistent order are tested; physical drag gestures were not automated.
- Repository drag changes membership only. Group drag persists a full group-ID permutation, rejecting stale/missing/duplicate group sets; upper/lower header halves determine insertion.
- Gemini 0.74.1 package metadata on this machine identifies bundle/gemini.js. Discovery now reads package bin metadata, and Retry / Start reruns the launcher only in a verified idle shell. No model was started by verification. Google's consumer-access cutoff was confirmed in its official May 19, 2026 announcement; successful OAuth does not grant service eligibility. Antigravity is not integrated or substituted.
- Added macOS Apple Silicon release selection, native bundle/core paths, POSIX shell quoting, browser opening, short private Gemini Unix socket paths, and desktop-account Keychain-backed encrypted connections. Windows retains DPAPI. Keychain tests use a command fixture, not a real Mac Keychain; keys are passed to security through stdin, never argv. New OS requires reconfiguration, not copying the local Windows runtime/data/worktrees.
- Official macOS app 0.1.21 and core 0.1.23 archives were downloaded to ignored preview storage, SHA-256 checked and their archive paths inspected from Windows. No Mac execution was possible. Upstream currently packages the app for Apple Silicon; the installer refuses Intel Mac. Windows/macOS CI matrix is configured but unpublished and has not run for these changes.
- Renamed launcher to Agent Desk.cmd. Generated ignored Agent Desk.lnk with the native Herdr icon on Windows without launching production. macOS setup generates Agent Desk.app and also supports Agent Desk.command.
- Production runtime and real user worktrees/sessions were not stopped or deleted. The user's live config/layouts/agent-desk.json preference changes remain unstaged.

Final local gate: staged Gitleaks 8.30.1 scan found no leaks (redacted output; ignored report). The native mod checker passed again. The last focused environment/credential/archive run passed 14/14 after the macOS path-fixture adjustments.

## Antigravity provider and folder-tree editor

- Full Windows suite: 115/115 passed. New coverage exercises official install-path discovery, session arguments, the actual agent wrapper with a temporary fake CLI, blocked-to-idle queue gating, and group membership previews without modifying saved state.
- Native mod checker passed. Isolated native screenshots inspected for the group tree and four-provider agent form; both are demo fixtures. Tree source-folder collapse and EN/ID labels are covered by render tests.
- Official Antigravity documentation verified agy, --prompt-interactive, --no-server, session-local --settings and native OSC 7501 support. Saved authentication, selected models and permission rules are retained; default execution mode is session-local. No Gemini hooks are injected into Antigravity.
- The real Antigravity CLI is not installed by this work. An attempted download of its official installer script for inspection was rejected by automatic approval review ("blocked by policy"); the browser tool could not fetch the script either. README links to the official quickstart. Live Pro account login and model execution were not tested.
- Production runtime and existing Gemini workers were left in place. User layout preferences stay unstaged; no publication performed.

Group editor ordering correction: existing groups now retain the exact snapshot order used by Explorer, including the edited destination group. New unsaved groups append before Ungrouped. Membership preview uses the destination node by identity rather than assuming it is first. Focused group/tree/render suite passed 18/18; native mod checker and isolated screenshot inspection passed.

## Stuck Gemini session close and Antigravity retry diagnosis

- Read-only database/native inspection confirmed a live Gemini terminal with stale working status, a shell foreground, and no active tracked tasks. No conversation output, OAuth values or tokens were read.
- Close dialog now has an explicit unchecked stopAgent confirmation. A busy/login-blocked session can be terminated and archived only with that choice. Existing active-task/child/launch protection remains; shared-terminal aliases are rejected. Model permission prompts are never approved by this operation.
- Launch timing uses launchStartedAt (legacy fallback: created), rather than updated, so failed archive claims and status polling cannot keep resetting the launch grace interval. A living launch owner and recent launches still block termination.
- Red-green regressions reproduced the stale Gemini close failure before implementation. Full Windows suite: 120/120 passed, including recent-launch refusal and EN/ID confirmation rendering. Native mod checker and isolated close-dialog inspection passed. No production kill/archive or model run performed.
- User-installed Antigravity is now resolvable from the standard per-user location despite not being on the coding process PATH. Version 1.6.6 and launcher flags were checked with --version / --help only. No additional installer was downloaded or run.

## New project initialization and clone

- Full Windows suite: 130/130 passed. New tests use real temporary Git repositories and local bare remotes, including populated and empty clone destinations, first worker worktree creation, origin/group/account binding, missing remote default branch, refusal of existing/unsafe destinations, and credential redaction. The final backend-focused run passed 8/8 after preserving inherited global/system Git configuration paths.
- UI tests cover init/clone EN/ID labels and reject embedded URL credentials before native exec. Selected clone credentials travel only in child Git environment; tokens are never stored in remote URLs, project metadata or argv. Scratch initialization with a saved profile does not decrypt credentials or contact a server.
- Native mod check passed; inspected the isolated New Project form and added its DEMO screenshot to README. Existing-project picker is still available. No actual user project was created or cloned during checks, and no model was started. Private GitHub/GitLab and interactive SSH connectivity still need the user-configured account.
- New folders are created exclusively under an existing selected base folder. Existing destinations are refused, and partial failures retain the new folder with an explicit recovery path instead of recursive cleanup. Bootstrap author identity uses configured Git values with local fallback and an unsigned first commit. Remote creation/push is outside this command.

## Group-first agent creation

- Full Windows suite: 135/135 passed. New tests cover Explorer order/counts, case-insensitive group and scoped project/path searches, legacy Ungrouped membership, contextual sidebar preselection, group switches, and deleted/moved projects invalidating selection. EN/ID render tests confirm unrelated groups/projects stay out of scoped results.
- Native mod checker passed. Inspected isolated native group-selection, project-selection, selected-provider/role/name, and existing Assign a task dialogs. Added demo screenshots to README; no real model/session was started.
- Global agent forms no longer preselect the first repository. Provider configuration appears after a valid project choice; submit rechecks the current snapshot and does not run for a missing or changing group/project selection. Search state remains local to the dialog and does not alter saved grouping.
# Workspace profiles, agent tabs, and Explorer selection — 2026-12-31

- Windows test suite: **145/145 passed**. Profile tests use temporary repositories and databases, with native launches mocked. They cover portable allowlists, credential/path exclusion, profile-specific CLI databases, matching repository remapping, paused imports, saved-commit worktree restoration, and explicit fallback when a commit is missing.
- Native view tests cover English/Indonesian profile forms, focused-worker lookup, revealing only the selected repository, pinned tab ordering, closing/reopening without archiving, and filtering archived sessions. Existing drag, queue, source-control, Jira, and session lifecycle checks remain green.
- The native mod checker passed. Isolated native preview screenshots were inspected for multiple provider tabs, pin state, one expanded repository, and profile creation/switch controls. Published screenshots contain demo fixtures only.
- No production session was stopped or launched, no real Git/Jira account mutation was performed, and no changes were pushed. End-to-end multi-window switching with live models and transferring between real Windows/macOS laptops remain unverified. macOS behavior still needs hardware validation.
- Profile export transfers application records and public handoff context, not source code, private CLI chats, native terminal scrollback, or provider authentication. Source commits must be available locally before restoring the original session revision. Imports never resume queued work or pending approvals automatically.

## Coordinator teams, submission recovery, and language audit — 2026-12-31

- Full Windows suite: **158/158 passed**. Regression tests first reproduced the incorrect running status after `started:false`, then verified pending delivery, one guarded key attempt, no second paste, and refusal to key into edited drafts, blocked providers, shells, or already-started turns.
- A model-free raw-input fixture in the isolated native core reproduced a stalled composer. The native send returned `started:false`; the exact composer matched, and a separate Right/Enter sequence changed the fixture to working. This verifies the transport path, not a live Codex model session. The first fixture attempt used an unsupported OSC status format; correcting it to Herdr's key/value format produced the expected native result. Production input was never sent.
- Team tests cover explicit ownership, resolved-proposal relationship recovery, same-group coordinator assignment, queued messages, sender binding, reply references, one-time delivery, stalled-message recovery, archived recipients, and uncertain outcomes without replay. Profile tests preserve public messages/team links and interrupt imported pending deliveries.
- Native mod checking passed. Demo screenshots were inspected for nested coordinator/worker cards, filled status badges, public message history, and English/Indonesian assignment controls. An audit of marked interface labels found and corrected missing standalone SAVE/COORDINATOR translations. User-defined names and public model reports are preserved.
- Live multi-provider conversations and all Codex input variations remain unverified. Composer ambiguity retains Submit pending for inspection. Existing tasks whose earlier delivery outcome is unknown are never automatically replayed. macOS native behavior still requires a real device check.

## Provider metadata, optional delegation, and custom answers - 2026-12-31

- Full Windows suite: **169/169 passed**. Tests cover current versus cumulative Codex context, weekly-only limits, absent values, exact worktree binding, partial JSONL records, allowlisted Gemini IPC, missing cost fields, and omission of delegation authority from imported profiles.
- A read-only inspection of local Codex records, collected into an isolated temporary database, populated model/context/limit metadata for two existing sessions. No model turn, credential lookup, or production input was sent. Claude, Antigravity and Gemini adapters were verified with fixtures; their full live model flows and native macOS behavior remain unverified.
- Auto-delegate tests cover opt-in sender identity, same-group scope, manual questions, explicit processing of older pending proposals, and no replay. Verification did not enable the setting or approve real user proposals.
- Custom question answers preserve multiline text and history without allowing arbitrary task approvals. Native preview exposed a render-time TextareaState lifecycle error; state creation moved to initialization/data events and the view host gained a render-phase guard. Narrow native preview now shows wrapped choices and the custom answer field.
- Native mod checking passed and demo screenshots were inspected. The existing modified layout file was preserved outside the feature commit. No changes were pushed.

## Board Cost / Quota connection and compact layout - 2026-12-31

- Full Windows suite 173/173 passed; the focused data/view run passed 27/27 after the final layout adjustment. Tests cover selected-session precedence, newest-session fallback, real zero limits, expiry, malformed readings, context versus quota separation, and tracked Claude cost after baseline subtraction. EN/ID rendering checks cover both highlighted values and honest missing cost.
- The native mod checker passed. Isolated screenshots confirm all four board metric cards use the same compact height, with USD/quota values above provider/window and reset information. No real account calls or model input were sent. A read-only check confirmed quota metadata exists for current local sessions.
- The prior board card was a literal placeholder. The new card reads existing provider metadata and usage records, identifies a single quota source, and never averages account limits or invents dollar spend. The user modified layout file remains unstaged; no push was performed.


Latest local additions: clickable Needs response card and response popup, explicit native dialog keys guarded by screen version/provider state, and profile-local Codex permission defaults. Exact Codex conversation IDs are checkpointed from matching worktree metadata. Startup restores coordinators; user-requested Resume team continues disconnected tasks with existing IDs. New-boot detection, repeat recovery, live sessions, missing IDs/worktrees and user-stopped/completed tasks are covered by isolated fixtures. Full suite: 183/183 passed. A further 9 metadata/recovery checks passed after strengthening the session-ID checkpoint assertion. Four current Codex session IDs were checkpointed without native actions; Full Access was selected at the owner request. Native popup screenshots use demo data. No real reboot, model call, production key press, session termination or repository push was used for verification. Embedded browser work was deferred by the user.

Dialog polish: replaced 21 footer dismiss/cancel controls with a shared upper-right close icon across Agent Desk dialogs and popups. Full-screen views use the same icon in their header; save/delete/archive actions remain separate. Native archive, settings popup, deletion and agent-form previews were inspected. Agent form and nested project/group results reserve a scrollbar gutter. All mod syntax checks, native mod checking and 25 UI rendering checks passed. No production session or user layout was changed for verification.
