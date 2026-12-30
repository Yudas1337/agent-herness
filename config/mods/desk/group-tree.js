// Preview membership without changing saved groups until Save is pressed.
export function groupTree(snapshot, target, selected, name) {
  const groups = snapshot.groups || [], known = new Set(groups.map(group => group.id));
  const nodes = groups.map(group => ({ ...group, ...(group.id === target ? { name, destination: true } : {}), projects: [] }));
  if (!known.has(target)) nodes.push({ id: 'destination', name, destination: true, projects: [] });
  const destination = nodes.find(node => node.destination);
  nodes.push({ id: 'ungrouped', ungrouped: true, projects: [] });
  for (const project of snapshot.projects) {
    const node = selected.has(project.id) ? destination
      : project.group && project.group !== target && known.has(project.group) ? nodes.find(node => node.id === project.group)
      : nodes.at(-1);
    node.projects.push(project);
  }
  return nodes;
}
