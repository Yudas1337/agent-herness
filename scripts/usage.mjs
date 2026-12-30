export function recordUsage(store, p) {
  if (p.provider !== 'claude' || typeof p.session !== 'string' || !p.session || !Number.isFinite(p.totalCostUSD) || p.totalCostUSD < 0) throw Error('Metadata penggunaan tidak valid');
  store.get('workers', p.worker);
  return store.write(() => {
    const id = `claude:${p.session}`;
    const old = store.list('usage').find(row => row.id === id);
    const costUSD = old ? Math.max(0, Math.round((p.totalCostUSD - old.totalCostUSD) * 1e8) / 1e8) : 0;
    const row = store.put('usage', id, { provider: 'claude', worker: p.worker, session: p.session, totalCostUSD: Math.max(old?.totalCostUSD ?? 0, p.totalCostUSD), inputTokens: Math.max(0, Number(p.inputTokens) || 0), outputTokens: Math.max(0, Number(p.outputTokens) || 0), firstObserved: old?.firstObserved || new Date().toISOString(), baselineCostUSD: old?.baselineCostUSD ?? p.totalCostUSD });
    if (costUSD > 0) store.appendEvent({ type: 'usage.delta', entityType: 'usage', entityId: id, workerId: p.worker, projectId: store.get('workers', p.worker).project, fields: { provider: 'claude', costUSD } });
    return row;
  });
}
