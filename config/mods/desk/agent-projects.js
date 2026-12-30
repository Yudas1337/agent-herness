export const UNGROUPED = '__ungrouped__';
const active = snapshot => snapshot.projects.filter(project => !project.archived && !project.removing && !project.needsSetup);
const keyOf = (project, groups) => groups.some(group => group.id === project.group) ? project.group : UNGROUPED;
export function agentGroups(snapshot, query = '') {
  const groups = snapshot.groups || [], projects = active(snapshot), search = query.trim().toLowerCase();
  return [...groups.map(group => ({ ...group, count: projects.filter(project => project.group === group.id).length })),
    { id: UNGROUPED, ungrouped: true, count: projects.filter(project => keyOf(project, groups) === UNGROUPED).length }]
    .filter(group => !search || (group.ungrouped ? 'ungrouped tanpa grup' : group.name).toLowerCase().includes(search));
}
export function agentProjects(snapshot, group, query = '') {
  if (!group) return [];
  const search = query.trim().toLowerCase();
  return active(snapshot).filter(project => keyOf(project, snapshot.groups || []) === group && (!search || (project.name + ' ' + (project.path || '')).toLowerCase().includes(search)));
}
export function initAgentProjectChoice(view, snapshot, projectId, groupId) {
  const project = active(snapshot).find(project => project.id === projectId);
  view.agentGroup = project ? keyOf(project, snapshot.groups || []) : agentGroups(snapshot).some(group => group.id === groupId) ? groupId : null;
  view.project = project?.id || '';
  view.agentChoosingGroup = !view.agentGroup;
}
export function chooseAgentGroup(view, id) {
  view.agentGroup = id; view.agentChoosingGroup = false; view.project = '';view.coordinator=null;
  view.agentProjectSearch?.set_value('');
  view.error = '';
}
export function selectedAgentProject(view, snapshot) {
  if (view.agentChoosingGroup || !agentGroups(snapshot).some(group => group.id === view.agentGroup)) return null;
  return agentProjects(snapshot, view.agentGroup).find(project => project.id === view.project) || null;
}
