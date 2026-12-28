/* 聚寶盆・算自己的組合：讀 own/data/ 的官方月報酬，在瀏覽器裡算。照過去經驗推算，不是預測。 */
{
const $=i=>document.getElementById(i);
const pct=(x,d=0)=>(x*100).toFixed(d).replace(/\.0+$/,'')+'%';
const wan=x=>{const v=x/10000;return(v>=100?Math.round(v).toLocaleString('zh-TW'):v.toFixed(v>=10?0:1))+' 萬'};
const fmt=x=>Math.round(x).toLocaleString('zh-TW');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BASE='own/data/';
const KIND={s:'股票',e:'ETF',b:'債券 ETF'};

/* 邀請碼：跟聚寶盆同一組（只存 SHA-256 前 16 碼） */
const CODES=['625df624f8d7ccd7'];
async function h16(s){try{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s.trim().toLowerCase()));return Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,16)}catch(e){return ''}}
function unlocked(){try{return CODES.includes(localStorage.getItem('pfcalc_ok'))}catch(e){return false}}
function showApp(){$('gate').hidden=true;$('app').hidden=false;boot()}
$('gateForm').addEventListener('submit',async e=>{e.preventDefault();const h=await h16($('code').value);
 if(CODES.includes(h)){try{localStorage.setItem('pfcalc_ok',h)}catch(e){}showApp()}else $('gateMsg').textContent='邀請碼不對，請再確認一次。'});

/* 資料 */
let META=null,EST=null;const SH={};
const key=c=>c.startsWith('00')?c.slice(0,4):c.slice(0,2);
async function getJ(u){const r=await fetch(u,{cache:'no-cache'});if(!r.ok)throw new Error(u);return r.json()}
async function series(c){const k=key(c);if(!SH[k])SH[k]=await getJ(BASE+'h/'+k+'.json');return SH[k][c]}
function find(q){q=String(q||'').trim();if(!q||!META)return null;const t=q.split(/\s+/)[0].toUpperCase();
 if(META.codes[t])return t;const C=Object.keys(META.codes);
 return C.find(c=>META.codes[c][0]===q)||C.find(c=>META.codes[c][0].includes(q))||null}
const close=c=>META.codes[c]&&META.codes[c][6];

/* 貼上庫存 → 自動填 */
const Z2H=s=>s.replace(/[\uFF01-\uFF5E]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0)).replace(/\u3000/g,' ');
function parseLine(raw,unit){
 let s=Z2H(raw).replace(/(\d),(?=\d{3}\b)/g,'$1').trim();
 if(!/\d/.test(s))return null;
 let d='';const dm=/(買進|買入|購入|買於|買)?\s*(\d{3,4})\s*[\/\-.年]\s*(\d{1,2})(?:\s*[\/\-.月]\s*(\d{1,2})\s*日?)?\s*月?/.exec(s);
 if(dm&&(dm[1]||dm[2].length===4||dm[4])){let y=+dm[2];if(y<1911)y+=1911;const mo=+dm[3];if(y>=1990&&mo>=1&&mo<=12){d=`${y}-${String(mo).padStart(2,'0')}`;s=s.slice(0,dm.index)+' '+s.slice(dm.index+dm[0].length)}}
 const C=META.codes;let code=null,at=-1,len=0;
 const re=/(?:^|[^0-9A-Za-z])(\d{4}|00\d{2,4}[A-Za-z]?)(?![0-9A-Za-z])/g;let m;
 while((m=re.exec(s))){const t=m[1].toUpperCase(),i=m.index+m[0].length-m[1].length,after=s.slice(i+m[1].length).trimStart();
  if(C[t]&&!/^(股|張|元|萬)/.test(after)){code=t;at=i;len=m[1].length;break}}
 if(!code){let best='';for(const c in C){const n=C[c][0];if(n.length>=2&&n.length>best.length&&s.includes(n)){best=n;code=c}}if(code){at=s.indexOf(best);len=best.length}}
 if(!code)return{bad:raw};
 let rest=(s.slice(0,at)+' '+s.slice(at+len)).replace(new RegExp(C[code][0].replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'g'),' ');
 const px=close(code),mul=u=>/萬/.test(u||'')?1e4:1;let cost=null,mkt=null,shares=null,amt=null,perCost=null;
 rest=rest.replace(/(總成本|成本總額|投資成本|付出成本|總額|成本|均價|平均價|買進價|市值|現值|金額)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*(萬元|萬|元)?/g,(_,k,v,u)=>{v=parseFloat(v)*mul(u);
  if(/市值|現值/.test(k))mkt=v;else if(/^(成本|均價|平均價|買進價)$/.test(k))perCost=v;else if(k==='金額')amt=v;else cost=v;return ' '});
 const nums=[];const nr=/(\d+(?:\.\d+)?)\s*(張|股|萬元|萬|元)?/g;let k;
 while((k=nr.exec(rest)))nums.push({v:parseFloat(k[1]),u:k[2]||''});
 for(const x of nums){if(x.u==='張'&&shares==null)shares=x.v*1000;else if(x.u==='股'&&shares==null)shares=x.v;else if(x.u&&amt==null)amt=x.v*mul(x.u)}
 const free=nums.filter(x=>!x.u);
 if(perCost!=null){if(shares!=null&&perCost<px*20)cost=shares*perCost;else if(cost==null)cost=perCost}
 if(shares==null&&mkt==null&&amt==null&&free.length){
  let hit=null;if(free.length>1)for(const a of free)for(const b of free)if(!hit&&a!==b&&a.v>0&&Math.abs(b.v/(a.v*px)-1)<0.06)hit=[a,b];
  if(hit){shares=hit[0].v;mkt=hit[1].v}else if(unit==='sh')shares=free[0].v;else amt=free[0].v}
 let a=mkt??(shares!=null?shares*px:amt??null),how=[];
 if(mkt!=null)how.push(`市值 ${fmt(mkt)} 元`);else if(shares!=null)how.push(`${fmt(shares)} 股 × ${px} 元`);
 if(a==null&&cost!=null){a=cost;how.push('沒寫股數，先用成本當現在市值（不準）')}
 if(a==null)return{bad:raw};
 return{code,a,k:cost,d,how:how.join('')}}
