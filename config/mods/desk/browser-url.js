export function previewURL(value) {
  let url; try { url = new URL(String(value).trim()); } catch { throw Error('Enter a valid localhost URL'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname.toLowerCase())) throw Error('Use an HTTP(S) localhost, 127.0.0.1, or [::1] URL without credentials');
  return url.href;
}
