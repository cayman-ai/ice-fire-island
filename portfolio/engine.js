/* 投資組合試算引擎：網格搜尋 + 12 個月區塊 bootstrap。全部在瀏覽器裡算。 */
const NAMES={'0050':'元大台灣50','0056':'元大高股息','00713':'元大台灣高息低波','00646':'元大S&P500','00662':'富邦NASDAQ','00635U':'期元大S&P黃金','00679B':'元大美債20年','00687B':'國泰20年美債','00720B':'元大投資級公司債'};
const KIND={'0050':'台股','0056':'台股','00713':'台股','00646':'美股','00662':'美股','00635U':'黃金','00679B':'債券','00687B':'債券','00720B':'債券'};
function rng32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function stats(p,m){const T=p.length;let mp=0,mm=0;for(let t=0;t<T;t++){mp+=p[t];mm+=m[t]}mp/=T;mm/=T;let c=0,v=0;for(let t=0;t<T;t++){c+=(p[t]-mp)*(m[t]-mm);v+=(m[t]-mm)**2}
 let lv=1,pk=1,dd=0,g=0;for(let t=0;t<T;t++){lv*=1+p[t];g+=Math.log1p(p[t]);if(lv>pk)pk=lv;const d=lv/pk-1;if(d<dd)dd=d}
 return{beta:c/v,cagr:Math.exp(g*12/T)-1,mdd:dd}}
function cumLog(p,cut){const cs=new Float64Array(p.length+1),k=Math.log1p(cut||0)/12;for(let t=0;t<p.length;t++)cs[t+1]=cs[t]+Math.log1p(p[t])-k;return cs}
const _pk={};function picks(n,nb,ns,seed){const key=n+','+nb+','+ns+','+seed;if(_pk[key])return _pk[key];const r=rng32(seed),a=new Int32Array(ns*nb);for(let i=0;i<a.length;i++)a[i]=Math.floor(r()*n);return _pk[key]=a}
/* 單筆：H 年 = H 個 12 月區塊，看年化 >= 目標的比例；回傳機率與期末倍數分布 */
function bootLump(p,H,y,ns,seed,cut){const cs=cumLog(p,cut),n=p.length-11,blk=new Float64Array(n);for(let i=0;i<n;i++)blk[i]=cs[i+12]-cs[i];
 const pk=picks(n,H,ns,seed),thr=H*Math.log1p(y),out=new Float64Array(ns);let hit=0;
 for(let s=0;s<ns;s++){let x=0;for(let j=0;j<H;j++)x+=blk[pk[s*H+j]];out[s]=x;if(x>=thr-1e-12)hit++}
 return{p:hit/ns,sums:out}}
/* 定期定額：每月月初投入 1，逐月滾；跟「每筆都剛好年化 y」的期末值比 */
function bootDca(p,H,y,ns,seed,cut){const n=p.length-11,k=Math.log1p(cut||0)/12,g=p.map(v=>Math.exp(Math.log1p(v)-k)),pk=picks(n,H,ns,seed);
 const gy=Math.pow(1+y,1/12);let tv=0;for(let i=0;i<H*12;i++)tv=(tv+1)*gy;let hit=0;const out=new Float64Array(ns);
 for(let s=0;s<ns;s++){let v=0;for(let j=0;j<H;j++){const b=pk[s*H+j];for(let q=0;q<12;q++)v=(v+1)*g[b+q]}out[s]=v;if(v>=tv*(1-1e-12))hit++}
 return{p:hit/ns,vals:out,tv}}
function rolling(p,H,y){const cs=cumLog(p),M=H*12;if(p.length<M)return null;let n=0,h=0;for(let i=0;i+M<=p.length;i++){n++;if(cs[i+M]-cs[i]>=H*Math.log1p(y)-1e-12)h++}return{p:h/n,n}}
function rollingDca(p,H,y){const M=H*12;if(p.length<M)return null;const gy=Math.pow(1+y,1/12);let tv=0;for(let i=0;i<M;i++)tv=(tv+1)*gy;let n=0,h=0;
 for(let i=0;i+M<=p.length;i++){let v=0;for(let t=i;t<i+M;t++)v=(v+1)*(1+p[t]);n++;if(v>=tv*(1-1e-12))h++}return{p:h/n,n}}
