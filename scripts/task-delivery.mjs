import { isProvider, nativeStatus } from './native-status.mjs';

export const taskPrompt = task => `[DESK TASK ${task.id}] Read full scope with the App CLI: task-info {"task":"${task.id}"}. ${task.resumeCount?'CONTINUE this existing task after recovery. Inspect the saved conversation, files and commits first; do not repeat completed actions. ':''}Complete it, then report using done or fail with this task ID.`;
// Examine only the last visible composer. Never persist terminal contents or
// interpret a quoted task in previous output as an unsent draft.
export function exactComposer(screen, prompt) {
  if(typeof screen!=='string')return false;
  const lines=screen.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,'').replaceAll('\r','').split('\n');
  let start=-1;
  for(let i=0;i<lines.length;i++)if(/^\s*[›❯>]\s?/.test(lines[i]))start=i;
  if(start<0)return false;
  const draft=[lines[start].replace(/^\s*[›❯>]\s?/, '')];
  for(const line of lines.slice(start+1)){if(!line.trim())break;draft.push(line.trim());}
  const normalize=value=>value.replace(/\s/g,'');
  const text=draft.join('');
  // hc send can add its transport envelope to the visible composer. Accept
  // only that complete envelope; edited content must still match exactly.
  const envelope=/^<hc from="[A-Za-z0-9_.:-]+">([\s\S]*)<\/hc>$/.exec(text);
  return normalize(envelope?envelope[1]:text)===normalize(prompt);
}
export function finishPendingTask(store,invoke,task,worker,{table='tasks',prompt=taskPrompt(task),running='running'}={}) {
  const update=patch=>store.write(()=>{const row=store.get(table,task.id);if(row.status!=='awaiting_submit')return null;return store.update(table,task.id,patch);});
  let state;try{state=invoke('hc',['get',worker.terminal]);}catch{return;}
  if(!isProvider(state))return;
  if(nativeStatus(state)==='working'||Number.isSafeInteger(task.sendTurn)&&state.turn>task.sendTurn)return update({status:running,...(table==='tasks'?{stage:'doing'}:{})});
  if(!['idle','done'].includes(nativeStatus(state))||state.turn!==task.sendTurn||task.submitAttempted)return;
  let screen;try{screen=invoke('hc',['read',worker.terminal,'--json']).text;}catch{return;}
  if(!exactComposer(screen,prompt))return;
  // Recheck after reading, then claim the single key attempt across monitors.
  try{state=invoke('hc',['get',worker.terminal]);}catch{return;}
  if(!isProvider(state)||!['idle','done'].includes(nativeStatus(state))||state.turn!==task.sendTurn)return;
  const claimed=store.write(()=>{const current=store.get(table,task.id);if(current.status!=='awaiting_submit'||current.submitAttempted)return false;store.update(table,task.id,{submitAttempted:true});return true;});
  if(!claimed)return;
  try{
    const reply=invoke('hc',['keys',worker.terminal,...(worker.provider==='codex'?['right']:[]),'enter']);
    if(reply.status==='working')return update({status:running,...(table==='tasks'?{stage:'doing'}:{})});
  }catch{ /* Outcome is uncertain: retain the claim and never repeat input. */ }
}
