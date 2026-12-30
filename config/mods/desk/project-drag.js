const contains = (bounds, point) => bounds && point && point.x >= bounds.x && point.y >= bounds.y && point.x < bounds.x + bounds.width && point.y < bounds.y + bounds.height;
export function startProjectDrag(view, project, event) {
  if (view.busy || event.button !== 'left') return;
  view.suppressProjectClick = null;
  view.projectDrag = { kind: 'project', project: project.id, name: project.name, start: event.position, active: false };
  view.handle?.focus();
}
export function startGroupDrag(view, group, event) {
  if (view.busy || event.button !== 'left') return;
  view.suppressGroupClick = null;
  view.projectDrag = { kind: 'group', group: group.id, name: group.name, start: event.position, active: false };
  view.handle?.focus();
}
export function moveProjectDrag(view, event, cx) {
  const drag = view.projectDrag;
  if (!drag) return;
  if (event.pressed_button !== 'left') { view.projectDrag = null; cx.notify(); return; }
  if (!drag.active && Math.hypot(event.position.x - drag.start.x, event.position.y - drag.start.y) >= 6) { drag.active = true; cx.notify(); }
}
export function trackProjectDrop(view, group, event, cx) {
  if (!view) return;
  view.projectDropBounds ||= {};
  view.projectDropBounds[group === null ? 'ungrouped' : group] = { group, bounds: event.bounds };
  const drag = view.projectDrag;
  if (!drag?.active) return;
  const target = projectDropTarget(view, event.position);
  if (drag.target !== target?.group) { drag.target = target?.group; cx.notify(); }
}
export function projectDropTarget(view, point, groups = view.projectDropGroups) {
  if (!contains(view.projectDropViewport, point)) return null;
  return Object.values(view.projectDropBounds || {}).find(target => (target.group === null || !groups || groups.includes(target.group)) && contains(target.bounds, point)) || null;
}
export function finishProjectDrag(view, snapshot, event, cx) {
  const drag = view.projectDrag; view.projectDrag = null;
  if (!drag) return;
  cx.notify();
  if (!drag.active || view.busy) return;
  const target = projectDropTarget(view, event.position, (snapshot.groups || []).map(group => group.id));
  if (drag.kind === 'group') {
    view.suppressGroupClick = drag.group;
    const current = (snapshot.groups || []).map(group => group.id);
    if (!target?.group || target.group === drag.group || !current.includes(drag.group)) return;
    const order = current.filter(id => id !== drag.group), index = order.indexOf(target.group) + (event.position.y >= target.bounds.y + target.bounds.height / 2 ? 1 : 0);
    order.splice(index, 0, drag.group);
    if (order.join() !== current.join()) view.action(cx, 'group-reorder', { groups: order });
    return;
  }
  view.suppressProjectClick = drag.project;
  const project = snapshot.projects.find(project => project.id === drag.project);
  if (!target || !project || target.group !== null && !(snapshot.groups || []).some(group => group.id === target.group) || (project.group || null) === target.group) return;
  view.action(cx, 'group-assign', { project: project.id, group: target.group });
}
