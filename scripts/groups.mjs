export class ProjectGroups {
  constructor(store) { this.store = store; }
  save(p) {
    if (typeof p.name !== 'string' || !p.name.trim() || p.name.trim().length > 80 || /[\x00-\x1f\x7f]/.test(p.name)) throw Error('Nama grup tidak valid');
    const name = p.name.trim();
    return this.store.write(() => {
      const old = p.id ? this.store.get('groups', p.id) : null;
      if (this.store.list('groups').some(g => g.id !== old?.id && g.name.toLowerCase() === name.toLowerCase())) throw Error('Nama grup sudah digunakan');
      const current = this.store.list('projects');
      const members = p.projects === undefined ? current.filter(project => old && project.group === old.id).map(project => project.id) : p.projects;
      if (!Array.isArray(members) || members.some(id => typeof id !== 'string' || !id)) throw Error('Daftar repo tidak valid');
      const selected = new Set(members);
      for (const id of selected) this.store.get('projects', id);
      const group = old ? this.store.update('groups', old.id, { name }) : this.store.add('groups', { name });
      for (const project of current) {
        if (selected.has(project.id) && project.group !== group.id) this.store.update('projects', project.id, { group: group.id });
        else if (project.group === group.id && !selected.has(project.id)) this.store.update('projects', project.id, { group: null });
      }
      return group;
    });
  }
  assign(p) {
    if (!Object.hasOwn(p, 'group') || p.group !== null && (typeof p.group !== 'string' || !p.group)) throw Error('Pilih grup atau tanpa grup');
    return this.store.write(() => {
      this.store.get('projects', p.project);
      if (p.group !== null && p.group !== undefined) this.store.get('groups', p.group);
      return this.store.update('projects', p.project, { group: p.group ?? null });
    });
  }
  remove(p) {
    return this.store.write(() => {
      const group = this.store.get('groups', p.id);
      for (const project of this.store.list('projects')) if (project.group === group.id) this.store.update('projects', project.id, { group: null });
      this.store.db.prepare('DELETE FROM groups WHERE id=?').run(group.id);
      return { removed: group.id };
    });
  }
}
