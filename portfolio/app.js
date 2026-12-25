{
const $=i=>document.getElementById(i);
const pct=(x,d=0)=>(x*100).toFixed(d).replace(/\.0+$/,'')+'%';
const money=x=>Math.round(x).toLocaleString('zh-TW')+' 元';
const wan=x=>{const v=x/10000;return(v>=100?Math.round(v).toLocaleString('zh-TW'):v.toFixed(v>=10?0:1))+' 萬'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tenth=p=>Math.round(p*10);

/* 邀請碼：只存 SHA-256 前 16 碼 */
const CODES=['625df624f8d7ccd7'];
async function h16(s){try{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s.trim().toLowerCase()));return Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,16)}catch(e){return ''}}
function unlocked(){try{return CODES.includes(localStorage.getItem('pfcalc_ok'))}catch(e){return false}}
function showApp(){$('gate').hidden=true;$('app').hidden=false;run()}
$('gateForm').addEventListener('submit',async e=>{e.preventDefault();const h=await h16($('code').value);
 if(CODES.includes(h)){try{localStorage.setItem('pfcalc_ok',h)}catch(e){}showApp()}else $('gateMsg').textContent='邀請碼不對，請再確認一次。'});

/* 白話說明 */
const HINT={
 _:'有不懂的地方，點條件旁邊的「?」，我用白話跟你講。',
 y:'<b>目標年化報酬率：</b>就是你希望「平均一年賺幾趴」，配息也算進去、利滾利。像 10% 的話，100 萬放 5 年大概會滾到 161 萬。',
 b:'<b>貝他值：</b>想成「跟大盤的黏度」就好。1 是大盤怎麼跳它就怎麼跳；0.7 是大盤跌 10%，它大概只跌 7%。越低越穩，不過通常也賺得比較少啦。',
 H:'<b>持有年數：</b>你打算抱幾年不動它（1～15 年）。抱越久，中間的上上下下越不會影響結果。',
 dd:'<b>最大跌幅上限：</b>設得越高，組合越多，績效可能起伏越大，達成目標的機會不會更低。',
 mode:'<b>投入方式：</b>單筆就是一次全部放進去；定期定額就是每個月固定存一筆，像存錢筒那樣慢慢放。'};
let cur='_';
function hint(k){cur=k;$('hint').innerHTML=HINT[k];document.querySelectorAll('.q').forEach(q=>q.setAttribute('aria-expanded',q.dataset.h===k))}
document.querySelectorAll('.q').forEach(q=>q.addEventListener('click',()=>hint(cur===q.dataset.h?'_':q.dataset.h)));
hint('_');

/* 輸入 */
const KEYS=['y','b','H','amt','mode','dd'];
function load(){try{const s=JSON.parse(localStorage.getItem('pfcalc_in')||'{}');KEYS.forEach(k=>{if(s[k]!=null&&$(k))$(k).value=s[k]})}catch(e){}}
function save(){try{const s={};KEYS.forEach(k=>s[k]=$(k).value);localStorage.setItem('pfcalc_in',JSON.stringify(s))}catch(e){}}
function read(){const y=parseFloat($('y').value)/100,b=parseFloat($('b').value),H=Math.round(parseFloat($('H').value)),amt=parseFloat(String($('amt').value).replace(/,/g,'')),mode=$('mode').value,dd=$('dd').value;
 const err=[];if(!(y>=0&&y<=0.5))err.push('目標年化報酬率請填 0～50');if(!(b>=0&&b<=1.5))err.push('貝他值請填 0～1.5');if(!(H>=1&&H<=15))err.push('持有年數請填 1～15');if(!(amt>0))err.push('投入金額請填大於 0 的數字');
 return{err,inp:{y,b,H,mode,maxDD:dd===''?null:parseFloat(dd)/100},amt}}
const ml=()=>{$('amtL').textContent=$('mode').value==='dca'?'每月投入（元）':'投入金額（元）'};$('mode').addEventListener('change',ml);

const F={};
function run(){const{err,inp,amt}=read();$('err').textContent=err.join('；');if(err.length)return;save();
 $('busy').hidden=false;
 setTimeout(()=>{let r;try{r=solve(inp)}catch(e){$('busy').hidden=true;$('err').textContent='計算失敗，請重新整理再試。';return}
  $('busy').hidden=true;render(r,inp,amt);$('inp').classList.remove('open')},30)}

