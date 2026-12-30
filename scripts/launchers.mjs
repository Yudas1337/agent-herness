import { mkdirSync, writeFileSync, copyFileSync, chmodSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

export function createLaunchers(root, app, platform = process.platform, node = process.execPath, run = spawnSync) {
  if (platform === 'win32') {
    const shortcut = path.join(root, 'Agent Desk.lnk');
    const script = '$p=[Console]::In.ReadToEnd()|ConvertFrom-Json; $s=(New-Object -ComObject WScript.Shell).CreateShortcut($p.shortcut); $s.TargetPath=$p.target; $s.WorkingDirectory=$p.root; $s.IconLocation=$p.icon; $s.Description="Agent Desk"; $s.Save()';
    const result = run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { input: JSON.stringify({ shortcut, target: path.join(root, 'Agent Desk.cmd'), root, icon: app + ',0' }), encoding: 'utf8', windowsHide: true, timeout: 15000 });
    if (result.status !== 0) throw Error('Cannot create Agent Desk shortcut; Agent Desk.cmd remains available');
    return shortcut;
  }
  if (platform !== 'darwin') throw Error('Unsupported desktop launcher platform');
  const bundle = path.join(root, 'Agent Desk.app', 'Contents');
  mkdirSync(path.join(bundle, 'MacOS'), { recursive: true });
  mkdirSync(path.join(bundle, 'Resources'), { recursive: true });
  writeFileSync(path.join(bundle, 'Info.plist'), '<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>CFBundleName</key><string>Agent Desk</string><key>CFBundleDisplayName</key><string>Agent Desk</string><key>CFBundleIdentifier</key><string>dev.agentdesk.launcher</string><key>CFBundleExecutable</key><string>AgentDesk</string><key>CFBundleIconFile</key><string>Herdr.icns</string><key>CFBundlePackageType</key><string>APPL</string></dict></plist>\n');
  const entry = path.join(bundle, 'MacOS', 'AgentDesk');
  const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
  writeFileSync(entry, '#!/bin/zsh\nset -eu\ncd -- "$(dirname -- "$0")/../../.."\nexport PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH"\nexec ' + quote(node) + ' scripts/launch.mjs\n');
  chmodSync(entry, 0o755);
  chmodSync(path.join(root, 'Agent Desk.command'), 0o755);
  const icon = path.resolve(path.dirname(app), '..', 'Resources', 'Herdr.icns');
  if (existsSync(icon)) copyFileSync(icon, path.join(bundle, 'Resources', 'Herdr.icns'));
  return path.join(root, 'Agent Desk.app');
}