$('parse').addEventListener('click',()=>{if(!META)return;const ok={},bad=[];
 for(const line of $('paste').value.split(/\r?\n/)){const r=parseLine(line,$('unit').value);if(!r)continue;if(r.bad){bad.push(r.bad.trim());continue}
  const o=ok[r.code];if(o){o.a+=r.a;o.how='';o.k=(o.k!=null&&r.k!=null)?o.k+r.k:null;if(o.d!==r.d)o.d=o.d&&r.d?(o.d<r.d?o.d:r.d):''}else ok[r.code]={a:r.a,how:r.how,k:r.k,d:r.d}}
 const n=Object.keys(ok).length;
 if(n){rows=rows.filter(r=>r.t==='b').concat(Object.entries(ok).map(([c,x])=>({t:'s',q:c+' '+META.codes[c][0],a:Math.round(x.a),how:x.how,k:x.k!=null?Math.round(x.k):'',d:x.d||''})));draw();save()}
 $('got').innerHTML=(n?`<b>看懂 ${n} 檔，已經填到下面</b>，數字不對可以直接改。股數用 ${esc(META.asOf)} 收盤價換成現在市值。`:'<span class="bad">一檔都沒看懂。</span>')+
  (bad.length?`<br><span class="bad">看不懂的 ${bad.length} 行：</span>${bad.slice(0,6).map(esc).join('、')}${bad.length>6?'…':''}（請確認有寫代號或名稱，還有股數或金額）`:'')});

