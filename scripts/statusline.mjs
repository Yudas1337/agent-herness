import { stateDir } from './environment.mjs';
import path from 'node:path';
import { DeskStore } from './store.mjs';
import { root } from './environment.mjs';
import { recordUsage } from './usage.mjs';
let raw = ''; for await (const chunk of process.stdin) { raw += chunk; if (raw.length > 1048576) break; }
let store;
try {
  const p = JSON.parse(raw); const worker = process.argv[2];
  if (typeof p.session_id !== 'string' || !Number.isFinite(p.cost?.total_cost_usd)) throw Error('No metadata');
  store = new DeskStore(path.join(stateDir, 'desk.sqlite'));
  recordUsage(store, { worker, provider: 'claude', session: p.session_id, totalCostUSD: p.cost.total_cost_usd, inputTokens: p.context_window?.total_input_tokens, outputTokens: p.context_window?.total_output_tokens });
  const name = store.get('workers', worker).name;
  console.log(`${name} | ${p.model?.display_name || 'Claude'} | $${p.cost.total_cost_usd.toFixed(2)} API | in ${p.context_window?.total_input_tokens || 0} out ${p.context_window?.total_output_tokens || 0}`);
} catch { console.log('Agent Desk | Claude Code'); }
finally { store?.close(); }
