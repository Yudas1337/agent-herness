export function workerBranches(workers,project) {
  const local=workers.filter(worker=>worker.project===project&&!worker.archived),parents=new Set(local.filter(worker=>worker.role==='coordinator').map(worker=>worker.id));
  return local.filter(worker=>worker.role==='coordinator'||!parents.has(worker.coordinator)).map(worker=>({worker,children:worker.role==='coordinator'?local.filter(child=>child.role!=='coordinator'&&child.coordinator===worker.id):[]}));
}
