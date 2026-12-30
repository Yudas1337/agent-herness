import {div} from 'gpui-kit';
import {v_flex,h_flex} from 'gpui-base';
import {closeOverlay,props} from 'herdr';
import {C,small,button} from './ui.js';
import {t} from './i18n.js';
export function permissionForm(view,cx){
  return v_flex().size_full().p(22).gap(16).bg(C.bg).text_color(C.text)
    .child(div().text_size(20).font_bold().child(t('PERMISSION SESI BARU')))
    .child(small(t('Default Codex untuk worker dan coordinator baru. Sesi yang sedang berjalan tidak berubah.')))
    .child(h_flex().gap(8).flex_wrap().children([['ask',t('Minta izin')],['full-access','Full Access']].map(([mode,label])=>button('permission-'+mode,label,(_e,cx)=>{view.permissionMode=mode;cx.notify();},view.permissionMode===mode))))
    .child(div().whitespace_normal().text_size(12).text_color(C.muted).child(t('Full Access mengizinkan akses file di luar workspace, jaringan, dan perintah tanpa dialog persetujuan Codex.')))
    .when(Boolean(view.error),el=>el.child(small(t(view.error))))
    .child(div().flex_1())
    .child(h_flex().gap(8).justify_end().child(button('permission-close',t('Batal'),()=>closeOverlay(props().overlay))).child(button('permission-save',t('SIMPAN'),(_e,cx)=>{if(view.permissionMode&&!view.busy)view.action(cx,'permission-save',{codex:view.permissionMode},true);},true)));
}
