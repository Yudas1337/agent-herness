#!/bin/zsh
set -eu
cd -- "$(dirname -- "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH"
if ! /usr/bin/env node scripts/launch.mjs; then
  printf '\nAgent Desk could not start. Press Enter to close.\n'
  read -r
  exit 1
fi