/* 輸入列 */
const SAMPLE=[{t:'s',q:'0050 元大台灣50',a:600000},{t:'s',q:'2330 台積電',a:200000},{t:'s',q:'00720B 元大投資級公司債',a:100000},{t:'b',n:'某公司債',c:2,p:100,m:'2030-12-31',f:1,a:100000}];
let rows=[];
function load(){try{const s=JSON.parse(localStorage.getItem('pfown_in')||'null');if(s&&Array.isArray(s.rows)){rows=s.rows;if(s.y!=null)$('y').value=s.y;if(s.H!=null)$('H').value=s.H;return}}catch(e){}rows=SAMPLE.map(r=>({...r}))}
function save(){try{localStorage.setItem('pfown_in',JSON.stringify({rows,y:$('y').value,H:$('H').value}))}catch(e){}}
function draw(){
 $('rows').innerHTML=rows.map((r,i)=>r.t==='s'
  ?`<tr><td><input id="q${i}" list="dl" autocomplete="off" placeholder="代號或名稱" value="${esc(r.q||'')}" aria-label="第 ${i+1} 檔"><div class="bond"><label>總成本（可不填）<input id="k${i}" inputmode="numeric" value="${esc(r.k??'')}"></label><label>買進年月（可不填）<input id="d${i}" type="month" value="${esc(r.d||'')}"></label></div></td><td style="width:38%"><input id="a${i}" inputmode="numeric" placeholder="現在市值（元）" value="${esc(r.a??'')}" aria-label="第 ${i+1} 檔現在市值">${r.how?`<small>${esc(r.how)}</small>`:''}</td><td style="width:40px"><button type="button" class="x2" data-del="${i}" aria-label="刪掉第 ${i+1} 檔">×</button></td></tr>`
  :`<tr><td><input id="n${i}" placeholder="債券名稱（自己看得懂就好）" value="${esc(r.n||'')}" aria-label="債券名稱"><div class="bond">
    <label>票面利率 %<input id="c${i}" type="number" step="0.01" inputmode="decimal" value="${esc(r.c??'')}"></label>
    <label>買進價格（每百元）<input id="p${i}" type="number" step="0.01" inputmode="decimal" value="${esc(r.p??'')}"></label>
    <label>到期日<input id="m${i}" type="date" value="${esc(r.m||'')}"></label>
    <label>一年付息<select id="f${i}"><option value="1"${r.f==1?' selected':''}>1 次</option><option value="2"${r.f==2?' selected':''}>2 次</option><option value="4"${r.f==4?' selected':''}>4 次</option></select></label></div></td>
   <td style="width:38%"><input id="a${i}" inputmode="numeric" placeholder="金額（元）" value="${esc(r.a??'')}" aria-label="債券金額"></td><td style="width:40px"><button type="button" class="x2" data-del="${i}" aria-label="刪掉這張債券">×</button></td></tr>`).join('')}
const upd=e=>{const m=/^([qnacpmfkd])(\d+)$/.exec(e.target.id);if(!m)return;const r=rows[+m[2]];r[m[1]]=e.target.value;if(m[1]==='a'||m[1]==='q')r.how='';save()};
$('rows').addEventListener('input',upd);$('rows').addEventListener('change',upd);
$('rows').addEventListener('click',e=>{const d=e.target.closest('[data-del]');if(!d)return;rows.splice(+d.dataset.del,1);draw();save()});
$('addS').addEventListener('click',()=>{rows.push({t:'s',q:'',a:''});draw();save();$('q'+(rows.length-1)).focus()});
$('addB').addEventListener('click',()=>{rows.push({t:'b',n:'',c:'',p:100,m:'',f:1,a:''});draw();save();$('n'+(rows.length-1)).focus()});
['y','H'].forEach(k=>$(k).addEventListener('input',save));

/* 到期殖利率：用買進價格算，抱到到期的年報酬（年複利）。你填的是報價，另加應計利息才是實付。 */
function ytm(c,P,mat,f){const T=(mat-new Date())/(365.25*864e5);if(!(T>0)||!(P>0)||!(c>=0))return null;
 const pv=y=>{let s=100*Math.pow(1+y/f,-f*T);for(let t=t1;t<=T+1e-9;t+=p1)s+=c/f*Math.pow(1+y/f,-f*t);return s};
 const p1=1/f,t1=(T%p1)>1e-9?T%p1:p1,dirty=P+c/f*(1-t1/p1);
 let lo=-0.9,hi=1.5;for(let k=0;k<200;k++){const m=(lo+hi)/2;if(pv(m)>dirty)lo=m;else hi=m}const y=(lo+hi)/2;return{y:Math.pow(1+y/f,f)-1,T}}

