import { shared, setShared } from 'herdr';
import { translate, normalizeLocale } from './i18n-core.js';
export const locale = () => normalizeLocale(shared('desk.locale'));
export const t = text => translate(text, locale());
export function setLocale(value) {
  if (value !== 'en' && value !== 'id') throw Error('Unsupported interface language');
  setShared('desk.locale', value);
}
