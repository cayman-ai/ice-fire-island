// 國中英文自學題庫：邀請碼加密工具（邀請碼不寫進 repo，用環境變數帶入）
// 加密：INVITE=邀請碼 node scripts/english-lock.mjs lock 原始檔.html english/index.html
// 解密：INVITE=邀請碼 node scripts/english-lock.mjs unlock english/index.html 原始檔.html
// 國文站：加密時多帶 GATE=./chinese-gate.html，輸出到 chinese/index.html
// 換邀請碼：先用舊碼 unlock，再用新碼 lock。
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { webcrypto as c } from 'node:crypto';

const ITER = 2000000;
const [mode, src, dst] = process.argv.slice(2);
const code = process.env.INVITE;
if (!code || !src || !dst || !['lock', 'unlock'].includes(mode)) {
  console.error('用法：INVITE=邀請碼 node scripts/english-lock.mjs lock|unlock 來源 輸出');
  process.exit(1);
}
const b64 = (u) => Buffer.from(u).toString('base64');
async function key(salt, iter) {
  const k = await c.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
  return c.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
if (mode === 'lock') {
  const salt = c.getRandomValues(new Uint8Array(16));
  const iv = c.getRandomValues(new Uint8Array(12));
  const data = await c.subtle.encrypt({ name: 'AES-GCM', iv }, await key(salt, ITER), gzipSync(readFileSync(src), { level: 9 }));
  const box = JSON.stringify({ iter: ITER, salt: b64(salt), iv: b64(iv), data: b64(data) });
  const gate = readFileSync(new URL(process.env.GATE || './english-gate.html', import.meta.url), 'utf8');
  writeFileSync(dst, gate.replace('/*BOX*/null', () => box));
} else {
  const box = JSON.parse(readFileSync(src, 'utf8').match(/const BOX = (\{.*\});/)[1]);
  const un = (s) => Buffer.from(s, 'base64');
  const out = await c.subtle.decrypt({ name: 'AES-GCM', iv: un(box.iv) }, await key(un(box.salt), box.iter), un(box.data));
  writeFileSync(dst, gunzipSync(Buffer.from(out)));
}
console.log('完成：' + dst);
