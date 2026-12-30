import path from 'node:path';
import { spawn } from 'node:child_process';

export function releaseTarget(platform = process.platform, arch = process.arch) {
  if (platform === 'win32' && arch === 'x64') return 'windows-x86_64';
  if (platform === 'darwin' && arch === 'arm64') return 'macos-aarch64';
  throw Error('Packaged setup supports Windows x64 and macOS Apple Silicon. The upstream app has no Intel Mac release.');
}
export function runtimePaths(root, platform = process.platform) {
  return platform === 'darwin'
    ? { app: path.join(root, 'runtime', 'Herdr.app', 'Contents', 'MacOS', 'Herdr'), core: path.join(root, 'runtime', 'core', 'hc') }
    : { app: path.join(root, 'runtime', 'herdr-app', 'herdr-app.exe'), core: path.join(root, 'runtime', 'core', 'hc.exe') };
}
export const pathKey = (value, platform = process.platform) => platform === 'win32' ? path.resolve(value).toLowerCase() : path.resolve(value);
export function shellKind(name) {
  const base = String(name || '').replaceAll('\\', '/').split('/').at(-1).toLowerCase();
  if (['powershell.exe', 'pwsh.exe', 'pwsh'].includes(base)) return 'powershell';
  if (['zsh', 'bash', 'sh'].includes(base)) return 'posix';
  return null;
}
export function shellCommand(name, args) {
  const kind = shellKind(name);
  if (!kind || args.some(value => /[\0\r\n]/.test(String(value)))) throw Error('Retry requires an idle PowerShell, zsh, bash or sh terminal');
  const quote = kind === 'powershell' ? value => "'" + String(value).replaceAll("'", "''") + "'" : value => "'" + String(value).replaceAll("'", "'\\''") + "'";
  return (kind === 'powershell' ? '& ' : '') + args.map(quote).join(' ');
}
export function browserCommand(url, platform = process.platform) {
  if (platform === 'darwin') return ['/usr/bin/open', [url]];
  if (platform === 'win32') return ['rundll32.exe', ['url.dll,FileProtocolHandler', url]];
  throw Error('Opening a browser is supported on Windows and macOS');
}
export async function openBrowser(url) {
  const [command, args] = browserCommand(url);
  await new Promise((resolve, reject) => {
    const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', reject); child.on('spawn', () => { child.unref(); resolve(); });
  });
}