function q(arr,f){const a=Float64Array.from(arr).sort();return a[Math.min(a.length-1,Math.floor(f*(a.length-1)))]}
function combos(n,k){const out=[],c=new Array(n).fill(0);(function rec(i,left){if(i===n-1){c[i]=left;out.push(c.slice());return}for(let v=0;v<=left;v++){c[i]=v;rec(i+1,left-v)}})(0,k);return out}
let _cache=null;
function prep(){if(_cache)return _cache;const A=DATA.assets,T=DATA.months.length,R=A.map(a=>DATA.R[a]),m=DATA.R['0050'];
 const W=combos(A.length,10),list=[];
 for(const w of W){const p=new Float64Array(T);for(let j=0;j<A.length;j++)if(w[j]){const f=w[j]/10,r=R[j];for(let t=0;t<T;t++)p[t]+=f*r[t]}
  const s=stats(p,m);list.push({w,p,beta:s.beta,cagr:s.cagr,mdd:s.mdd})}
 return _cache={A,T,m,list}}
/* 主程式 */
function solve(inp){const{y,b,H,mode,maxDD}=inp;const P=prep(),r2=x=>Math.round(x*100)/100;
 const tol=0.02,okB=c=>Math.abs(r2(c.beta)-b)<=tol+1e-9,okD=c=>maxDD==null||c.mdd>=-maxDD-1e-9;
 let feas=P.list.filter(c=>okB(c)&&okD(c)),found=feas.length>0;
 if(!found){const sc=c=>Math.abs(c.beta-b)+(okD(c)?0:Math.max(0,-maxDD-c.mdd)*2);feas=P.list.slice().sort((a,c)=>sc(a)-sc(c)).slice(0,30)}
 const NS1=2000,NS2=10000;
 for(const c of feas)c.p1=bootLump(c.p,H,y,NS1,101).p;
 const top=feas.slice().sort((a,c)=>c.p1-a.p1).slice(0,40);
 for(const c of top){const bt=mode==='dca'?bootDca(c.p,H,y,NS2,202):bootLump(c.p,H,y,NS2,202);c.pr=bt.p}
 let best;if(found){const ps=Math.max(...top.map(c=>c.pr)),near=top.filter(c=>c.pr>=ps-0.01);
  const kinds=c=>new Set(P.A.filter((a,j)=>c.w[j]).map(a=>KIND[a])).size;
  near.sort((a,c)=>Math.abs(r2(a.beta)-b)-Math.abs(r2(c.beta)-b)||kinds(c)-kinds(a)||c.mdd-a.mdd);best=near[0]}
 else best=feas[0];
 let why='';if(!found){const bs=P.list.map(c=>c.beta),lo=Math.min(...bs),hi=Math.max(...bs);
  why=P.list.some(okB)?'dd':'beta';P.bRange=[lo,hi]}
 const bt=mode==='dca'?bootDca(best.p,H,y,NS2,202):bootLump(best.p,H,y,NS2,202);
 let dist;if(mode==='dca'){dist={p10:q(bt.vals,.1),p50:q(bt.vals,.5),p90:q(bt.vals,.9),invested:H*12}}
 else{const e=Array.from(bt.sums,Math.exp);dist={p10:q(e,.1),p50:q(e,.5),p90:q(e,.9),invested:1}}
 const cuts=[0.02,0.04,0.06].map(h=>({h,p:(mode==='dca'?bootDca:bootLump)(best.p,H,y,NS2,303,h).p}));
 const roll=mode==='dca'?rollingDca(best.p,H,y):rolling(best.p,H,y);
 const L=DATA.L0050,lb=(mode==='dca'?bootDca:bootLump)(L,H,y,NS2,404),lr=mode==='dca'?rollingDca(L,H,y):rolling(L,H,y),ls=stats(L,L);
 const m0=(mode==='dca'?bootDca:bootLump)(P.m,H,y,NS2,505).p;
 const w=[];P.A.forEach((a,j)=>{if(best.w[j])w.push({code:a,name:NAMES[a],kind:KIND[a],f:best.w[j]/10})});w.sort((a,c)=>c.f-a.f);
 return{found,prob:bt.p,w,beta:best.beta,cagr:best.cagr,mdd:best.mdd,dist,cuts,roll,period:DATA.months[0]+'～'+DATA.months.at(-1),
  long:{prob:lb.p,roll:lr,cagr:ls.cagr,mdd:ls.mdd,period:DATA.longMonths[0]+'～'+DATA.longMonths.at(-1)},mkt:m0,why,bRange:P.bRange,n:P.list.length,nFeas:found?feas.length:0}}

