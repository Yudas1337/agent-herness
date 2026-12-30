export function projectRemote(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const remote = value.trim();
  if (remote.length > 2048 || /[\x00-\x20\x7f]/.test(remote)) throw Error('Use a valid HTTPS or SSH repository URL');
  const scp = remote.match(/^[a-zA-Z0-9_.-]+@([a-zA-Z0-9.-]+):([^?#]+)$/);
  if (scp) {
    if (scp[2].startsWith('-') || scp[2].split('/').some(part => part === '..')) throw Error('Use a valid SSH repository path');
    return { url: remote, host: scp[1].toLowerCase(), https: false };
  }
  let url;
  try { url = new URL(remote); } catch { throw Error('Use a valid HTTPS or SSH repository URL'); }
  if (!['https:', 'ssh:'].includes(url.protocol) || !url.hostname || url.pathname === '/' || url.search || url.hash) throw Error('Use an HTTPS or SSH repository URL without query parameters');
  if (url.password || url.protocol === 'https:' && url.username) throw Error('Remove credentials from the URL. Select a saved account profile instead.');
  return { url: remote, host: url.host.toLowerCase(), https: url.protocol === 'https:' };
}
export function projectDestination(base, name) {
  return base && name ? base.replace(/[\\/]+$/, '') + (base.includes('\\') ? '\\' : '/') + name : '';
}
