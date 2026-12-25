{
const $=i=>document.getElementById(i);
const pct=(x,d=0)=>(x*100).toFixed(d)+'%';
const money=x=>Math.round(x).toLocaleString('zh-TW')+' 元';
const wan=x=>{const v=x/10000;return(v>=100?Math.round(v).toLocaleString('zh-TW'):v.toFixed(v>=10?0:1))+' 萬'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* 邀請碼：只存雜湊，試玩用示範碼 */
const CODES=['625df624f8d7ccd7'];
async function h16(s){try{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s.trim().toLowerCase()));return Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,16)}catch(e){return ''}}
function unlocked(){try{return localStorage.getItem('pfcalc_ok')==='625df624f8d7ccd7'}catch(e){return false}}
function showApp(){$('gate').hidden=true;$('app').hidden=false;run()}
$('gateForm').addEventListener('submit',async e=>{e.preventDefault();const h=await h16($('code').value);
 if(CODES.includes(h)){try{localStorage.setItem('pfcalc_ok','625df624f8d7ccd7')}catch(e){}showApp()}else{$('gateMsg').textContent='邀請碼不對，請再確認一次。'}});
const KEYS=['y','b','H','amt','mode','dd'];
function load(){try{const s=JSON.parse(localStorage.getItem('pfcalc_in')||'{}');KEYS.forEach(k=>{if(s[k]!=null&&$(k))$(k).value=s[k]})}catch(e){}}
function save(){try{const s={};KEYS.forEach(k=>s[k]=$(k).value);localStorage.setItem('pfcalc_in',JSON.stringify(s))}catch(e){}}
function read(){const y=parseFloat($('y').value)/100,b=parseFloat($('b').value),H=Math.round(parseFloat($('H').value)),amt=parseFloat(String($('amt').value).replace(/,/g,'')),mode=$('mode').value,dd=$('dd').value;
 const err=[];if(!(y>-0.5&&y<1))err.push('目標年化報酬率請填 0～50 之間');if(!(b>=0&&b<=1.5))err.push('貝他值請填 0～1.5');if(!(H>=1&&H<=15))err.push('持有年數請填 1～15 年');if(!(amt>0))err.push('投入金額請填大於 0 的數字');
 return{err,inp:{y,b,H,mode,maxDD:dd===''?null:parseFloat(dd)/100},amt}}
function verdict(p){return p>=0.8?['高','機會高','hi']:p>=0.5?['中','一半以上，但不穩','mid']:['低','機會低','lo']}
function run(){const{err,inp,amt}=read();$('err').textContent=err.join('；');if(err.length)return;save();
 $('out').setAttribute('aria-busy','true');$('busy').hidden=false;
 setTimeout(()=>{let r;try{r=solve(inp)}catch(e){$('busy').hidden=true;$('err').textContent='計算失敗，請重新整理再試。';return}
  $('busy').hidden=true;$('out').removeAttribute('aria-busy');render(r,inp,amt)},30)}
function render(r,inp,amt){const v=verdict(r.prob),dca=inp.mode==='dca',yr=inp.H;
 $('prob').textContent=pct(r.prob);$('probBar').style.width=pct(r.prob,1);$('verdict').textContent=v[1];
 document.documentElement.dataset.v=v[2];
 $('probWhat').textContent=`${yr} 年${dca?'定期定額':'單筆'}、年化達到 ${pct(inp.y,1).replace('.0','')} 以上的機率（2018～2026 官方歷史資料重抽 1 萬次）`;
 let nf='';if(!r.found){nf=r.why==='beta'?`找不到貝他 ${inp.b.toFixed(2)} 的組合（這批 ETF 能做到的範圍約 ${r.bRange[0].toFixed(2)}～${r.bRange[1].toFixed(2)}）。下面是貝他最接近的一組。`
  :`沒有組合同時符合貝他 ${inp.b.toFixed(2)} 和最大跌幅 ${pct(inp.maxDD)} 以內。下面是最接近的一組，歷史最慘跌了 ${pct(-r.mdd,1)}。`}
 $('nf').hidden=r.found;$('nf').textContent=nf;
 $('mix').innerHTML=r.w.map(x=>`<tr><td class="code">${esc(x.code)}</td><td>${esc(x.name)}<small>${esc(x.kind)}</small></td><td class="num"><span class="bar"><i style="width:${x.f*100}%"></i></span>${pct(x.f)}</td><td class="num">${dca?money(amt*x.f)+'／月':money(amt*x.f)}</td></tr>`).join('');
 $('mixHead').textContent=dca?'每月金額':'金額';
 $('kBeta').textContent=r.beta.toFixed(2);$('kCagr').textContent=pct(r.cagr,1);$('kMdd').textContent='-'+pct(-r.mdd,1);
 const inv=dca?amt*yr*12:amt,f=dca?amt:amt;
 $('kInv').textContent=wan(inv);$('kP50').textContent=wan(r.dist.p50*f);$('kP10').textContent=wan(r.dist.p10*f);$('kP90').textContent=wan(r.dist.p90*f);
 $('cuts').innerHTML=[{h:0,p:r.prob},...r.cuts].map(c=>`<div class="row"><span>${c.h?'每年少賺 '+pct(c.h):'跟過去一樣'}</span><span class="track"><i style="width:${pct(c.p,1)}"></i></span><b>${pct(c.p)}</b></div>`).join('');
 $('roll').textContent=r.roll?`2018 年後每一段 ${yr} 年（共 ${r.roll.n} 段）裡，有 ${pct(r.roll.p)} 達標。`:`2018 年後的資料不夠 ${yr} 年那麼長，沒辦法逐段檢查，只能看重抽結果。`;
 $('lProb').textContent=pct(r.long.prob);
 $('lText').textContent=`2004～2026 只有 0050 有完整資料（貝他固定 1.0），沒辦法組出你要的組合，只能當台股長期參考：0050 年化 ${pct(r.long.cagr,1)}，`+
  (r.long.roll?`每一段 ${yr} 年（共 ${r.long.roll.n} 段）只有 ${pct(r.long.roll.p)} 達標，`:'')+`最慘跌過 ${pct(-r.long.mdd)}（2008 年）。同樣的 0050 在 2018 年後的達標機率是 ${pct(r.mkt)}。`;
 $('crash').textContent=`遇到 2008 那種崩盤，這組合粗估可能跌 ${Math.round(-r.long.mdd*r.beta*100)}% 左右（貝他 ${r.beta.toFixed(2)} × 0050 當年跌 ${pct(-r.long.mdd)}）。這是推估，不是實際資料；美股和黃金當年也有各自的漲跌。`;
 $('meta').textContent=`資料到 ${DATA.asOf}；共比較 ${r.n.toLocaleString()} 種組合（每檔 10% 一格）${r.found?'，其中 '+r.nFeas+' 種符合條件':''}。`}
$('form').addEventListener('submit',e=>{e.preventDefault();run()});
const ml=()=>{$('amtL').textContent=$('mode').value==='dca'?'每月投入金額（元）':'投入金額（元）'};$('mode').addEventListener('change',ml);
load();ml();if(unlocked())showApp();
}
