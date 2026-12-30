# Agent Herness

**One native workspace for directing Claude Code and Codex.**

[![Tests](https://github.com/Yudas1337/agent-herness/actions/workflows/ci.yml/badge.svg)](https://github.com/Yudas1337/agent-herness/actions/workflows/ci.yml)
![Windows x64](https://img.shields.io/badge/platform-Windows_x64-0078D4)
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
| **Files / Changes** | Native file browsing and diffs for the selected session/worktree. |
| **Worker** | Summary, Details, and History: public reports, branch, HEAD, Git changes, tasks, and recorded events. |
| **Themes** | 20 light/dark palettes for the dashboard and terminal, saved between sessions. |
| **EN / ID** | English by default, with a persistent Bahasa Indonesia option. |
| **Sidebar groups** | Organize repositories under names such as Airpay, with collapsible groups and each repository's own workers. |

Each worker gets a **separate Git worktree**. Coordinator proposals wait for your decision; a durable SQLite queue waits until the provider is ready. At most two tracked tasks run simultaneously. Provider login, folder trust, and tool permissions remain in the provider's terminal.

## Quick start

Requirements: **Windows x64**, **Node.js 24+**, **Git for Windows**, and Claude Code and/or Codex CLI installed and able to log in from a normal Windows terminal.

```powershell
git clone https://github.com/Yudas1337/agent-herness.git
cd agent-herness
node scripts/install.mjs
npm start
```

After setup, you can also double-click **Buka Agent Desk.cmd** in Windows Explorer. Use the normal Windows account that owns your provider login.

Setup downloads official Herdr app/core binaries, verifies their SHA-256 against official release manifests, creates local configuration, and prepares a starter control-room repository. Setup does not start a model. Binaries, local data, worktrees, and credentials are excluded from Git. Check runtime file readiness with `node scripts/install.mjs --check`.

1. Select **+ Project** and a local Git repository with at least one commit.
2. Select **+ Worker** for Claude or Codex. For a coordinator, use the board button or **Agent Desk: Add coordinator** in the command palette.
3. Read and answer trust/login prompts directly in the provider terminal.
4. Enter work in the terminal, or create a **Kanban** task, choose **Select worker & run**, and assign a worker.
5. Select a worker to inspect its progress, Git details, and history. Review proposals in **Inbox**.

Example coordinator request:

> Propose a Claude backend worker and a Codex frontend worker for this project. Explain their scopes and wait for my decision in Inbox.

Worktrees start from HEAD; uncommitted local changes are excluded. Moving a card updates its tracker stage; **Run** queues execution. Direct terminal conversations follow the provider's behavior and are outside the dashboard's two-task queue limit.

## Group repositories in the sidebar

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
3. Use **⋯** on a group to rename it or change its members.
4. Use **⋯** beside a repository to move it to another group or choose **Ungrouped**.

![Airpay sidebar group with separate repository workers](docs/screenshots/groups.png)

Groups organize the sidebar. Repository locations, worktrees, worker assignments,
and task execution stay the same. A repository belongs to one group at a time;
selecting one from another group moves its membership. **Remove group** only
ungroups its repositories and preserves their workers and tasks. Existing
projects remain available without creating a group, and repositories are still
added individually rather than discovered by scanning a root folder.

## Interface language

**English is the default.** Click **EN** or **ID** in the top bar to switch between English and Bahasa Indonesia. The choice is saved in Herdr's local shared state and survives reopening the application. The command palette also provides both language choices.

Dashboard navigation, controls, task status labels, forms, charts, help, and dates follow the selected language. Project names, task descriptions, worker reports, code, and provider output retain their original text. Herdr's upstream panels and provider terminals keep their own language settings. This README is maintained in English.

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

## GitHub and GitLab

Add a project with an `origin` remote, open **PR** or **Issue**, select the project, and **Refresh**. Public repositories can be read without a token. For private repositories, use one of these:

- An existing `gh` login for GitHub or `glab` login for GitLab.
- **Account connections**: enter the provider, host, and a read token. Tokens are encrypted with **Windows DPAPI CurrentUser**, bound to the owning Windows account.
- Host-bound environment tokens. `GH_TOKEN`/`GITHUB_TOKEN` default to `github.com`; `GH_HOST`/`GITHUB_HOST` bind them to another host. Enterprise tokens `GH_ENTERPRISE_TOKEN`/`GITHUB_ENTERPRISE_TOKEN` require an explicit host binding. `GITLAB_TOKEN`/`GLAB_TOKEN` default to `gitlab.com`, or the host in `GITLAB_HOST`.

GitHub needs read access to the repository, pull requests, and issues appropriate to the token type; GitLab needs `read_api`. Keep tokens out of source code and command lines. Configure connections again when moving to another machine or Windows account.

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
| `config-base/runtime.json` | Windows profile and provider command overrides; see `runtime.example.json`. |
| `config/shared.json` | Local UI state, including the selected interface language. |
| `data/desk.sqlite` | Projects, workers, tasks, decisions, events, and usage metadata. |
| `data/connections.json` | DPAPI-protected tokens. |
| `data/herdr-core/agent-desk/` | Native terminal state and history. |
| `worktrees/` | Worker checkouts; preserve unfinished work. |
| `runtime/`, `downloads/` | Official binaries and release archives. |
| `control-room/` | Local starter repository. |

Common native/npm provider installations are detected automatically. For another location, set `providers.claude` or `providers.codex` in local runtime configuration: `{ "command": "C:\\path\\provider.exe", "args": [] }`.

Closing the window does not stop workers or the monitor. **Stop** requests an interrupt and cancels tracked queued work. A reboot stops processes; reopen the launcher, select **Start** when a session returns to a shell, and use the provider's resume feature if needed.

## Development and verification

```powershell
npm test
node scripts/control.mjs app check "$PWD/config/mods/desk"
```

Tests cover SQLite persistence, cross-connection queue claims, cancellation races, worktrees, provider status, remote parsing/pagination, credential host binding, stale caches, dates, usage baselines, setup, themes, and translations. CI runs on Windows with Node 24.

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