const num=s=>parseFloat(String(s??'').replace(/[,\s元]/g,''));
async function calc(){
 const y=num($('y').value)/100,H=Math.round(num($('H').value)),err=[];
 if(!(y>=0&&y<=0.5))err.push('每年想賺幾 % 請填 0～50');if(!(H>=1&&H<=15))err.push('年數請填 1～15');
 const it=[];
 for(const r of rows){const a=num(r.a);
  if(r.t==='s'){if(!String(r.q||'').trim()&&!(a>0))continue;const c=find(r.q);
   if(!c){err.push(`找不到「${r.q}」，請填上市櫃代號（例如 2330、0050）`);continue}
   if(!(a>0)){err.push(`${c} 的金額請填大於 0 的數字`);continue}
   const k=num(r.k);it.push({t:'s',code:c,a,meta:META.codes[c],k:k>0?k:null,d:r.d||''})}
  else{const c=num(r.c),p=num(r.p),m=r.m?new Date(r.m+'T00:00:00'):null,f=+r.f||1;
   if(!(a>0)&&!m)continue;const Y=m?ytm(c,p,m,f):null;
   if(!Y){err.push(`債券「${r.n||'未命名'}」請填好票面利率、買進價格、還沒到的到期日`);continue}
   if(!(a>0)){err.push(`債券「${r.n||'未命名'}」的金額請填大於 0 的數字`);continue}
   it.push({t:'b',name:r.n||'自己買的債券',a,Y,k:a,d:''})}}
 if(!it.length)err.push('至少填一檔');
 $('err').textContent=err.join('；');if(err.length)return null;
 const S=await Promise.all(it.map(x=>x.t==='s'?series(x.code):null)),M=await series('0050');
 const ends=S.filter(Boolean).map(s=>s[0]+s.length-2),starts=S.filter(Boolean).map(s=>s[0]);
 const t0=Math.max(M[0],...starts),t1=Math.min(M[0]+M.length-2,...ends),T=t1-t0+1;
 if(T<36){$('err').textContent=`這幾檔一起都有資料的只有 ${Math.max(T,0)} 個月，太短了，算不準。可以把比較晚上市的那檔拿掉再試。`;return null}
 const tot=it.reduce((s,x)=>s+x.a,0),p=new Float64Array(T),m=new Float64Array(T);
 for(let t=0;t<T;t++)m[t]=M[t0+t-M[0]+1]/1e4;
 it.forEach((x,j)=>{x.w=x.a/tot;const s=S[j],r=new Float64Array(T);
  if(s){for(let t=0;t<T;t++)r[t]=s[t0+t-s[0]+1]/1e4;x.n=s.length-1;x.from=META.months[s[0]]}
  else{const g=Math.pow(1+x.Y.y,1/12)-1;r.fill(g)}
  x.r=r;for(let t=0;t<T;t++)p[t]+=x.w*r[t];x.st=stats(r,m)});
 const st=stats(p,m),bt=bootLump(p,H,y,10000,202),e=Float64Array.from(bt.sums).sort(),Q=f=>e[Math.min(e.length-1,Math.floor(f*(e.length-1)))];
 const V=Math.exp(Q(.5))*tot,hasK=it.some(x=>x.t==='s'&&x.k),C=it.reduce((s,x)=>s+(x.k||x.a),0);let irr=null;
 if(hasK&&it.every(x=>!(x.t==='s'&&x.k)||x.d)){const now=new Date(),cf=it.map(x=>{const t=x.t==='s'&&x.k?(new Date(x.d+'-01T00:00:00')-now)/(365.25*864e5):0;return[Math.min(t,0),-(x.k||x.a)]});cf.push([H,V]);
  const npv=r=>cf.reduce((s,[t,v])=>s+v*Math.pow(1+r,-t),0);let lo=-0.99,hi=3;if(npv(lo)*npv(hi)<0){for(let i=0;i<200;i++){const m=(lo+hi)/2;if(npv(m)>0)lo=m;else hi=m}irr=(lo+hi)/2}}
 return{V,C,hasK,irr,y,H,it,tot,st,prob:bt.p,exp:Math.exp(Q(.5)/H)-1,p10:Math.exp(Q(.1)),p50:Math.exp(Q(.5)),p90:Math.exp(Q(.9)),T,from:META.months[t0],to:META.months[t1]}}

