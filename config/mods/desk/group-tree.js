// Preview membership without changing saved groups until Save is pressed.
export function groupTree(snapshot, target, selected, name) {
  const groups = snapshot.groups || [], known = new Set(groups.map(group => group.id));
  const nodes = [{ id: 'destination', name, destination: true, projects: [] },
    ...groups.filter(group => group.id !== target).map(group => ({ ...group, projects: [] })),
    { id: 'ungrouped', ungrouped: true, projects: [] }];
  for (const project of snapshot.projects) {
    const node = selected.has(project.id) ? nodes[0]
      : project.group && project.group !== target && known.has(project.group) ? nodes.find(node => node.id === project.group)
      : nodes.at(-1);
    node.projects.push(project);
  }
  return nodes;
}
