/* 練武功：把遊戲檔案存在手機裡，之後打開直接用存好的，不用每次重新下載。
   - 只管 quest/ 這一層（scope），冰火島其他頁面不受影響。
   - 每次打開：先用手機裡存的那一套讓遊戲馬上開始，同時在背景問 GitHub 有沒有新版。
     有任何檔案變了，就把整套新版存好（存完才換），下次打開就是新版；檢查失敗就照舊用舊的。
   - 英文題庫網站的錄音（english/a/）不預先下載，播過的才存，最多存 VMAX 個。
   - 新增或改檔案不用改這支程式：清單是從 index.html 裡的 <script src>、<link href> 讀出來的。 */
const APP='quest-app-',VOICE='quest-voice',VMAX=400,DONE='__complete__';
const BASE=new URL('./',self.location).href;            // .../quest/
const ROOT=BASE+'index.html';                            // 首頁存在這個名字下
const EXTRA=['frog.mp3'];                                // 程式裡才會抓的檔案
const pin=new Map();                                     // 這次開的頁面用哪一套（避免開到一半換版）

const assets=html=>{const s=new Set([ROOT,...EXTRA.map(f=>BASE+f)]);
  for(const m of html.matchAll(/<(?:script[^>]*\ssrc|link[^>]*\shref)="([^"]+)"/g)){const u=new URL(m[1],BASE);if(u.href.startsWith(BASE))s.add(u.href)}
  return[...s]};
const fresh=u=>fetch(u,{cache:'no-cache'}).then(async r=>{if(!r.ok||r.type!=='basic')throw new Error(u);   // 讀完內容才放，不佔著連線
  return new Response(await r.arrayBuffer(),{status:r.status,statusText:r.statusText,headers:r.headers})});
async function active(){const ks=(await caches.keys()).filter(k=>k.startsWith(APP)).sort().reverse();
  for(const k of ks){const c=await caches.open(k);if(await c.match(DONE))return k}return null}
const same=(a,b)=>!!a&&!!b&&(a.headers.get('etag')||a.headers.get('last-modified')||'x')===(b.headers.get('etag')||b.headers.get('last-modified')||'y');

/* 抓一套完整的新版；跟目前那套一樣就不動。全部成功才換。 */
let busy=null;
function refresh(){return busy||(busy=(async()=>{
  const cur=await active(),old=cur&&await caches.open(cur);
  const root=await fresh(ROOT),html=await root.clone().text(),list=assets(html);
  const got=[[ROOT,root],...await Promise.all(list.filter(u=>u!==ROOT).map(async u=>[u,await fresh(u)]))];
  if(old){const ok=await Promise.all(got.map(async([u,r])=>same(r,await old.match(u))));
    const had=new Set((await old.keys()).map(r=>r.url));had.delete(new URL(DONE,BASE).href);
    if(ok.every(Boolean)&&had.size===list.length&&list.every(u=>had.has(u)))return cur}
  const name=APP+Date.now(),c=await caches.open(name);
  for(const[u,r]of got)await c.put(u,r);
  await c.put(DONE,new Response('ok'));
  for(const k of await caches.keys())if(k.startsWith(APP)&&k!==name&&k!==cur)await caches.delete(k);
  if(cur)setTimeout(()=>caches.delete(cur),60000);       // 舊的留一分鐘給正在開的頁面
  return name})().catch(()=>null).finally(()=>{busy=null}))}

self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(refresh())});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));

async function voice(req){const c=await caches.open(VOICE),hit=await c.match(req);if(hit)return hit;
  const r=await fetch(req);if(r.ok&&r.type==='basic'){await c.put(req,r.clone());const ks=await c.keys();for(let i=0;i<ks.length-VMAX;i++)await c.delete(ks[i])}return r}

async function page(e){e.waitUntil(refresh());           // 背景看有沒有新版，下次打開生效
  const name=await active(),r=name&&await(await caches.open(name)).match(ROOT);
  if(!r)return fetch(e.request);                         // 還沒存好（第一次）就照常下載
  if(e.resultingClientId)pin.set(e.resultingClientId,name);
  return r}

async function file(e,u){const name=pin.get(e.clientId)||await active();
  if(name){const r=await(await caches.open(name)).match(u);if(r)return r}
  return fetch(e.request)}                               // 清單外的檔案照常下載

self.addEventListener('fetch',e=>{const q=e.request;if(q.method!=='GET')return;
  const u=new URL(q.url);
  if(q.mode==='navigate'){if(u.href.split(/[?#]/)[0]===BASE||u.href.split(/[?#]/)[0]===ROOT)e.respondWith(page(e).catch(()=>fetch(q)));return}
  if(u.origin===location.origin&&/\/english\/a\/.+\.mp3$/.test(u.pathname)){e.respondWith(voice(q).catch(()=>fetch(q)));return}
  if(u.href.startsWith(BASE)&&!u.pathname.endsWith('/sw.js')){const k=u.origin+u.pathname+u.search;e.respondWith(file(e,k).catch(()=>fetch(q)))}});
