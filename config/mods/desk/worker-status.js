import {div} from 'gpui-kit';
import {C,STATUS} from './ui.js';
import {t} from './i18n.js';
export const statusColor=status=>({working:C.green,idle:C.cyan,done:C.lime,blocked:C.orange,awaiting_submit:C.orange,error:C.red,starting:C.purple,unreported:C.purple,offline:C.muted}[status]||C.muted);
export const statusBadge=status=>div().px(7).py(3).rounded(3).bg(statusColor(status)).text_color(C.onAccent).font_bold().text_size(10).child(t(status==='awaiting_submit'?'MENUNGGU SUBMIT':STATUS[status]||'SESI'));
