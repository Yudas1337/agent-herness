# Personal Agent Desk installation

The owner requested a dashboard similar to the Programmer Zaman Now video, running both Claude Code and Codex. The personal layout is agent-desk, with mod desk. Launcher: ../Buka Agent Desk.cmd. See ../README.md for usage and ../docs/verification.md for testing limitations.

Configuration, state, worktrees, and portable binaries live under this workspace. Preserve shipped Herdr mods; only modify the personal layout/mod. Keep native permission checks. Never send a coding task to a shell; queued tasks wait for a verified idle provider. No fake usage/cost values.

The initial core was launched in a restricted coding session. The first normal Windows launch uses data/reopen-from-windows to recreate only HC_SESSION=agent-desk and start the two saved initial agent sessions. Do not delete or reset the user's real Claude/Codex credentials or databases.
