const day = value => new Date(new Date(value).getTime() + 7 * 3600000).toISOString().slice(0, 10);
export function archiveStamp(value) { return Number.isFinite(Date.parse(value)) ? new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0,16).replace('T',' ') + ' WIB' : '—'; }
export function archiveRange(days, now = Date.now()) {
  return days ? { from: day(now - (days - 1) * 86400000), to: day(now) } : { from: '', to: '' };
}
export function archivedInRange(workers, from = '', to = '') {
  const valid = value => !value || /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
  if (!valid(from) || !valid(to) || from && to && from > to) throw Error('Enter a valid date range (YYYY-MM-DD)');
  return workers.filter(worker => {
    if (!worker.archived) return false;
    if (!from && !to) return true;
    if (!Number.isFinite(Date.parse(worker.archivedAt))) return false;
    const date = day(worker.archivedAt); return (!from || date >= from) && (!to || date <= to);
  }).sort((a, b) => (Date.parse(b.archivedAt) || 0) - (Date.parse(a.archivedAt) || 0));
}
