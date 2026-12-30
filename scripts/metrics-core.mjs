const number=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:undefined;
const percent=value=>number(value)!==undefined&&value<=100?value:undefined;
const text=value=>typeof value==='string'&&value.length<=120&&!/[\x00-\x1f\x7f]/.test(value)?value:undefined;
const effort=value=>['none','minimal','low','medium','high','xhigh','max'].includes(value)?value:undefined;
const stamp=value=>{if(value===null||value===undefined)return undefined;const date=new Date(typeof value==='number'?value*1000:value);return Number.isFinite(date.getTime())?date.toISOString():undefined;};
const context=(usedTokens,windowTokens,remainingPercent)=>{
  usedTokens=number(usedTokens);windowTokens=number(windowTokens)||undefined;remainingPercent=percent(remainingPercent);
  if(remainingPercent===undefined&&usedTokens!==undefined&&windowTokens)remainingPercent=Math.max(0,100-usedTokens/windowTokens*100);
  return usedTokens===undefined&&windowTokens===undefined&&remainingPercent===undefined?null:{...(usedTokens!==undefined?{usedTokens}:{}),...(windowTokens?{windowTokens}:{}),...(remainingPercent!==undefined?{remainingPercent}:{} )};
};
export function statuslineMetrics(provider,p={}){
  const c=p.context_window||{},remaining=percent(c.remaining_percentage)??(percent(c.used_percentage)!==undefined?100-c.used_percentage:undefined);
  const input=number(c.total_input_tokens)??(c.current_usage?['input_tokens','cache_read_input_tokens','cache_creation_input_tokens'].reduce((sum,key)=>sum+(number(c.current_usage[key])||0),0):undefined);
  const used=input!==undefined?input+(provider==='antigravity'?(number(c.total_output_tokens)||0):0):undefined;
  const limits=[];
  if(provider==='claude')for(const [key,windowMinutes]of [['five_hour',300],['seven_day',10080]]){
    const value=p.rate_limits?.[key],used=percent(value?.used_percentage);if(used!==undefined)limits.push({name:key,windowMinutes,remainingPercent:100-used,resetAt:stamp(value.resets_at)});
  }
  if(provider==='antigravity')for(const [key,value]of Object.entries(p.quota||{}).slice(0,12)){
    const fraction=number(value?.remaining_fraction);if(fraction===undefined||fraction>1||value.disabled)continue;
    limits.push({name:text(key)||'quota',remainingPercent:fraction*100,resetAt:stamp(value.reset_time)});
  }
  return {provider,source:'statusline',model:text(p.model?.display_name)||text(p.model?.id),modelID:text(p.model?.id),effort:effort(p.model?.effort||p.effort?.level),version:text(p.version),context:context(used,c.context_window_size,remaining),limits};
}
export function codexEventMetrics(event,previous={provider:'codex',source:'local-session',context:null,limits:[]}){
  if(event?.type==='session_meta')return {...previous,version:text(event.payload?.cli_version)||previous.version};
  if(event?.type==='turn_context'){
    const model=text(event.payload?.model);if(!model)return previous;
    return {...previous,model,effort:effort(event.payload?.effort),...(previous.model&&previous.model!==model?{context:null,limits:[]}:{})};
  }
  if(event?.type!=='event_msg'||event.payload?.type!=='token_count')return previous;
  const p=event.payload,result={...previous,observedAt:stamp(event.timestamp)||new Date().toISOString()};
  if(p.info){
    const used=number(p.info.last_token_usage?.total_tokens),window=number(p.info.model_context_window);
    // Codex's UI discounts a 12k baseline from its user-controllable window.
    // Retain the unmodified token counts alongside that normalized percentage.
    const remaining=used!==undefined&&window>12000?Math.round(Math.max(0,Math.min(100,(window-12000-Math.max(0,used-12000))/(window-12000)*100))):undefined;
    result.context=context(used,window,remaining);
  }
  if(p.rate_limits){
    result.limits=[];
    for(const key of ['primary','secondary']){const value=p.rate_limits[key],used=percent(value?.used_percent);if(used!==undefined)result.limits.push({name:key,windowMinutes:number(value.window_minutes),remainingPercent:100-used,resetAt:stamp(value.resets_at)});}
  }
  return result;
}
export function geminiHookMetrics(event,p={}){
  if(event==='BeforeModel')return {model:text(p.llm_request?.model)};
  if(event==='AfterModel'){
    const usage=p.llm_response?.usageMetadata||{};
    return {context:context(usage.promptTokenCount,undefined,undefined),lastResponseTokens:number(usage.totalTokenCount)};
  }
  return {};
}
export function cleanGeminiMetrics(value={}){
  return {...(text(value.model)?{model:text(value.model)}:{}),...(value.context?{context:context(value.context.usedTokens,undefined,undefined)}:{}),...(number(value.lastResponseTokens)!==undefined?{lastResponseTokens:value.lastResponseTokens}:{})};
}
export function geminiRecordedMetrics(record={}){
  const last=(Array.isArray(record.messages)?record.messages:[]).findLast(row=>row.type==='gemini'&&row.tokens);
  if(!last)return {};
  return {model:text(last.model),context:context(last.tokens.input,undefined,undefined),lastResponseTokens:number(last.tokens.total)};
}
