import { stateDir } from './environment.mjs';
import path from 'node:path';
import { DeskStore } from './store.mjs';
import { recordUsage } from './usage.mjs';
import {statuslineMetrics} from './metrics-core.mjs';
import {ProviderMetrics} from './provider-metrics.mjs';
let raw = ''; for await (const chunk of process.stdin) { raw += chunk; if (raw.length > 1048576) break; }
let store;
try {
  const p = JSON.parse(raw); const worker = process.argv[2];
  store = new DeskStore(path.join(stateDir, 'desk.sqlite'));
  const member=store.get('workers',worker),metrics=statuslineMetrics(member.provider,p);
  if(!['claude','antigravity'].includes(member.provider))throw Error('Unsupported statusline provider');
  new ProviderMetrics(store).save(member,metrics);
  if(member.provider==='claude'&&typeof p.session_id==='string'&&Number.isFinite(p.cost?.total_cost_usd))recordUsage(store, { worker, provider: 'claude', session: p.session_id, totalCostUSD: p.cost.total_cost_usd, inputTokens: p.context_window?.total_input_tokens, outputTokens: p.context_window?.total_output_tokens });
  console.log(`${member.name} | ${metrics.model||member.provider}${metrics.context?.remainingPercent!==undefined?' | context '+Math.round(metrics.context.remainingPercent)+'% left':''}${member.provider==='claude'&&Number.isFinite(p.cost?.total_cost_usd)?' | $'+p.cost.total_cost_usd.toFixed(2)+' API':''}`);
} catch { console.log('Agent Desk'); }
finally { store?.close(); }
