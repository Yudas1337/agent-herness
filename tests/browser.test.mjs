import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previewURL} from '../config/mods/desk/browser-url.js';
test('browser preview accepts loopback URLs and refuses unsafe or nonlocal destinations',()=>{
 for(const url of ['http://localhost:5173','http://127.0.0.1:3000/path','https://[::1]:443/'])assert.ok(previewURL(url).startsWith('http'));
 for(const url of ['javascript:alert(1)','file:///C:/Windows','https://example.com/','http://localhost.evil.invalid/','http://user:pass@localhost:3000','bad'])assert.throws(()=>previewURL(url));
});
