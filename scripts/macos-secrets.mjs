import { spawnSync } from 'node:child_process';
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';

// The encryption key lives in the login Keychain, never alongside the ciphertext.
// Interactive stdin avoids exposing it in process arguments when creating the item.
export function keychainKey(create, run = spawnSync) {
  const args = ['find-generic-password', '-a', 'local-encryption-key', '-s', 'dev.agentdesk.credentials.v1', '-w'];
  const options = { encoding: 'utf8', timeout: 15000, stdio: ['pipe', 'pipe', 'pipe'] };
  let result = run('/usr/bin/security', args, options);
  if (result.status === 44 && create) {
    const key = randomBytes(32).toString('base64');
    // No -U: a concurrent creator must never replace an existing encryption key.
    run('/usr/bin/security', ['-i'], { ...options, input: 'add-generic-password -a local-encryption-key -s dev.agentdesk.credentials.v1 -w ' + key + '\nquit\n' });
    result = run('/usr/bin/security', args, options);
  }
  const value = result.stdout?.trim();
  if (result.status !== 0 || !/^[A-Za-z0-9+/]{43}=$/.test(value || '')) throw Error('Cannot access the Agent Desk login Keychain item. Unlock your login Keychain and retry.');
  return Buffer.from(value, 'base64');
}
export function protectMacSecret(value, run) {
  const key = keychainKey(true, run), iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return ['keychain-v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), encrypted.toString('base64')].join(':');
}
export function unprotectMacSecret(value, run) {
  try {
    const [prefix, nonce, tag, ciphertext, extra] = String(value).split(':');
    if (prefix !== 'keychain-v1' || extra !== undefined) throw Error();
    const decipher = createDecipheriv('aes-256-gcm', keychainKey(false, run), Buffer.from(nonce, 'base64'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64')), decipher.final()]).toString('utf8');
  } catch { throw Error('Cannot decrypt this connection on this Mac. Unlock the original login Keychain or re-enter the credential in Settings.'); }
}
