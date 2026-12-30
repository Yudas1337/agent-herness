export function projectGroup(snapshot,projectID){
  const project=snapshot.projects.find(row=>row.id===projectID);
  return (snapshot.groups||[]).some(group=>group.id===project?.group)?project.group:null;
}
export function coordinatorsForProject(snapshot,projectID){
  const group=projectGroup(snapshot,projectID);
  return snapshot.workers.filter(row=>!row.archived&&!row.archiving&&row.role==='coordinator'&&snapshot.projects.some(project=>project.id===row.project&&!project.archived&&!project.removing)&&projectGroup(snapshot,row.project)===group);
}
