const key='codex-permission-default';
export const codexPermissionArguments=mode=>mode==='full-access'?['-s','danger-full-access','-a','never']:['-s','workspace-write','-a','on-request'];
export class ProviderPermissions {
  constructor(store,{actorTerminal=process.env.HC_TERMINAL_ID}={}){this.store=store;this.actorTerminal=actorTerminal;}
  get(){return {codex:this.store.db.prepare('SELECT value FROM desk_meta WHERE key=?').get(key)?.value==='full-access'?'full-access':'ask'};}
  save(p){
    if(this.actorTerminal)throw Error('Permission defaults can only be changed from the dashboard');
    if(!['ask','full-access'].includes(p.codex))throw Error('Choose a supported permission mode');
    this.store.write(()=>this.store.db.prepare('INSERT INTO desk_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,p.codex));
    return this.get();
  }
}
