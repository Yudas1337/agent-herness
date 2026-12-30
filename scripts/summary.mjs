const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' });
const dateKey = value => dayFormat.format(value);
export function summarize(data, days = 7, now = new Date()) {
  if (![7, 14, 30].includes(days)) throw Error('Pilih 7, 14, atau 30 hari');
  const daily = Array.from({ length: days }, (_, i) => ({ date: dateKey(new Date(now.getTime() - (days - 1 - i) * 86400000)), incoming: 0, completed: 0, launches: 0, inbox: 0, resolved: 0, blocked: 0, working: 0, errors: 0, costUSD: 0, categories: { build: 0, review: 0, ship: 0, docs: 0, other: 0 } }));
  const buckets = new Map(daily.map(d => [d.date, d]));
  const bucket = time => { const d = new Date(time); return Number.isFinite(d.getTime()) && d <= now ? buckets.get(dateKey(d)) : null; };
  const tasks = data.tasks || [], events = data.events || [], decisions = data.decisions || [], completed = new Set();
  for (const task of tasks) {
    const day = bucket(task.created); if (day) { day.incoming++; day.categories[task.category in day.categories ? task.category : 'build']++; }
  }
  for (const q of decisions) { const day = bucket(q.created); if (day) day.inbox++; }
  const resolved = new Set();
  for (const e of events) {
    const day = bucket(e.at); if (!day) continue;
    if (e.type === 'task.status' && e.fields?.status === 'completed' && !completed.has(e.entityId)) { day.completed++; completed.add(e.entityId); }
    if (e.type === 'worker.launch') day.launches++;
    if (e.type === 'decision.resolved' && ['resolved', 'rejected'].includes(e.fields?.status) && !resolved.has(e.entityId)) { day.resolved++; resolved.add(e.entityId); }
    if (e.type === 'worker.status') {
      const status = e.fields?.observed || e.fields?.status;
      if (status === 'blocked') day.blocked++; else if (status === 'working') day.working++; else if (status === 'error' || status === 'offline') day.errors++;
    }
    if (e.type === 'usage.delta' && Number.isFinite(e.fields?.costUSD) && e.fields.costUSD >= 0) day.costUSD += e.fields.costUSD;
  }
  const costAvailable = (data.usage || []).some(u => u.provider === 'claude');
  const prs = (data.repos || []).flatMap(repo => repo.prs || []);
  const repoAvailable = (data.repos || []).some(repo => repo.fetchedAt);
  const sum = key => daily.reduce((total, day) => total + day[key], 0);
  return { days, timeZone: 'Asia/Jakarta', start: daily[0].date, end: daily.at(-1).date, trackingSince: data.trackingSince || null, costAvailable, repoAvailable, daily, totals: { incoming: sum('incoming'), completed: sum('completed'), workersLaunched: sum('launches'), inbox: sum('inbox'), resolved: sum('resolved'), blocked: sum('blocked'), errors: sum('errors'), costUSD: costAvailable ? Math.round(sum('costUSD') * 1e8) / 1e8 : null, openTasks: tasks.filter(t => !['completed', 'interrupted', 'error'].includes(t.status)).length, openPRs: repoAvailable ? prs.length : null, draftPRs: prs.filter(pr => pr.draft).length }, providers: { claude: 'API-equivalent metadata when available', codex: 'Dollar cost unavailable' } };
}