function render(R){
 const per=R.from.replace('-','/')+'～'+R.to.replace('-','/');
 $('big').innerHTML=`照過去經驗推算，從今天再放 ${R.H} 年，普通情況每年大約賺 <b>${pct(R.exp,1)}</b>`;
 $('money').innerHTML=`現在市值 ${wan(R.tot)} 放 ${R.H} 年 → 普通情況大約變成 <b>${wan(R.p50*R.tot)}</b>（運氣差約 ${wan(R.p10*R.tot)}，運氣好約 ${wan(R.p90*R.tot)}）`;
 $('cost').hidden=!R.hasK;if(R.hasK)$('cost').innerHTML=`<b>跟你的成本比：</b>總成本 ${wan(R.C)} → ${R.H} 年後普通情況約 ${wan(R.V)}，總共賺 <b>${pct(R.V/R.C-1,1)}</b>`+(R.irr!=null?`；從你買進到 ${R.H} 年後，每年大約賺 <b>${pct(R.irr,1)}</b>。`:'。（每檔填上買進年月，就能算從買進那天起每年賺幾 %。）')+(R.it.some(x=>x.t==='s'&&!x.k)?'<br><small>沒填成本的，用現在市值當成本。</small>':'');
 $('chance').hidden=false;$('prob').textContent=`${Math.round(R.prob*10)}/10`;
 $('probTxt').textContent=`想要每年賺 ${pct(R.y,1)}：10 次裡大約有 ${Math.round(R.prob*10)} 次做得到（${pct(R.prob)}）`;
 $('per').textContent=` 這次用的是 ${per} 的紀錄`+(R.T<60?'，不到 5 年，比較不可靠。':'。');
 $('mix').innerHTML=R.it.slice().sort((a,b)=>b.w-a.w).map(x=>{
  if(x.t==='b')return`<tr><td class="code">債券</td><td>${esc(x.name)}<small>抱到到期</small></td><td class="num">${pct(x.w)}</td><td class="num">${pct(x.Y.y,2)}</td></tr>`;
  const [nm,,k]=x.meta,short=x.n<60?`<br><span class="warn" style="font-size:12.5px">只有 ${Math.floor(x.n/12)} 年 ${x.n%12} 個月資料，比較不可靠</span>`:'';
  return`<tr><td class="code">${esc(x.code)}</td><td>${esc(nm)}<small>${KIND[k]}</small>${short}</td><td class="num">${pct(x.w)}</td><td class="num">${pct(x.st.cagr,1)}</td></tr>`}).join('');
 $('risk').innerHTML=`<b>最慘的時候：</b>${per} 這段，這個組合曾經從高點跌掉 ${pct(-R.st.mdd,0)}。<br><b>跟大盤一起動的程度：</b>${R.st.beta.toFixed(2)}（1 表示大盤跌 10% 它也跌 10%；0.5 表示大概跌 5%；大盤用 0050 代表）。`;
 let ey=0,w=0;R.it.forEach(x=>{const E=x.t==='s'&&x.meta[2]==='s'&&EST&&EST.est[x.code];if(E&&E[1]>0){ey+=x.w*E[0]/E[1];w+=x.w}});
 $('ref').innerHTML=w>0?`<b>另一個參考：</b>股票部分用料敵機先 ${esc(EST.year)} 年預估 EPS ÷ 股價，大約是 ${pct(ey/w,1)}（公司一年賺的錢占股價的比例，不算進上面的推算）。`:'';
 $('meta').textContent=` 資料到 ${META.asOf}。`;
 $('more').hidden=false}
function clear(){$('cost').hidden=true;$('big').textContent='左邊有地方要改一下，改好再按「算給我看」。';$('money').textContent='';$('chance').hidden=true;$('more').hidden=true;$('per').textContent=''}

async function run(){$('err').textContent='';$('load').hidden=false;$('load').textContent='計算中…';
 try{const R=await calc();if(R)render(R);else clear()}catch(e){$('err').textContent='資料讀取失敗，請重新整理再試。'}
 $('load').hidden=true}
let booted=false;
async function boot(){if(booted)return;booted=true;load();draw();
 try{META=await getJ(BASE+'meta.json');try{EST=await getJ(BASE+'est.json')}catch(e){EST=null}}
 catch(e){$('load').textContent='資料載入失敗，請重新整理再試。';return}
 $('dl').innerHTML=Object.entries(META.codes).map(([c,v])=>`<option value="${esc(c+' '+v[0])}"></option>`).join('');
 $('load').hidden=true;run()}
$('form').addEventListener('submit',e=>{e.preventDefault();run()});
if(unlocked())showApp();
}
