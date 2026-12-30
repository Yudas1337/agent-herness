import { shared, setShared } from 'herdr';
export function workerTabs(snapshot) {
  const workers = new Map(snapshot.workers.filter(worker => !worker.archived).map(worker => [worker.id, worker]));
  return (shared('desk.workerTabs') || []).filter(tab => workers.has(tab.id)).map(tab => ({ ...tab, worker: workers.get(tab.id) })).sort((a,b) => Number(!!b.pinned)-Number(!!a.pinned));
}
export function openWorkerTab(worker) {
  if (!worker || worker.archived) return;
  const tabs = shared('desk.workerTabs') || [];
  if (!tabs.some(tab => tab.id === worker.id)) setShared('desk.workerTabs', [...tabs, { id: worker.id, pinned: false }]);
}
export function pinWorkerTab(id) {
  setShared('desk.workerTabs', (shared('desk.workerTabs') || []).map(tab => tab.id === id ? { ...tab, pinned: !tab.pinned } : tab));
}
export function closeWorkerTab(snapshot, id, activeID) {
  const tabs = workerTabs(snapshot), index = tabs.findIndex(tab => tab.id === id);
  setShared('desk.workerTabs', tabs.filter(tab => tab.id !== id).map(({id,pinned}) => ({id,pinned})));
  if (id !== activeID) return null;
  const remaining = tabs.filter(tab => tab.id !== id);
  return remaining[Math.min(index, remaining.length-1)]?.worker || null;
}
