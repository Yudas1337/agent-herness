export function boardResources(snapshot,selectedWorkerID,now=Date.now()){
  const workers=new Map((snapshot.workers||[]).filter(worker=>!worker.archived&&!worker.needsRestore).map(worker=>[worker.id,worker]));
  const metrics=(snapshot.providerMetrics||[]).filter(metric=>workers.get(metric.id)?.provider===metric.provider&&workers.has(metric.id));
  let expired=false;
  const candidates=metrics.flatMap(metric=>{
    const limits=(metric.limits||[]).filter(limit=>{
      if(!Number.isFinite(limit.remainingPercent)||limit.remainingPercent<0||limit.remainingPercent>100)return false;
      if(limit.resetAt){const reset=Date.parse(limit.resetAt);if(!Number.isFinite(reset))return false;if(reset<=now){expired=true;return false;}}
      return true;
    }).sort((a,b)=>a.remainingPercent-b.remainingPercent);
    if(!limits.length)return [];
    const worker=workers.get(metric.id);
    return [{...limits[0],workerID:worker.id,workerName:worker.name,provider:metric.provider,observedAt:metric.observedAt}];
  }).sort((a,b)=>(Date.parse(b.observedAt)||0)-(Date.parse(a.observedAt)||0));
  const quota=candidates.find(row=>row.workerID===selectedWorkerID)||candidates[0]||null;
  const costs=(snapshot.usage||[]).filter(row=>row.provider==='claude'&&Number.isFinite(row.totalCostUSD)&&Number.isFinite(row.baselineCostUSD)&&row.baselineCostUSD>=0&&row.totalCostUSD>=row.baselineCostUSD);
  const costUSD=costs.length?Math.round(costs.reduce((sum,row)=>sum+row.totalCostUSD-row.baselineCostUSD,0)*1e8)/1e8:null;
  return {quota,costUSD,quotaState:quota?'available':expired?'expired':metrics.length?'unreported':'waiting'};
}