function render(r,inp,amt){const dca=inp.mode==='dca',yr=inp.H,t=pct(inp.y,1),how=dca?'每月定期定額':'單筆投入';
 document.documentElement.dataset.v=r.prob>=0.8?'hi':r.prob>=0.5?'mid':'lo';
 $('prob').textContent=pct(r.prob);
 const n=tenth(r.prob);
 $('say').textContent=`照下面的配方${how}抱 ${yr} 年，翻過去的紀錄，大概 10 次裡有 ${n} 次能做到年化 ${t}。`;
 $('sayHow').textContent=(r.prob>=0.8?'機會不小！':r.prob>=0.5?'一半一半，有點看運氣。':'老實說，機會不大。')+'怎麼算的？把 2018～2026 的行情一年一年拆開、像洗牌一樣重排 1 萬次，數數看有幾次達標。';
 $('nf').hidden=r.found;
 if(!r.found)$('nf').textContent=r.why==='beta'?`貝他 ${inp.b.toFixed(2)} 這 9 檔配不出來喔（大概只能做到 ${Math.max(0,r.bRange[0]).toFixed(2)}～${r.bRange[1].toFixed(2)}），下面先給你最接近的一組。`
  :`貝他 ${inp.b.toFixed(2)} 又要跌幅不超過 ${pct(inp.maxDD)}，兩個同時做到的配方找不到。下面是最接近的一組，不過它過去最慘跌過 ${pct(-r.mdd,1)}。`;
 $('mixHead').textContent=dca?'每月金額':'金額';
 $('mix').innerHTML=r.w.map(x=>`<tr><td class="code">${esc(x.code)}</td><td>${esc(x.name)}<small>${esc(x.kind)}</small></td><td class="num"><span class="bar"><i style="width:${x.f*100}%"></i></span>${pct(x.f)}</td><td class="num">${money(amt*x.f)}</td></tr>`).join('');
 $('kBeta').textContent=r.beta.toFixed(2);$('kCagr').textContent=pct(r.cagr,1);$('kMdd').textContent='-'+pct(-r.mdd,1);
 const inv=dca?amt*yr*12:amt;$('kInv').textContent=wan(inv);
 $('dist').innerHTML=`抱滿 ${yr} 年，${wan(inv)} 大概會變成：普通情況 <b>${wan(r.dist.p50*amt)}</b>；手氣差一點 ${wan(r.dist.p10*amt)}（10 次裡最差那次）；手氣好 ${wan(r.dist.p90*amt)}。`;
 F.cuts=[{h:0,p:r.prob},...r.cuts].map(c=>`<div class="row"><span>${c.h?'每年少賺 '+pct(c.h):'跟過去一樣好'}</span><span class="track"><i style="width:${pct(c.p,1)}"></i></span><b>${pct(c.p)}</b></div>`).join('');
 F.cutHow=`換句話說：要是以後每年都比 2018～2026 少賺 2、4、6 個百分點，達成 ${t} 的機會就會掉成這樣。這幾年行情太好，看「少賺」那幾格比較保險。`+(r.roll?`另外，2018 年以來隨便挑一段 ${yr} 年（共 ${r.roll.n} 段），有 ${pct(r.roll.p)} 達標。`:'');
 F.lText=`${r.long.period.replace('-','/').replace('～','～').replace(/(\d{4})-(\d{2})/g,'$1/$2')}（2008 金融海嘯也算進去）只有 0050 的資料夠完整，所以只能拿「只買 0050」來比比看：同樣抱 ${yr} 年、要年化 ${t}，用上面同一套洗牌法估是 <b class="lp">${pct(r.long.prob)}</b>`+
  (r.long.roll?`；不洗牌、照真實順序一段一段數（共 ${r.long.roll.n} 段），有 ${pct(r.long.roll.p)} 達標。`:'。')+`可是同樣只買 0050、只看 2018 年以來，卻有 ${pct(r.mkt)}。中間的落差就是這幾年大多頭灌的水，上面的機率記得打個折。`;
 F.crash=`要是碰上 2008 那種大崩盤，這個配方粗估可能跌掉 ${Math.round(-r.long.mdd*r.beta*100)}% 左右（貝他 ${r.beta.toFixed(2)} × 0050 當年最多跌 ${pct(-r.long.mdd)}）。這是推估，不是真的有資料。`;
 F.meta=`資料到 ${DATA.asOf}；共比較 ${r.n.toLocaleString()} 種配方${r.found?'，其中 '+r.nFeas+' 種符合條件':''}。`;
 
 const mo=inp.maxDD==null?'跌幅不限':'跌幅≤'+pct(inp.maxDD);
 $('sum').textContent=`年化 ${t}・貝他 ${inp.b}・${yr} 年・${wan(amt)}${dca?'／月':''}・${mo}`}

/* 彈出卷軸 */
function openM(id){const tp=$(id);$('mBody').innerHTML=tp.innerHTML;$('mBody').querySelectorAll('[data-f]').forEach(e=>{const v=F[e.dataset.f]||'';if(/[<]/.test(v))e.innerHTML=v;else e.textContent=v});$('modal').hidden=false;$('mx').focus()}
let openBtn=null;
const mark=(b,on)=>{const m=b.querySelector('.mk');if(m)m.textContent=on?' ▾ 收起':' ▸ 點開';b.setAttribute('aria-expanded',on)};
document.querySelectorAll('[data-m]').forEach(b=>b.addEventListener('click',()=>{openBtn=b;b.classList.add('seen');mark(b,true);openM(b.dataset.m)}));
const closeM=()=>{$('modal').hidden=true;if(openBtn){mark(openBtn,false);openBtn.focus();openBtn=null}};$('mx').addEventListener('click',closeM);
$('modal').addEventListener('click',e=>{if(e.target===$('modal'))closeM()});
addEventListener('keydown',e=>{if(e.key==='Escape'){closeM();$('inp').classList.remove('open')}});
$('openInp').addEventListener('click',()=>{$('inp').classList.add('open');$('y').focus()});
$('closeInp').addEventListener('click',()=>$('inp').classList.remove('open'));

$('form').addEventListener('submit',e=>{e.preventDefault();run()});
load();ml();if(unlocked())showApp();
}
