import {createHash} from 'node:crypto';
import {isProvider,nativeStatus} from './native-status.mjs';

const allowedKeys=new Set(['up','down','left','right','tab','space','enter','esc','1','2','3','4','5','y','n']);
export class ResponseCenter {
  constructor(store,{invoke,actorTerminal=process.env.HC_TERMINAL_ID}={}){this.store=store;this.invoke=invoke;this.actorTerminal=actorTerminal;}
  inspect(p){
    const worker=this.store.get('workers',p.worker);
    if(worker.archived||worker.archiving||worker.needsRestore||!worker.terminal)throw Error('This session is unavailable');
    const state=this.invoke('hc',['get',worker.terminal]);
    if(!isProvider(state)||nativeStatus(state)!=='blocked')throw Error('This agent is no longer waiting for a response');
    const read=this.invoke('hc',['read',worker.terminal,'--json','--lines','0']);
    if(typeof read.text!=='string'||read.text.length>100000)throw Error('The provider screen is unavailable');
    const screen=read.text.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,'');
    const version=createHash('sha256').update(JSON.stringify([worker.id,worker.terminal,state.turn,read.text])).digest('hex');
    return {worker:worker.id,name:worker.name,terminal:worker.terminal,turn:state.turn,screen,version};
  }
  key(p){
    if(this.actorTerminal)throw Error('Provider responses can only be sent from the dashboard');
    if(!allowedKeys.has(p.key))throw Error('Choose a supported dialog key');
    const current=this.inspect(p);
    if(typeof p.expected!=='string'||p.expected!==current.version)throw Error('The provider dialog changed. Refresh before responding.');
    const state=this.invoke('hc',['get',current.terminal]);
    if(!isProvider(state)||nativeStatus(state)!=='blocked'||state.turn!==current.turn)throw Error('This agent is no longer waiting for a response');
    // One explicit human click sends one native key. Never auto-confirm or retry.
    this.invoke('hc',['keys',current.terminal,p.key]);
    return {sent:true,worker:current.worker};
  }
}
