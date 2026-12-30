# Herdr Agent Desk

User authorized switching from the standalone application to Herdr, with a layout and coordinator workflow like the reference video and support for both Claude Code and Codex.

Implementation: use verified official Windows releases (Herdr app 0.1.21, core 0.1.23), install portably inside this workspace, use HERDR_APP_HOME and an isolated HC_SESSION, add personal layout/mod files, preserve shipped files, and create templates/instructions for coordinator + workers. Do not bypass provider permission checks. Do not run tasks against arbitrary user projects before one is selected.

Checks: official archive SHA-256 verification; app/mod native checks; app status and screenshot inspection; core CLI checks; live Claude and Codex startup; real status/worker navigation; workflow tests in a disposable project. If authentication or the desktop environment blocks a check, report the exact limitation.

The prior agent-desk directory is an abandoned initial scaffold and remains untouched for review. It is not the runnable dashboard.
