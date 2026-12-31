# Agent Herness

**One native workspace for directing Claude Code, Codex, Antigravity CLI, and Gemini CLI.**

[![Tests](https://github.com/Yudas1337/agent-herness/actions/workflows/ci.yml/badge.svg)](https://github.com/Yudas1337/agent-herness/actions/workflows/ci.yml)
![Windows x64](https://img.shields.io/badge/platform-Windows_x64-0078D4)
![macOS Apple Silicon](https://img.shields.io/badge/platform-macOS_Apple_Silicon-555555)
![Node 24+](https://img.shields.io/badge/Node.js-24%2B-43853D)
[![Apache 2.0](https://img.shields.io/badge/license-Apache_2.0-blue)](LICENSE)

A local control center built on [Herdr](https://herdr.dev/): projects and workers on the left, agent terminals in the middle, and a board or worker details on the right. The interface uses native Herdr JavaScript mods; the backend uses Node.js and SQLite with no additional npm dependencies.

![Activity summary in Charcoal Lime](docs/screenshots/summary.png)

*All README screenshots show the native application with clearly labeled **DEMO** fixtures. Numbers, repositories, tasks, and reports are layout examples, not real model work or actual bills.*

## Features

| Menu | What it does |
| --- | --- |
| **Inbox** | Review coordinator proposals, answer questions, and browse decision history. |
| **PR / MR** | Read GitHub pull requests and GitLab merge requests; search, filter, open in your browser, or create a local task. |
| **Issue** | Read issues from both providers, including configured enterprise hosts. |
| **Kanban** | Backlog → Ready → In progress → Review → Done, with task scope, priority, category, and assignment. |
| **Summary** | 7/14/30-day charts for tasks, worker sessions, inbox activity, categories, status changes, and available cost metadata. |
| **Files / Changes** | Native file browser, diff, per-file stage/unstage, staged-only commit, fetch, and non-force push for a selected repository/worktree. |
| **Jira** | Jira Cloud connections, JQL search/import, linked-ticket auto-sync, and explicit workflow transitions from Kanban. |
| **Worker** | Summary, Details, and History: public reports, branch, HEAD, Git changes, tasks, and recorded events. |
| **Themes** | 20 light/dark palettes for the dashboard and terminal, saved between sessions. |
| **EN / ID** | English by default, with a persistent Bahasa Indonesia option. |
| **Sidebar groups** | Organize repositories under names such as Airpay, with collapsible groups and each repository's own workers. |
| **Grouped toolbar** | Work, Code, and Integrations menus with vector icons; Appearance and Settings open compact popups. |
| **Browser** | Save a localhost preview URL per project and open it in your system browser. |
| **API Client** | Send HTTP requests in the resizable right panel beside your terminal, inspect responses, and save requests and local/dev environments per project or group. |
| **Account profiles** | Multiple GitHub/GitLab credentials on the same host, bound separately to each repository. |
| **Workspace profiles** | Separate local workspaces with profile switching and portable JSON export/import for projects and saved session records. |
| **Agent tabs** | Open several agent sessions across repositories, pin favorites to the left, and close/reopen tabs without archiving sessions. Explorer expands the selected agent's repository. |
| **Agent teams** | Assign workers to coordinators in their sidebar group, view nested teams, and queue public messages between coordinators across providers. |
| **Provider status** | Model, effort, context usage, available account limits, and reset times displayed from local provider metadata without slash commands. |
| **Auto-delegate** | Opt in per coordinator to process same-group worker proposals automatically; review existing pending proposals in one batch. |

Each worker gets a **separate Git worktree**. Coordinator proposals wait for your decision by default; Auto-delegate is an optional per-coordinator setting. A durable SQLite queue waits until the provider is ready. At most two tracked tasks run simultaneously. Provider login, folder trust, and tool permissions remain in the provider's terminal.

## Quick start

Requirements: **Windows x64** or **macOS Apple Silicon**, **Node.js 24+**, **Git**, and at least one supported agent CLI installed and authenticated from your normal desktop terminal.

```powershell
git clone https://github.com/Yudas1337/agent-herness.git
cd agent-herness
node scripts/install.mjs
npm start
```

After setup on Windows, open **Agent Desk.lnk** for the launcher with an icon, or **Agent Desk.cmd**. Use the desktop account that owns your provider login.

On **macOS Apple Silicon**, run the same setup commands in Terminal. Setup creates **Agent Desk.app** with the upstream Herdr icon; **Agent Desk.command** and `npm start` are alternatives. Node must remain installed at its setup location; rerun setup after moving Node. Use a fresh clone and reinstall the runtime on each OS; do not copy runtime binaries, local databases, worktrees or encrypted credentials from Windows. Re-add repositories and re-enter credentials on the Mac.

The upstream packaged app supports Apple Silicon; Intel Mac builds require an upstream source build and are outside this installer. Mac runtime archive checksums and archive layout were inspected on Windows. Native Mac launch, Keychain prompts, blur and live provider behavior still require a real Mac check. CI is configured for Windows and macOS, but these local changes have not been pushed.

Setup downloads official Herdr app/core binaries, verifies their SHA-256 against official release manifests, creates local configuration, and prepares a starter control-room repository. Setup does not start a model. Binaries, local data, worktrees, and credentials are excluded from Git. Check runtime file readiness with `node scripts/install.mjs --check`.

1. Open **+ → Project** to create a project from scratch or clone a repository. Choose **Open existing project** to add a local Git repository with at least one commit.
2. Open **+ → Agent**, choose a sidebar group, then select a project within it. Search groups or project names/paths as needed. Next choose Claude, Codex, Antigravity CLI, or Gemini CLI and the Worker/Coordinator role. Opening the project's `+` button in Explorer preselects its group and project.
3. Read and answer trust/login prompts directly in the provider terminal.
4. Enter work in the terminal, or create a **Kanban** task, choose **Select worker & run**, and assign a worker.
5. Select a worker to inspect its progress, Git details, and history. Review proposals in **Inbox**.

Example coordinator request:

> Propose a Claude backend worker and a Codex frontend worker for this project. Explain their scopes and wait for my decision in Inbox.

Worktrees start from HEAD; uncommitted local changes are excluded. Moving a card updates its tracker stage; **Run** queues execution. Direct terminal conversations follow the provider's behavior and are outside the dashboard's two-task queue limit.

## Workspace profiles and moving to another laptop

Click the current profile name beside **Agent Desk**, or open **Settings → Workspace profiles**. Create several named profiles and switch between them. Each profile has its own database, groups, sessions, worktrees, integrations, and UI preferences. Switching opens the selected workspace and closes the previous window after the new window is ready; agents in the previous profile keep running.

To move a workspace:

1. Commit and push the source changes you want available on the other laptop.
2. Open **Export / Import → Export to folder…** to save a portable JSON file.
3. Install Agent Desk on the new laptop and import that file under a new profile name. Optionally choose a base folder containing existing clones. Matching folder names and origin repositories reconnect automatically.
4. Switch to the imported profile. Under **Projects**, connect existing repository folders or clone the saved Git URLs into your chosen base folder. Configure Git account credentials on this device when needed.
5. Open an imported active session and choose **Restore session**. It creates a new local worktree at the saved commit and starts a new provider session with the saved public handoff. If the commit is unavailable, fetch its branch first or explicitly choose **Use the current project HEAD**.

Exports include groups, project remotes, active/archived session records, public reports, tasks, decision history, recorded events, observed usage metadata, and language/theme choices. They exclude source files, uncommitted changes, device paths, native terminal scrollback, private provider conversations, credentials, and provider login tokens. Public reports and task text may contain information you entered; handle the export as a private workspace document. Imported queued/running tasks return to the backlog and pending decisions are interrupted; importing never replays them.

Profiles are local workspaces, separate from Git credential account profiles. Authenticate agent CLIs on each device. Switching profiles does not switch the CLI's own provider account. No cloud account or synchronization service is required.

![Workspace profiles with demo data](docs/screenshots/workspace-profiles.png)

## Agent tabs and Explorer

Click an agent in Explorer to open its tab. Tabs collect sessions from different repositories and providers in one strip. Click **◇** to pin a tab to the left (**◆**), or **×** to remove it from the strip; the agent keeps running and its Explorer entry remains available. **Close & archive** is the separate session lifecycle action. The **+** in the tab strip opens Add Agent.

Selecting an agent expands its containing group and repository. Other repositories stay collapsed; click a repository header to open or close it manually. Tab and pin choices are saved locally within the workspace.

![Pinned agent tabs and selected repository in Explorer](docs/screenshots/worker-tabs.png)

## Teams and coordinator messages

Choose a coordinator when creating a worker, or select an existing worker and open **Assign coordinator**. The picker lists coordinators whose repositories belong to the same sidebar group. Approved coordinator proposals retain the proposing coordinator as the worker's parent. Existing sessions can recover that relationship from unambiguous resolved proposal history; otherwise assign it explicitly.

Explorer nests workers below their coordinator when both belong to the same repository. Workers assigned across repositories in one group stay under their own repository and show the coordinator's name. Team branches collapse independently and reopen when you select a child session.

Status badges use filled colors: **green** for Working, **cyan** for Idle, **lime** for Done, **orange** for decisions or pending submission, **red** for errors, and **gray** for Offline. Colors follow the selected palette.

![Nested teams and filled status badges](docs/screenshots/nested-workers.png)

Open **Message coordinator** on a coordinator card or details panel to choose another coordinator and queue public context. The recipient may use a different provider or project group. Delivery waits until the recipient is idle and logged in. Workers can report to their own assigned coordinator; tracked task completion also queues a public result for that coordinator.

Agents can use their App CLI with a JSON file:

```json
{
  "from": "sender-worker-id",
  "to": "recipient-coordinator-id",
  "text": "Please review the public API contract and report any compatibility issues."
}
```

Run `node scripts/desk.mjs message @message.json` from the installation folder, using the profile-specific App CLI shown in the agent's instructions. A replying coordinator may include `replyTo` with the original message ID. Messages are reference context, not user authorization to start tasks, push, merge, or deploy. They do not transfer private CLI conversations. Agents are instructed to reply only when useful and avoid acknowledgement loops.

### Automatic task submission

Task delivery sends a short task reference; the worker reads the full scope through `task-info`. This avoids large multiline pastes in the composer. The dashboard checks Herdr's submission result: a stalled send becomes **Submit pending**, rather than incorrectly appearing as a running task.

When the recipient remains a recognized idle provider on the same turn and its visible composer exactly matches that task reference, the monitor can make one guarded key attempt to complete submission. Codex receives a Right boundary key before Enter. Text is never pasted again automatically. An edited, hidden, ambiguous, or permission-blocked composer stays pending for inspection. Uncertain outcomes are not retried. This addresses a reported [Windows Codex input issue](https://github.com/herdrdev/herdr-core/issues/661); real provider sessions may still require inspection when terminal state cannot be established. Existing tasks with an unknown earlier delivery outcome are not automatically resubmitted.

## Live provider status

Select an agent to see **Session status** at the top of its Summary or Details panel. Model/context summaries also appear on agent cards when available. No `/status`, `/usage`, model request, or account-token lookup is sent to the provider.

| Provider | Metadata source and availability |
| --- | --- |
| **Codex** | Local session metadata matched to the exact worker worktree: model, effort, context tokens/window, and reported rate-limit windows. Existing sessions can populate on the next monitor refresh. |
| **Claude Code** | The session's [status-line JSON](https://code.claude.com/docs/en/statusline): model, context, and 5-hour/weekly limits when reported. Cost metadata is handled independently. |
| **Antigravity CLI** | Session-local [status-line metadata](https://antigravity.google/docs/cli/statusline/): model/effort, context, and available quota buckets. The built-in status line stays visible. |
| **Gemini CLI** | Existing lifecycle hooks provide the model and allowlisted token statistics from the matching session record. No capacity or quota percentage is invented when unavailable. |

Older Gemini/Antigravity sessions need reopening through Agent Desk to install the metadata observer; do that when the session is safe to close. Provider policies, saved authentication, models, and tool permissions remain in place. Unknown fields show as unavailable. Values are last-reported snapshots, and an expired limit waits for fresh metadata instead of resetting itself to 100%.

Context percentages follow each CLI's convention. Codex discounts its 12,000-token baseline when calculating the user-controllable percentage; the token counts shown alongside remain unmodified. This can differ from simple used-tokens/window division. These readings are not billing estimates. Only model/token/quota fields are copied into Agent Desk; raw conversations, thoughts, email addresses, credentials, and transcript contents are excluded from its metric records. Metric caches are local and excluded from portable profiles.

![Provider model, context and weekly limit using demo metadata](docs/screenshots/provider-status.png)

The board's **Cost / Quota** card highlights observed Claude API-equivalent cost and remaining quota side by side, at the same height as the other three metric cards. Cost covers tracked Claude sessions after subtracting their initial observation baselines; it is not a subscription bill. When dollar cost is unavailable, its amount is hidden and the card shows only the remaining quota. Quota follows the selected session, or the newest valid session when the selected one has no reported limit. Its tightest valid window is shown without adding or averaging quotas across sessions. Provider/window and reset time appear below; click the card to open the source session's details. Expired limits wait for an update rather than resetting themselves to 100%.

![Compact Cost / Quota card with demo metadata](docs/screenshots/board-resources.png)

## Auto-delegate and custom decisions

Click **Auto-delegate: OFF** on a coordinator card or details panel. Choose **Auto-delegate**, then **Save**. Future proposals from that coordinator can create workers and queue tasks within its sidebar group without an approval click. User questions, native provider permissions, and push/merge/deploy authorization keep their existing behavior. The coordinator receives a public notice of the mode change.

Existing pending worker proposals stay pending until you explicitly choose **Save & process pending proposals** or **Process pending proposals**. A batch handles up to 20 eligible proposals once; completed or failed decisions are never replayed. Unsupported proposals, different groups, or workers belonging to another coordinator still need review. Auto-delegate settings do not travel through profile export/import.

Decision cards wrap long answer choices to the panel width and grow with their content. For a question whose suggested options do not fit, use **Or write your own answer** and **Send answer**. Custom answers support multiline text, are stored in history, and are sent as public context to the requesting agent. Task approval cards retain their Approve/Reject controls.

![Native question-card preview at a narrow width, with a custom answer field](docs/screenshots/custom-answer.png)

## Create or clone a project

Open **+ → Project** and choose a mode:

- **From scratch** creates a new folder, initializes Git on `main`, writes a README, and creates an initial local commit so workers can start immediately. The repository URL is optional; if supplied, it becomes `origin` without contacting the server.
- **Clone repository** requires an HTTPS or SSH Git URL and keeps the remote history. A genuinely empty remote gets a README and its first local commit. A populated remote with an invalid default branch reports an error instead of inventing unrelated history.

Enter the **project/folder name** and select the **base folder**. The new folder is created directly beneath it; the destination is shown before creation. You can select an existing sidebar group and a saved Git account profile for an HTTPS URL. SSH uses your existing SSH configuration. Tokens and passwords belong in account profiles rather than URLs.

Existing destination folders are never overwritten. If setup fails after creating a folder, it is retained for inspection/recovery and its path is shown. Creating a project does not start an agent, push code, or create a hosted repository on GitHub/GitLab. Create the hosted repository separately if you want a remote, then supply its Git URL.

The bootstrap commit uses your configured Git author identity where available, with an Agent Desk local identity as fallback. It is unsigned; future commits use your normal Git settings. After creation, select **+ Agent** under the project to start coding.

![Create a new project from scratch in the native app](docs/screenshots/new-project.png)

## Group repositories in the sidebar

The **Create an agent** form uses the same group order as Explorer. Choose a group first, then search its projects in a bounded, scrollable list. **Change group** returns to group selection; picking another group clears the previous project. Legacy repositories appear under **Ungrouped**. Provider, role, and name fields appear after a valid project is selected, and **Start session** stays inactive until then.

![Group selection and search when creating an agent](docs/screenshots/agent-groups.png)

![Project search scoped to the selected group](docs/screenshots/agent-projects.png)

Keep adding Git repositories through **+ Project**, then organize them under a
name such as **Airpay**:

```text
Airpay
├── adminpanel-be
│   └── Backend worker
└── auth-service
    └── Auth worker
```

1. Click **+ Group** in Explorer, enter a name, select repositories, and **Save group**.
2. Click the group arrow to collapse/expand it; the choice is saved between sessions.
3. Use **⋯** on a group to rename it or change its members. The editor shows collapsible folder groups and indented repository children. Selected repositories preview under the destination folder; uncheck a destination member to leave it ungrouped. Changes are applied only with **Save group**.
4. Use **⋯** beside a repository to move it to another group or choose **Ungrouped**.

You can also drag a repository name onto a group header, including a collapsed
group. The destination highlights during the drag. Drop onto **Ungrouped** to
remove membership. These gestures update the same persistent grouping metadata;
they do not move folders, export file paths, or interrupt agent sessions.

![Airpay sidebar group with separate repository workers](docs/screenshots/groups.png)

Groups organize the sidebar. Repository locations, worktrees, worker assignments,
and task execution stay the same. A repository belongs to one group at a time;
selecting one from another group moves its membership. **Remove group** only
ungroups its repositories and preserves their workers and tasks. Existing
projects remain available without creating a group, and repositories are still
added individually rather than discovered by scanning a root folder.

## Dark and light mode

Open the palette icon (**Appearance**) in the top bar and select **Dark** or **Light**. Each mode restores its last selected palette; first use defaults to Charcoal Lime or Paper. **All themes** opens the 20-palette picker.

**Appearance → Transparency** provides a draggable 0–40% slider, with an optional native window blur. The value updates while dragging and saves when released. Preferences persist, and transparent colors follow the chosen light/dark palette. Blur depends on the operating system and desktop configuration. **Opaque** restores the original managed layout colors without replacing pane sizes or unrelated preferences.

**Codex: Follow terminal colors** uses Codex's ANSI-16 rendering path for new sessions, so its prompt can inherit the terminal palette rather than retaining an RGB fill after a light/dark change. **Native colors** restores provider defaults. Existing sessions need reopening; the dashboard does not interrupt an active conversation. Codex's `/theme` controls syntax highlighting rather than all composer colors. See the [upstream composer issue](https://github.com/openai/codex/issues/51640).

![Grouped toolbar and provider icons using demo sessions](docs/screenshots/toolbar.png)

## Browser preview

Start your project's dev server in its terminal, then open **Browser**. Select the repository, enter a URL such as `http://localhost:5173`, and **Open preview**. The URL is saved per repository. Supported hosts are localhost, 127.0.0.1, and ::1 over HTTP(S). This opens your system browser; it does not embed a browser or automatically install dependencies and run a server.

![Native transparency slider with demo data](docs/screenshots/transparency-slider.png)

## API Client in the right split

Click **API** in the toolbar (or choose **Agent Desk: API Client** in the palette). The resizable right panel opens beside the terminal; drag its divider to give either side more room. The close icon returns to session details. Selecting another agent keeps the API panel open.

Choose a project or group with **Change**. Each has its own saved requests and environments. Enter a URL, choose an HTTP method, and use the **Params**, **Headers**, **Body**, and **Auth** tabs to configure the request. Params and headers use editable **Key / Value / Description** tables: check rows to send them, uncheck to keep them without sending, and add or remove rows as needed. Typing in the last row adds another blank row. Repeated keys retain their separate values; descriptions are saved but never transmitted. Older saved JSON-object headers and params open automatically as table rows. Body supports JSON, plain text, and a JSON object converted to URL-encoded form data. Auth supports None, Bearer and Basic. Click **Send request** to send; HTTP 4xx/5xx responses are still shown with status, duration, preview size, body and response headers. Pretty formats JSON, Raw preserves the decoded text, and the response editor supports selection and copy.

In **Environment**, set string variables such as `{"baseUrl":"http://localhost:3000","token":"your-token"}`, click **Save environment**, and use `{{baseUrl}}/api/health` or `{{token}}` in the request. The **local** and **dev** environments are separate. Missing variables prevent transmission. Name a request and click **Save**; reopen it from **Saved**. **New** clears the editor, and **Delete** removes the selected saved request.

Collections are stored encrypted in each workspace profile's local `api-client.sqlite` using Windows DPAPI or macOS Keychain. They are not included in portable workspace exports. Request input uses disposable local files rather than command arguments, and responses are not saved. Requests time out after 30 seconds. Decoded response previews stop at 2 MiB; binary responses show a placeholder. Gzip, deflate and Brotli are decoded. TLS certificates are verified, and redirects are shown as responses. This first version does not include collection/cURL import, scripts, OAuth flows, file uploads or a cookie jar.

## Gemini CLI

Install and authenticate the official [Gemini CLI](https://geminicli.com/docs/get-started/installation/), then select **Gemini CLI** when creating a worker or coordinator. The launcher detects the official npm installation or accepts `providers.gemini` in local runtime configuration.

Gemini runs interactively with its default approval mode. A per-session adapter translates lifecycle hooks into Herdr status reports; only event names cross the local pipe. It does not read or store hook prompts, model responses, tool arguments, or transcripts. Existing system policies, defaults, and hooks are preserved; temporary adapter settings are removed on normal exit.

If other `AfterAgent` validation hooks or disabled hooks are configured, the adapter conservatively disables automatic idle readiness. Use the Gemini terminal directly in that case. This avoids dispatching queued work or closing a session while another hook is still validating or retrying. See the [official hook reference](https://geminicli.com/docs/hooks/reference/). Live Gemini authentication and model execution require verification from your normal Windows session.

## Close sessions and share context

Click **Close & archive** directly on a worker card, or in the Worker panel.
Active or queued tasks and live child sessions must be stopped or finished first.
For a stuck login or busy/permission-blocked agent, explicitly select **Stop agent
before archiving**, then **Stop & archive**. This terminates the program in that
registered session; the option is unchecked by default. Closing ends the registered agent program and
removes its card from Explorer; worktrees, commits, tasks, and public reports
remain. Native terminal history may remain visible. Open **Archived sessions**
to inspect archived reports. This does not delete repository files.

Archived entries show creation and archive timestamps in Jakarta time, with
inclusive From/To date filters and All/7-day/30-day shortcuts. Unknown archive
dates appear only in the unfiltered list.

**Delete permanently** opens three independent choices, all checked initially:
the session/native terminal history, public reports/tasks/application history,
and the managed worktree folder. Type the highlighted session name to confirm.
Uncheck anything you want to retain. Deleting a session while keeping public
history leaves a minimal **History only** entry for browsing that retained data.

Folder removal uses Git's worktree command for the original managed directory;
it cannot delete a primary repository or an arbitrary path. Uncommitted changes
need a separate explicit discard selection. The confirmation fingerprint includes
tracked/index/untracked content, and changed work requires another review.
Ignored files are included when the folder is removed. Very large uncommitted
content, redirected directories, nested repositories, and worktree locks can
require manual review. If one external removal succeeds before another fails,
the archive remains available to inspect and retry. No source-account connection
or remote Git repository is deleted by this action.

A close interrupted by a crashed CLI can be retried: an abandoned process claim
is reclaimed only after its owner is gone, then the exact terminal is inspected
again before closure.

**Copy handoff** copies public reports, recorded task summaries, branch, HEAD,
and the worktree path. Paste it into a Claude, Codex, or Gemini session, including one
using a different provider. Private conversations and reasoning are not included.
Separate worktrees do not share uncommitted edits; use the referenced paths and
reviewed commits when transferring work.

To remove a repository, use its **⋯ → Remove repository from Explorer**, then confirm **Remove from Explorer**. Its idle sessions are archived; folders, commits, worktrees, and history remain. Busy agents or active tasks block removal. If a later session cannot close, the repository remains visible and the result identifies that some earlier sessions were archived. Add the same folder again to restore the repository entry.

**Ruang kendali** is the optional starter control-room repository created during setup. It is removable through the same menu. Re-running setup does not restore a deliberately removed starter entry.

## Source control

1. Open **Changes** and select a registered repository or an active worker worktree.
2. Click a file to inspect its diff, then **+ Stage** or **Unstage** individual files.
3. Enter a commit message and choose **Commit staged**. Unstaged changes remain outside the commit.
4. Select a remote and **Fetch** or **Push**. Push shows its destination branch and never forces history.

Refresh after changing branches, staged content, HEAD, or remote configuration
outside the app; stale actions are rejected. Git hooks and repository identity
settings still apply. Detached HEADs cannot be committed or pushed here.

**PAT / Connections** saves a host-bound GitHub/GitLab token protected with
Windows DPAPI or macOS login Keychain-backed encryption. HTTPS fetch/push reuses that token through the child Git process
environment; it is not embedded in the remote URL or command arguments. Existing
SSH/Git authentication remains available when no matching saved token exists.
For writes, GitHub needs repository Contents write access (or the appropriate
classic repo scope); GitLab needs write_repository. PR/issue sync also needs
its read API permissions. Multiple push URLs and mirror remotes are refused.

![Native source control with demo staged and unstaged files](docs/screenshots/source-control.png)

## Jira Cloud

Open **Integrations > Jira > + Connection** and enter the site URL and project key. Choose:

- **API token**: your Atlassian account email and API token. For a scoped token,
  provide the Jira Cloud ID to use the official API gateway.
- **OAuth**: your Atlassian OAuth application client ID and client secret, then
  save and choose **Authorize**. Configure the callback as
  `http://127.0.0.1:38149/jira/callback` in the developer console, with
  read:jira-work, write:jira-work, and offline_access scopes. Complete consent
  in the browser. The returned site must match the configured site.

Credentials and OAuth refresh tokens use Windows DPAPI or macOS login Keychain-backed encryption.
Tokens and client secrets belong in the app's masked fields, never in chat or Git.

Search with JQL, select tickets and a local repository, then **Import**. Import is
idempotent for each site/ticket/local repository and creates backlog tasks without
starting an agent. Search is bounded to 300 tickets and reports partial results.
Linked tickets auto-sync at the configured interval (minimum 60 seconds, default
300) while the dashboard monitor is running. Only already-linked tickets sync;
auto-sync does not discover or run new tasks. Manually chosen local stages are
preserved when remote metadata refreshes.

In Kanban, choose **Jira status**, select an available workflow transition, and
apply it explicitly. Transitions requiring additional fields are disabled; finish
those in Jira. Moving a local Kanban card does not send a remote status change.
If a successful write cannot be refreshed, the app reports it and requires a
refresh before another transition. Jira Server/Data Center is not supported.

![Jira search and import with demo tickets](docs/screenshots/jira.png)

Account connectivity, Windows DPAPI, and interactive OAuth must be verified with
your configured account from your normal desktop session. Automated checks use
HTTP fixtures; screenshots do not represent a connected Jira account.

## Interface language

**English is the default.** Open the settings icon and select **English** or **Indonesia** under **Language**. The choice is saved in Herdr's local shared state and survives reopening the application. The command palette also provides both language choices.

Dashboard navigation, controls, task status labels, forms, charts, help, and dates follow the selected language. Project names, task descriptions, worker reports, code, and provider output retain their original text. Herdr's upstream panels and provider terminals keep their own language settings. This README is maintained in English.

Agent Desk dialogs and popups close with **×** in the upper-right corner or **Esc**. Footer actions are reserved for operations such as saving, starting a session, or deleting records. Closing is disabled while a protected operation is in progress. Scrollable agent forms and project lists reserve space beside the scrollbar so it does not cover input borders or selection controls.

## Twenty themes

![Theme picker](docs/screenshots/themes.png)

Click **Themes**, or search for **Agent Desk: Choose theme** in the command palette. Selecting a palette switches light/dark appearance as needed while preserving other preferences.

| Type | Palettes |
| --- | --- |
| Dark | Charcoal Lime, Midnight Blue, Ocean, Amethyst, Nordic, Mocha, Amber, Solar Dark, Graphite, Cyberpunk, Moss, Rose, Crimson, Slate, Obsidian |
| Light | Paper, Sand, Arctic, Lavender |
| High contrast | High Contrast |

<details>
<summary>View Paper, Kanban, and worker history</summary>

**Paper theme**

![Light summary](docs/screenshots/light.png)

**Kanban**

![Task board](docs/screenshots/kanban.png)

**Worker history**

![Public worker reports](docs/screenshots/worker.png)

</details>

## Multiple GitHub and GitLab accounts

Open **Integrations > Account connections**, select a repository, then save a
named profile such as **personal** or **work**. Profiles on the same host remain
separate. Select an existing saved profile to bind it to the chosen repository;
workers inherit that repository's selection. A missing explicitly selected
profile never silently falls back to another token or CLI account.

- **PAT** works with GitHub and GitLab, including custom enterprise hosts. Use
  the hostname only, without a scheme, path, or sign-in URL.
- **Username + password** is available for GitLab HTTPS Git operations when the
  server permits it. GitHub requires token-based Git authentication. GitLab
  accounts using 2FA/SAML or servers disabling password Git authentication need
  a PAT. PR/Issue API sync always requires a PAT profile; password credentials
  are never sent as API tokens. See [GitLab authentication requirements](https://docs.gitlab.com/user/profile/account/two_factor_authentication/).

Secrets use Windows DPAPI CurrentUser or macOS login Keychain-backed encryption and remain in ignored local data. Updating the same
host/profile replaces only that profile's secret. PAT/password selection applies
to HTTPS remotes; explicitly bound credentials on SSH remotes are rejected with
an instruction to switch to HTTPS. Git commit author name/email remain the
repository's own Git configuration and are separate from authentication.

## GitHub and GitLab

Add a project with an `origin` remote, open **PR** or **Issue**, select the project, and **Refresh**. Public repositories can be read without a token. For private repositories, use one of these:

- An existing `gh` login for GitHub or `glab` login for GitLab.
- **Account connections**: enter the provider, host, and a token with the required permissions. Tokens are encrypted with **Windows DPAPI CurrentUser** or **AES-GCM using a key stored in the macOS login Keychain**, bound to the owning desktop account.
- Host-bound environment tokens. `GH_TOKEN`/`GITHUB_TOKEN` default to `github.com`; `GH_HOST`/`GITHUB_HOST` bind them to another host. Enterprise tokens `GH_ENTERPRISE_TOKEN`/`GITHUB_ENTERPRISE_TOKEN` require an explicit host binding. `GITLAB_TOKEN`/`GLAB_TOKEN` default to `gitlab.com`, or the host in `GITLAB_HOST`.

GitHub needs read access to the repository, pull requests, and issues appropriate to the token type; GitLab needs `read_api`. Keep tokens out of source code and command lines. Configure connections again when moving to another machine, OS or desktop account.

Remote integrations use GET requests. Each refresh loads at most 300 items per type per repository and labels partial results. If the API fails, the previous cache remains visible with a stale marker. Enterprise APIs at a host's root are supported; installations under a custom subpath need an API-base adjustment. The dashboard does not automatically push, merge, close issues, or deploy.

## Summary and public progress

Charts use recorded events and **Asia/Jakarta** date boundaries. Empty data stays empty/zero; unrecorded past activity is not reconstructed. **Worker health** counts status changes, not uptime.

New Claude sessions report statusline metadata. The first cost observation becomes a baseline; subsequent positive increases enter the chart. This is **CLI-reported API-equivalent cost, not a subscription bill**. Codex USD cost and remaining quota are not estimated. Existing workers receive the statusline integration on their next session launch.

The tracker stores public reports, decisions, and task status, without collecting internal model reasoning. Workers can report through the local CLI:

```powershell
node scripts/desk.mjs help
node scripts/desk.mjs progress '@progress.json'
```

Example `progress.json`:

```json
{
  "worker": "worker-id",
  "phase": "build",
  "next": "Run the tests",
  "report": "Form validation is implemented; tests are running."
}
```

Use `done`/`fail` according to the `help` schema to record task results. Already-delivered tasks are not automatically replayed after a disconnect; inspect the latest result before assigning them again.

## Source and local data

```text
config/layouts/agent-desk.json  Native three-panel layout
config/mods/desk/              UI, screens, charts, tracker, themes, i18n
config/themes/                20 terminal and interface palettes
scripts/                      Launcher, CLI, workflow, integrations, setup
templates/control-room/       Starter repository template
tests/                        Node, SQLite, and temporary Git tests
docs/                         Verification and screenshots
```

| Local path — excluded from Git | Contents |
| --- | --- |
| `config-base/runtime.json` | Desktop profile and provider command overrides; see `runtime.example.json`. |
| `config/shared.json` | Local UI state, including the selected interface language. |
| `data/desk.sqlite` | Projects, workers, tasks, decisions, events, and usage metadata. |
| `data/connections.json` | OS-protected account credentials. |
| `data/herdr-core/agent-desk/` | Native terminal state and history. |
| `worktrees/` | Worker checkouts; preserve unfinished work. |
| `runtime/`, `downloads/` | Official binaries and release archives. |
| `control-room/` | Local starter repository. |

Common native/npm provider installations are detected automatically. For another location, set `providers.claude`, `providers.codex`, or `providers.gemini` in local runtime configuration: `{ "command": "C:\\path\\provider.exe", "args": [] }`.

Closing the window does not stop workers or the monitor. **Stop** requests an interrupt and cancels tracked queued work.

After a laptop restart, open **Agent Desk.cmd** (or **Agent Desk.command** on macOS). Agent Desk restores saved Codex coordinators using their exact conversation IDs and original worktrees. Tell your lead to **continue / lanjut**, or click **Resume team** in its details, to restore its assigned workers and continue disconnected unfinished tasks under their existing task IDs. Completed and user-stopped tasks are excluded. Existing live sessions are left running. This restores conversation and task state; it cannot restore an operating-system command that was executing when power was lost. Workers are instructed to check files and commits before repeating actions.

Exact conversation recovery currently supports **Codex**. Missing session IDs, missing worktrees, imported sessions and other providers produce an explicit recovery error rather than starting a replacement conversation silently. Local provider session identifiers and permission authority are excluded from portable profile exports. Physical reboot and live model continuation have not been exercised by the automated tests.

**Settings → New session permissions** selects **Ask for approval** or **Full Access** for new Codex workers and coordinators. Full Access uses `danger-full-access` and approval policy `never`; it permits network access, files outside the workspace and commands without Codex approval dialogs. Running processes retain their permissions. Recovered Codex processes use the current local default. Fresh installations default to Ask for approval; this workspace's owner explicitly selected Full Access.

Click the board's **Needs response** card to open a single waiting agent directly, or a **Response center** when multiple items or decisions need attention. **Work → Response center** always opens the popup so you can keep your lead session selected. Answer dashboard decisions (including custom question text) there. For native provider dialogs, select **Review & respond here**, review the visible screen, and use the navigation/confirmation buttons. Each click sends one explicit key to the reviewed waiting agent; changed dialogs require a fresh review. Provider screens are not added to public history or profile exports.

![Native response center with a demo provider dialog](docs/screenshots/response-center.png)

## Development and verification

```powershell
npm test
node scripts/control.mjs app check "$PWD/config/mods/desk"
```

Tests cover SQLite persistence, cross-connection queue claims, cancellation races, worktrees, provider status, remote parsing/pagination, credential host binding, stale caches, dates, usage baselines, setup, themes, and translations. CI is configured for Windows and macOS with Node 24. The Mac job has not run for these unpublished local changes.

Run an isolated native UI preview without real models or projects:

```powershell
npm run preview:ui
node scripts/preview.mjs do desk.summary
node scripts/preview.mjs shot summary.png
npm run preview:stop
```

Preview uses a separate app home, state, and core session under `.preview/`. Fixtures are labeled DEMO and real work actions are disabled. See [verification notes](docs/verification.md). Live provider response/login and desktop-account DPAPI have not been verified end to end from this restricted coding session; try a small task from your normal Windows session after login.

## Troubleshooting

- **Pipe Access denied**: a core belongs to another Windows context, such as an elevated terminal or SSH session. Stop it from its owning context, then open the launcher from the normal desktop. Do not reset provider credentials or databases.
- **Worker offline**: open its terminal, inspect login/errors, and select **Start** once the previous program has exited to a shell.
- **Layout recovery**: **Ctrl+Shift+L** selects a layout; **Ctrl+Alt+Shift+Esc** is Herdr's escape hatch.
- **Incomplete setup**: rerun `node scripts/install.mjs`. Existing configuration files are preserved.

## License and upstream

[Apache-2.0](LICENSE); attribution in [NOTICE](NOTICE). This community customization is not affiliated with Herdr, Anthropic, or OpenAI. Model CLIs and accounts are configured separately.

Initially verified binaries: Herdr app **0.1.21**, core **0.1.23**. Setup on a new machine downloads the latest official releases; later versions may require compatibility checks. Binaries are not committed. Upstream licenses and third-party notices remain in extracted runtime directories.

[Herdr](https://herdr.dev/) · [Guide](https://herdr.dev/guide/) · [Herdr App](https://github.com/herdrdev/herdr-app) · [Herdr Core](https://github.com/herdrdev/herdr-core).

### Gemini login succeeds in browser but fails in the terminal

The browser confirms Google OAuth consent, not Gemini CLI service eligibility. Google ended Gemini CLI consumer access (free, AI Pro and Ultra) on **June 18, 2026**, directing personal accounts to Antigravity CLI. Gemini CLI remains available through supported paid API keys and enterprise licenses. See [Google's official transition announcement](https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/) and [authentication documentation](https://geminicli.com/docs/get-started/authentication/). Agent Desk does not switch products or credentials automatically. Create a new Antigravity worker to use the Antigravity integration; existing Gemini sessions keep their original provider.

After installing a previously missing CLI, select the failed worker and use **Retry / Start** in the Worker panel. Retry checks for an idle PowerShell/zsh/bash/sh terminal and discovers the executable again, including npm package `bin` entries. If the app predates your PATH change, reopen it after stopping your active work. Retrying cannot remove an upstream account eligibility restriction.

Drag a repository name onto a group header to move it, or onto **Ungrouped** to remove membership. Drag a group name onto the upper/lower half of another group header to place it before/after that group. Group order persists across app restarts. Escape cancels a drag.

## Antigravity CLI

Choose **+ → Agent → Antigravity CLI**, then select Worker or Coordinator. It uses the official `agy` executable and interactive Google sign-in. Windows discovery checks the official per-user installation directory, macOS checks `~/.local/bin/agy`, and both also search PATH. A custom executable can be set under `providers.antigravity` in the ignored `config-base/runtime.json`.

Install the CLI using [Google's official quickstart](https://antigravity.google/docs/getting-started/?tab=cli). Verify installation with `agy --version`, then start the Antigravity worker and complete Google sign-in/workspace trust in its terminal. If the CLI was installed after a failed start, use **Retry / Start**. This coding session did not install the real CLI or verify a live account: automatic approval review blocked the installer-script download.

The launcher uses an embedded local server, an initial interactive public instruction, and the default execution mode. It preserves saved authentication, selected models and permission rules; it does not inject Gemini CLI hooks or skip permissions. Queue delivery waits for native OSC 7501 idle/done status. If status is unavailable, use the terminal directly. See the [official command reference](https://antigravity.google/docs/cli/reference/).

![Folder-tree group editor with demo repositories](docs/screenshots/group-tree.png)

![Agent provider selection including Antigravity CLI](docs/screenshots/antigravity-choice.png)
