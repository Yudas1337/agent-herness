import { shared, setShared } from 'herdr';
import { openWorkerTab } from './worker-tabs.js';
export function revealWorker(snapshot, worker) {
  if(!worker||worker.archived)return;
  openWorkerTab(worker);
  const project=snapshot.projects.find(project=>project.id===worker.project),group=(snapshot.groups||[]).find(group=>group.id===project?.group);
  const collapsed=shared('desk.collapsedGroups')||{};
  if(group&&collapsed[group.id])setShared('desk.collapsedGroups',{...collapsed,[group.id]:false});
  if(shared('desk.expandedProject')!==worker.project)setShared('desk.expandedProject',worker.project);
  const teams=shared('desk.collapsedCoordinators')||{};
  if(worker.coordinator&&teams[worker.coordinator])setShared('desk.collapsedCoordinators',{...teams,[worker.coordinator]:false});
  if(shared('desk.selectedWorker')!==worker.id)setShared('desk.selectedWorker',worker.id);
  const old=shared('desk.revealWorker');setShared('desk.revealWorker',{id:worker.id,sequence:(old?.sequence||0)+1});
}
export function focusedWorker(snapshot, focus) {
  if(!focus)return null;
  const terminal=focus.terminal||focus.agent;
  return snapshot.workers.find(worker=>!worker.archived&&(terminal&&worker.terminal===terminal||!terminal&&focus.tab&&worker.tab===focus.tab&&worker.space===focus.space))||null;
}
export function revealIndex(snapshot,worker) {
  const groups=snapshot.groups||[],project=snapshot.projects.find(project=>project.id===worker?.project),index=groups.findIndex(group=>group.id===project?.group);
  if(!project)return null;if(index>=0)return index;
  const loose=snapshot.projects.filter(project=>!groups.some(group=>group.id===project.group));
  return groups.length+(groups.length?1:0)+loose.findIndex(row=>row.id===project.id);
}
