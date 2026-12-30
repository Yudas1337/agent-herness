export function formatLaunchFailure(error) {
  const message = error instanceof Error ? error.message : String(error);
  if (/core.*cannot access its pipe.*access is denied/i.test(message)) {
    return 'Runtime Agent Desk masih berjalan dalam sesi Windows berbeda. Tutup runtime dari sesi yang membuatnya, lalu buka launcher ini lagi. Riwayat dan worktree tetap tersimpan.';
  }
  return message;
}
