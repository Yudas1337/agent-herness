// Persist neither hook payloads nor conversation text: send only numeric/model metadata.
import { sendGeminiEvent } from './gemini-bridge.mjs';
import {geminiHookMetrics,geminiRecordedMetrics} from './metrics-core.mjs';
import {readFileSync,statSync} from 'node:fs';
import path from 'node:path';
const event=process.argv[2];let metrics;
if(['BeforeModel','AfterAgent','SessionStart'].includes(event)){
  let raw='',oversized=false;for await(const chunk of process.stdin){if(!oversized){raw+=chunk;if(raw.length>8*1024*1024){oversized=true;raw='';}}}
  if(!oversized)try{
    const p=JSON.parse(raw);metrics=geminiHookMetrics(event,p);
    if(event!=='BeforeModel'&&typeof p.transcript_path==='string'&&path.isAbsolute(p.transcript_path)&&statSync(p.transcript_path).size<=16*1024*1024){const record=JSON.parse(readFileSync(p.transcript_path,'utf8'));if(record.sessionId===p.session_id)metrics={...metrics,...geminiRecordedMetrics(record)};}
  }catch{}
}else process.stdin.resume();
await sendGeminiEvent(process.env.AGENT_DESK_GEMINI_PIPE,event,metrics);
process.stdout.write('{}\n');
