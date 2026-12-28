/* 聚寶盆・算自己的組合：讀 own/data/ 的官方月報酬，在瀏覽器裡算。歷史回測，不是投資建議。 */
{
const $=i=>document.getElementById(i);
const pct=(x,d=0)=>(x*100).toFixed(d).replace(/\.0+$/,'')+'%';
const wan=x=>{const v=x/10000;return(v>=100?Math.round(v).toLocaleString('zh-TW'):v.toFixed(v>=10?0:1))+' 萬'};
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

/* 輸入列 */
const SAMPLE=[{t:'s',q:'0050 元大台灣50',a:600000},{t:'s',q:'2330 台積電',a:200000},{t:'s',q:'00720B 元大投資級公司債',a:100000},{t:'b',n:'某公司債',c:2,p:100,m:'2030-12-31',f:1,a:100000}];
let rows=[];
function load(){try{const s=JSON.parse(localStorage.getItem('pfown_in')||'null');if(s&&Array.isArray(s.rows)){rows=s.rows;if(s.y!=null)$('y').value=s.y;if(s.H!=null)$('H').value=s.H;return false}}catch(e){}rows=SAMPLE.map(r=>({...r}));return true}
function save(){try{localStorage.setItem('pfown_in',JSON.stringify({rows,y:$('y').value,H:$('H').value}))}catch(e){}}
function draw(){
 $('rows').innerHTML=rows.map((r,i)=>r.t==='s'
  ?`<tr><td><input id="q${i}" list="dl" autocomplete="off" placeholder="例：2330 或 台積電" value="${esc(r.q||'')}" aria-label="第 ${i+1} 檔代號或名稱"></td><td><input id="a${i}" inputmode="numeric" value="${esc(r.a??'')}" aria-label="第 ${i+1} 檔金額"></td><td><button type="button" class="x2" data-del="${i}" aria-label="刪掉第 ${i+1} 檔">×</button></td></tr>`
  :`<tr><td><input id="n${i}" placeholder="債券名稱（自己看得懂就好）" value="${esc(r.n||'')}" aria-label="債券名稱"><div class="bond">
    <label>票面利率 %<input id="c${i}" type="number" step="0.01" inputmode="decimal" value="${esc(r.c??'')}"></label>
    <label>買進價格（每百元）<input id="p${i}" type="number" step="0.01" inputmode="decimal" value="${esc(r.p??'')}"></label>
    <label>到期日<input id="m${i}" type="date" value="${esc(r.m||'')}"></label>
    <label>一年付息<select id="f${i}"><option value="1"${r.f==1?' selected':''}>1 次</option><option value="2"${r.f==2?' selected':''}>2 次</option><option value="4"${r.f==4?' selected':''}>4 次</option></select></label></div></td>
   <td><input id="a${i}" inputmode="numeric" value="${esc(r.a??'')}" aria-label="債券金額"></td><td><button type="button" class="x2" data-del="${i}" aria-label="刪掉這張債券">×</button></td></tr>`).join('')}
$('rows').addEventListener('input',e=>{const m=/^([qnacpmf])(\d+)$/.exec(e.target.id);if(!m)return;const r=rows[+m[2]];r[m[1]]=e.target.value;save()});
$('rows').addEventListener('change',e=>{const m=/^([qnacpmf])(\d+)$/.exec(e.target.id);if(!m)return;rows[+m[2]][m[1]]=e.target.value;save()});
$('rows').addEventListener('click',e=>{const d=e.target.closest('[data-del]');if(!d)return;rows.splice(+d.dataset.del,1);draw();save()});
$('addS').addEventListener('click',()=>{rows.push({t:'s',q:'',a:''});draw();save();$('q'+(rows.length-1)).focus()});
$('addB').addEventListener('click',()=>{rows.push({t:'b',n:'',c:'',p:100,m:'',f:1,a:''});draw();save();$('n'+(rows.length-1)).focus()});
['y','H'].forEach(k=>$(k).addEventListener('input',save));

/* 到期殖利率：用買進價格算，抱到到期的年報酬（年複利） */
function ytm(c,P,mat,f){const T=(mat-new Date())/(365.25*864e5);if(!(T>0)||!(P>0)||!(c>=0))return null;
 const pv=y=>{let s=100*Math.pow(1+y/f,-f*T);for(let t=t1;t<=T+1e-9;t+=p1)s+=c/f*Math.pow(1+y/f,-f*t);return s};
 const p1=1/f,t1=(T%p1)>1e-9?T%p1:p1,dirty=P+c/f*(1-t1/p1); /* 你填的是報價（不含應計利息），加上應計利息才是實付 */
 let lo=-0.9,hi=1.5;for(let k=0;k<200;k++){const m=(lo+hi)/2;if(pv(m)>dirty)lo=m;else hi=m}const y=(lo+hi)/2;return{y:Math.pow(1+y/f,f)-1,T}}

const num=s=>parseFloat(String(s??'').replace(/[,\s元]/g,''));
async function calc(){
 const y=num($('y').value)/100,H=Math.round(num($('H').value)),err=[];
 if(!(y>=0&&y<=0.5))err.push('目標年化報酬率請填 0～50');if(!(H>=1&&H<=15))err.push('持有年數請填 1～15');
 const it=[];
 for(const r of rows){const a=num(r.a);
  if(r.t==='s'){if(!String(r.q||'').trim()&&!(a>0))continue;const c=find(r.q);
   if(!c){err.push(`找不到「${r.q}」，請填上市櫃代號（例如 2330、0050）`);continue}
   if(!(a>0)){err.push(`${c} 的金額請填大於 0 的數字`);continue}
   it.push({t:'s',code:c,a,meta:META.codes[c]})}
  else{const c=num(r.c),p=num(r.p),m=r.m?new Date(r.m+'T00:00:00'):null,f=+r.f||1;
   if(!(a>0)&&!m)continue;const Y=m?ytm(c,p,m,f):null;
   if(!Y){err.push(`債券「${r.n||'未命名'}」請填好票面利率、買進價格、還沒到的到期日`);continue}
   if(!(a>0)){err.push(`債券「${r.n||'未命名'}」的金額請填大於 0 的數字`);continue}
   it.push({t:'b',name:r.n||'自己買的債券',a,Y})}}
 if(!it.length)err.push('至少填一檔');
 $('err').textContent=err.join('；');if(err.length)return null;
 const S=await Promise.all(it.map(x=>x.t==='s'?series(x.code):null)),M=await series('0050');
 const ends=S.filter(Boolean).map(s=>s[0]+s.length-2),starts=S.filter(Boolean).map(s=>s[0]);
 const t0=Math.max(M[0],...starts),t1=Math.min(M[0]+M.length-2,...ends),T=t1-t0+1;
 if(T<36){$('err').textContent=`這幾檔一起都有資料的只有 ${Math.max(T,0)} 個月，太短了，算不準。可以把上市比較晚的那檔拿掉再試。`;return null}
 const tot=it.reduce((s,x)=>s+x.a,0),p=new Float64Array(T),m=new Float64Array(T);
 for(let t=0;t<T;t++)m[t]=M[t0+t-M[0]+1]/1e4;
 it.forEach((x,j)=>{x.w=x.a/tot;const s=S[j],r=new Float64Array(T);
  if(s){for(let t=0;t<T;t++)r[t]=s[t0+t-s[0]+1]/1e4;x.n=s.length-1;x.from=META.months[s[0]]}
  else{const g=Math.pow(1+x.Y.y,1/12)-1;r.fill(g)}
  x.r=r;for(let t=0;t<T;t++)p[t]+=x.w*r[t];x.st=stats(r,m)});
 const st=stats(p,m),bt=bootLump(p,H,y,10000,202),e=Float64Array.from(bt.sums).sort(),Q=f=>e[Math.min(e.length-1,Math.floor(f*(e.length-1)))];
 return{y,H,it,tot,st,prob:bt.p,exp:Math.exp(Q(.5)/H)-1,p10:Math.exp(Q(.1)),p50:Math.exp(Q(.5)),p90:Math.exp(Q(.9)),T,from:META.months[t0],to:META.months[t1]}}

const F={};
function render(R){
 document.documentElement.dataset.v=R.prob>=0.8?'hi':R.prob>=0.5?'mid':'lo';
 $('prob').textContent=pct(R.prob);
 const n=Math.round(R.prob*10),per=R.from.replace('-','/')+'～'+R.to.replace('-','/');
 $('dist').innerHTML=`抱滿 ${R.H} 年，${wan(R.tot)} 大概會變成：普通情況 <b>${wan(R.p50*R.tot)}</b>；手氣差一點 ${wan(R.p10*R.tot)}；手氣好 ${wan(R.p90*R.tot)}。`;
 $('say').innerHTML=`照 ${esc(per)} 的紀錄洗牌重排 1 萬次，大概 10 次裡有 ${n} 次能做到年化 ${pct(R.y,1)}。<small>${R.T<60?'⚠ 共同資料不到 5 年，結果比較不可靠。':`共用了 ${Math.floor(R.T/12)} 年 ${R.T%12} 個月的資料。`}</small>`;
 $('kExp').textContent=pct(R.exp,1);$('kBeta').textContent=R.st.beta.toFixed(2);$('kMdd').textContent='-'+pct(-R.st.mdd,1);$('kInv').textContent=wan(R.tot);
 const bondShort=R.it.filter(x=>x.t==='b'&&x.Y.T<R.H);
 $('nf').hidden=!bondShort.length;if(bondShort.length)$('nf').textContent=`有債券比 ${R.H} 年早到期，到期後假設用同樣的殖利率再買。`;
 let ey=0,dy=0,w=0;
 $('mix').innerHTML=R.it.slice().sort((a,b)=>b.w-a.w).map(x=>{
  if(x.t==='b')return`<tr><td class="code">債券</td><td>${esc(x.name)}<small>到期殖利率</small></td><td class="num"><span class="bar"><i style="width:${x.w*100}%"></i></span>${pct(x.w)}</td><td class="num">${pct(x.Y.y,2)}</td><td class="num">0</td></tr>`;
  const [nm,,k]=x.meta,E=EST&&EST.est[x.code];let extra='';
  if(E&&k==='s'&&E[1]>0){const a=E[0]/E[1],b=(E[2]||0)/E[1];extra=`<br><small>料敵機先預估：盈餘殖利率 ${pct(a,1)}・現金殖利率 ${pct(b,1)}</small>`;ey+=x.w*a;dy+=x.w*b;w+=x.w}
  const short=x.n<60?`<br><span class="warn">⚠ 只有 ${Math.floor(x.n/12)} 年 ${x.n%12} 個月資料（${esc(x.from.replace('-','/'))} 起），比較不可靠</span>`:'';
  return`<tr><td class="code">${esc(x.code)}</td><td>${esc(nm)}<small>${KIND[k]}</small>${extra}${short}</td><td class="num"><span class="bar"><i style="width:${x.w*100}%"></i></span>${pct(x.w)}</td><td class="num">${pct(x.st.cagr,1)}</td><td class="num">${x.st.beta.toFixed(2)}</td></tr>`}).join('');
 $('ref').innerHTML=`過去年化、貝他都是用 ${esc(per)} 這段算的。`+(w>0?` 另外，股票部分用料敵機先 ${esc(EST.year)} 年預估 EPS 換算，盈餘殖利率約 <b>${pct(ey/w,1)}</b>、現金殖利率約 <b>${pct(dy/w,1)}</b>（只當參考，不進機率）。`:'');
 F.meta=`資料到 ${META.asOf}；料敵機先預估資料日 ${EST?EST.asOf:'—'}。`;
 $('sum').textContent=`${R.it.length} 檔・${wan(R.tot)}・目標 ${pct(R.y,1)}・${R.H} 年`}

function clear(){['prob','kExp','kBeta','kMdd','kInv'].forEach(i=>$(i).textContent='—');$('dist').textContent='左邊有地方要改一下，改好再按「試算」。';$('say').textContent='';$('mix').innerHTML='';$('ref').textContent='';$('nf').hidden=true}
async function run(){$('err').textContent='';$('load').hidden=false;$('load').textContent='計算中…';
 try{const R=await calc();if(R){render(R);$('inp').classList.remove('open')}else clear()}catch(e){$('err').textContent='資料讀取失敗，請重新整理再試。'}
 $('load').hidden=true}
let booted=false;
async function boot(){if(booted)return;booted=true;const fresh=load();draw();
 try{META=await getJ(BASE+'meta.json');try{EST=await getJ(BASE+'est.json')}catch(e){EST=null}}
 catch(e){$('load').textContent='資料載入失敗，請重新整理再試。';return}
 $('dl').innerHTML=Object.entries(META.codes).map(([c,v])=>`<option value="${esc(c+' '+v[0])}"></option>`).join('');
 $('load').hidden=true;run()}

/* 彈出卷軸 */
function openM(id){$('mBody').innerHTML=$(id).innerHTML;$('mBody').querySelectorAll('[data-f]').forEach(e=>e.textContent=F[e.dataset.f]||'');$('modal').hidden=false;$('mx').focus()}
let openBtn=null;const mark=(b,on)=>{const k=b.querySelector('.mk');if(k)k.textContent=on?' ▾ 收起':' ▸ 點開';b.setAttribute('aria-expanded',on)};
document.querySelectorAll('[data-m]').forEach(b=>b.addEventListener('click',()=>{openBtn=b;mark(b,true);openM(b.dataset.m)}));
const closeM=()=>{$('modal').hidden=true;if(openBtn){mark(openBtn,false);openBtn.focus();openBtn=null}};$('mx').addEventListener('click',closeM);
$('modal').addEventListener('click',e=>{if(e.target===$('modal'))closeM()});
addEventListener('keydown',e=>{if(e.key==='Escape'){closeM();$('inp').classList.remove('open')}});
$('openInp').addEventListener('click',()=>$('inp').classList.add('open'));
$('closeInp').addEventListener('click',()=>$('inp').classList.remove('open'));
$('form').addEventListener('submit',e=>{e.preventDefault();run()});
if(unlocked())showApp();
}
