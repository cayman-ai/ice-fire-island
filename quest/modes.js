/* 四個頁面的題目。每個頁面用同一種格式交給 index.html 的遊戲引擎：
   get(關卡設定, 進度0~1) → {q 題目, sub 小字, tag 題型, opts 選項, ans 答案, full 完整答案, why 說明, tab 小抄分頁, next 第二段} */
const GAMES={};
{
const R=(a,b)=>a+Math.floor(Math.random()*(b-a+1)), pick=a=>a[R(0,a.length-1)];
const shuf=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=R(0,i);[a[i],a[j]]=[a[j],a[i]]}return a};
const opt=(ls,v)=>({ls,v,t:ls.join(' ')});
// 抽籤袋：整組題目都出過一輪才會重複
const bags=new WeakMap(), draw=a=>{let b=bags.get(a);if(!b||!b.length)bags.set(a,b=shuf(a));return b.pop()};
const list=a=>a.map(x=>`<div class="hot"><p>${x}</p></div>`).join('');

/* ── 1 單位換算 ── */
const U=(()=>{
 const R=(a,b)=>a+Math.floor(Math.random()*(b-a+1)), pick=a=>a[R(0,a.length-1)];
 const shuf=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=R(0,i);[a[i],a[j]]=[a[j],a[i]]}return a};
 // 大單位, 小單位, 倍率, 類別, 大單位數字範圍
 // o.s 只出單名數, o.ns 指定數字, o.ap 約等於
 const P={mcm:['公尺','公分',100,'len',2,20],cmmm:['公分','毫米',10,'len',2,30],kmm:['公里','公尺',1000,'len',2,12],mmm:['公尺','毫米',1000,'len',2,9],kmcm:['公里','公分',100000,'len',1,5,{s:1}],
  mdm:['公尺','公寸',10,'len',2,20],dmcm:['公寸','公分',10,'len',2,30],
  kgg:['公斤','公克',1000,'wt',2,12],tkg:['公噸','公斤',1000,'wt',2,9],gmg:['公克','毫克',1000,'wt',2,9],
  tg:['公噸','公克',1000000,'wt',1,6,{s:1}],
  lml:['公升','毫升',1000,'vol',2,12],kll:['公秉','公升',1000,'vol',2,9],ldl:['公升','分公升',10,'vol',2,12],
  hm:['小時','分鐘',60,'time',2,8],ms:['分鐘','秒',60,'time',2,9],dh:['天','小時',24,'time',2,5],wd:['星期','天',7,'time',2,9],ym:['年','個月',12,'time',2,8],hs:['小時','秒',3600,'time',1,4,{s:1}],cy:['世紀','年',100,'time',1,9],wh:['星期','小時',168,'time',1,4,{s:1}],dm:['天','分鐘',1440,'time',1,4,{s:1}],
  m2cm:['平方公尺','平方公分',10000,'area',2,9,{s:1}],am2:['公畝','平方公尺',100,'area',2,20],haa:['公頃','公畝',100,'area',2,20],ham:['公頃','平方公尺',10000,'area',2,9,{s:1}],kmha:['平方公里','公頃',100,'area',2,12],kmm2:['平方公里','平方公尺',1000000,'area',1,6,{s:1}],
  c2m2:['平方公分','平方毫米',100,'area',2,20],
  lcc:['公升','立方公分',1000,'cub',2,9],mlcc:['毫升','立方公分',1,'cub',1,1,{s:1,ns:[200,300,500,600,800]}],m3l:['立方公尺','公升',1000,'cub',2,9],m3cc:['立方公尺','立方公分',1000000,'cub',1,6,{s:1}],ccmm:['立方公分','立方毫米',1000,'cub',2,9],dml:['立方公寸','公升',1,'cub',1,1,{s:1,ns:[20,30,50,60,80]}],klm3:['公秉','立方公尺',1,'cub',1,1,{s:1,ns:[20,30,50,70,90]}],
  s2m:['公尺/秒','公尺/分鐘',60,'sp',2,9,{s:1}],m2h:['公里/分鐘','公里/小時',60,'sp',1,5,{s:1}],s2h:['公尺/秒','公里/小時',3.6,'sp',5,30,{s:1,ns:[5,10,15,20,25,30]}],
  jl:['台斤','兩',16,'tw',2,6],jg:['台斤','公克',600,'tw',2,8,{s:1}],lg:['兩','公克',37.5,'tw',2,8,{s:1,ns:[2,4,6,8]}],dz:['打','個',12,'tw',2,9],jkg:['台斤','公斤',.6,'tw',5,50,{s:1,ns:[5,10,20,30,50]}],wt:['度水','公升',1000,'tw',2,9],jp:['甲','坪',2934,'tw',1,4,{s:1,ap:1}],pm:['坪','平方公尺',3.3,'tw',10,50,{s:1,ap:1,ns:[10,20,30,40,50]}],
  fi:['英尺','英寸',12,'en',2,8],yf:['碼','英尺',3,'en',2,9],ic:['英寸','公分',2.54,'en',50,200,{s:1,ns:[50,100,200]}],mk:['英里','公里',1.6,'en',5,50,{s:1,ap:1,ns:[5,10,20,30,50]}],gl:['加侖','公升',3.8,'en',5,50,{s:1,ap:1,ns:[5,10,20,50]}],lo:['磅','盎司',16,'en',2,6],lbg:['磅','公克',454,'en',1,4,{s:1,ap:1}]};
 const eq=id=>P[id][6]?.ap?'≈':'=', rule=id=>`1 ${P[id][0]} ${eq(id)} ${P[id][2]} ${P[id][1]}`;
 const opt=(ls,v)=>({ls,v,t:ls.join(' ')});
 const one=(n,u)=>opt([String(n),u],n), two=(a,A,b,B,k)=>opt([a+' '+A,b+' '+B],a*k+b);
  // 情境題開頭
  const CTX={mcm:['緞帶長','走廊長','繩子長'],cmmm:['吸管長','紙條長'],kmm:['步道長','騎腳踏車騎了','校外教學走了'],mmm:['木板長'],mdm:['桌子長'],kgg:['一袋米重','行李重','西瓜和鳳梨共重'],tkg:['貨車載了','鋼材重'],gmg:['藥粉重'],lml:['水桶裝了','果汁有'],kll:['水塔裝了','游泳池裝了'],hm:['爬山花了','讀書讀了','搭車花了'],ms:['跳繩跳了','煮麵花了'],dh:['露營了','旅行了'],wd:['離考試還有','暑假過了'],ym:['弟弟今年','這棵樹種了'],haa:['農場有','果園有'],am2:['菜園有'],kmha:['國家公園有'],m2cm:['牆面有','桌布有'],lcc:['魚缸裝了'],m3l:['蓄水池裝了'],s2m:['選手跑步的速度是'],m2h:['高鐵的速度是'],s2h:['車子的速度是'],jl:['豬肉買了','高麗菜重'],jg:['青菜買了'],dz:['雞蛋買了','鉛筆買了'],pm:['房子有'],wt:['這個月用了'],fi:['窗戶高'],lo:['牛排重']};
  const story=(id,q)=>{const c=CTX[id];if(!c||!/？./.test(q.q))return q;const[l,u]=q.q.split(/ [=≈] ？/);q.eq=q.q;q.q=`${pick(c)} ${l}，${P[id][6]?.ap?'大約':''}是幾${u}？`;q.long=1;return q};
  // 不同單位的加減
  function calc(id){const[A,B,k,cat]=P[id],dec=/^10+$/.test(k),n=R(2,9),b=dec?R(1,9)*k/10:R(1,k-1),m=R(0,1),v=m?n*k-b:n*k+b,ans=one(v,B);
   const c=shuf([m?n*k+b:n*k-b,dec?(m?n*k-b/10:n*k+b/10):v+(k==60?10:1),dec?(m?n*k*10-b:n*k*10+b):v-(k==60?10:1),m?n*k:v+k,v+k]).map(x=>one(x,B)).concat([v+2*k,v+3*k].map(x=>one(x,B)));
   return{q:`${n} ${A} ${m?'－':'＋'} ${b} ${B} = ？${B}`,cat,ans,opts:shuf([ans,...wrongs(ans,c)]),why:`${n} ${A} = ${n*k} ${B}，${n*k} ${m?'－':'＋'} ${b} = ${v}`,full:`${n} ${A} ${m?'－':'＋'} ${b} ${B} = ${v} ${B}`}}
  const canCalc=id=>!P[id][6]&&P[id][2]>=10;
 function wrongs(ans,c){const out=[],seen=new Set([ans.v]);for(const o of c){if(out.length==2)break;if(!(o.v>0)||!Number.isInteger(o.v)||seen.has(o.v))continue;seen.add(o.v);out.push(o)}return out}
 // t: 0 大→小, 1 小→大, 2 複名數→小, 3 小→複名數
 function make(id,t){
  const [A,B,k,cat,lo,hi,o={}]=P[id],E=eq(id),dec=/^10*$/.test(k),ru=rule(id),m=x=>Math.round(x*k);if(o.s)t%=2;
  const n=o.ns?pick(o.ns):R(lo,hi);let q,ans,c,why;
  if(t==0){q=`${n} ${A} ${E} ？${B}`;ans=one(m(n),B);why=`${n} × ${k} ${E} ${m(n)}`;
   c=shuf(!dec?[n*100,n*10,m(n+1),m(n-1),m(n)*10]:k==1?[n*10,n*1000,n*100,n/10]:k==10?[n*100,n,n*1000]:k>=10000?[n*k/10,n*k/100,n*k*10]:[n*k*10,n*k/10,n*k/100]).map(v=>one(v,B)).concat([m(n+1),m(n+2)].map(v=>one(v,B)))}
  else if(t==1){q=`${m(n)} ${B} ${E} ？${A}`;ans=one(n,A);why=`${m(n)} ÷ ${k} ${E} ${n}`;
   c=shuf(!dec?(o.ns?[n*2,n+10,n/2,n+5]:[n+1,n-1,n+2,n*10]):[n*10,n*100,n/10]).map(v=>one(v,A)).concat([n+1,n+2].map(v=>one(v,A)))}
  else{
   const b=k==60?R(1,11)*5:!dec?R(1,k-1):k==10?R(1,9):k==100?R(1,99):pick([R(1,9),R(1,9)*10,R(1,99)*10,R(1,9)*100]),v=n*k+b,d=k==60?10:1;
   if(t==2){q=`${n} ${A} ${b} ${B} = ？${B}`;ans=one(v,B);why=`${n} × ${k} + ${b} = ${v}`;
    c=shuf(!dec?[k==60?n*100+b:n*10+b,v+d,v-d,v+k]:[b*10<k&&n*k+b*10,n*k/10+b,n*k*10+b,b%10==0&&n*k+b/10,+(''+n+b)].filter(Boolean)).map(x=>one(x,B)).concat([v+k,v+2*k].map(x=>one(x,B)))}
   else{q=`${v} ${B} = ？`;ans=two(n,A,b,B,k);why=`${v} = ${n*k} + ${b}，${n*k} ${B} = ${n} ${A}`;
    c=shuf((!dec?[[n+1,b],[n-1,b],b+d<k&&[n,b+d],b>d&&[n,b-d]]:[b*10<k&&[n,b*10],[n*10,b],b%10==0&&[n,b/10]]).filter(x=>x&&x[0]>0)).concat([[n+1,b],[n+2,b]]).map(x=>two(x[0],A,x[1],B,k))}
  }
  return {q,cat,why:`${ru}，${why}`,ans,opts:shuf([ans,...wrongs(ans,c)]),full:t==3?`${q.replace('？','')}${ans.t}`:q.replace('？',ans.ls[0]+' ')}
 }
 // 比一比：以小單位的值比較
 function most(id){const [A,B,k,cat]=P[id],w={len:'最長',wt:'最重',vol:'最多',time:'最久',area:'面積最大',cub:'體積最大'}[cat],n=R(2,8);
  const s=k==60?[n*60-R(1,3)*10-5,n*50]:[n*k/10,n*k-k/(k==10?5:10)*R(1,4)];
  const ans=opt([String(n),A],n*k),o=s.map(v=>opt([String(v),B],v));
  return {q:`哪一個${w}？`,cat,ans,opts:shuf([ans,...o]),why:`1 ${A} = ${k} ${B}，${n} ${A} = ${n*k} ${B}`,full:`${n} ${A}${w}`}}
 const pool={};for(const id in P)(pool[P[id][3]]??=[]).push(id);
 const canMost=id=>P[id][3]!='tw'&&P[id][3]!='en'&&(P[id][2]==60||/^10+$/.test(P[id][2]))&&!P[id][6];
 let last='';
 function get(L,p){ // L 關卡設定, p 進度 0~1
  for(let i=0;;i++){const id=pick(L.p||pick(L.cats.map(c=>pool[c]))),r=Math.random();
   const q=(L.max&&r<L.max&&canMost(id))?most(id):L.hard&&r>.72&&canCalc(id)?calc(id):(L.hard?r>.4:r>.78)?story(id,make(id,R(0,2))):make(id,p<.34?R(0,1):p<.7?R(0,2):R(1,3));
   if((q.q!=last||q.q[0]=='哪')&&q.opts.length==3||i>30){last=q.q;return q}}}
 return {get,make,most,calc,canCalc,story,CTX,P,rule,pool,canMost}
})();

const UC=[['all','全部'],['len','長度'],['wt','重量'],['vol','容量'],['time','時間'],['area','面積'],['cub','體積'],['sp','速度'],['tw','生活'],['en','英制']];
const ULV=[
 {n:'柳堤古道',s:'公尺、公分、毫米',p:['mcm','mcm','cmmm','mmm','mdm','dmcm']},
 {n:'京城大街',s:'公里、公尺、公分',p:['kmm','kmm','kmm','kmcm']},
 {n:'東海漁村',s:'公秉、公升、分公升、毫升',p:['lml','lml','kll','ldl']},
 {n:'楓林山道',s:'公噸、公斤、公克、毫克',p:['kgg','kgg','tkg','gmg']},
 {n:'元宵燈市',s:'年、月、星期、天、時、分、秒',p:['hm','ms','hm','ms','dh','wd','ym','hs']},
 {n:'江南稻鄉',s:'平方公里、公頃、公畝、平方公尺',p:U.pool.area},
 {n:'雪山小鎮',s:'立方公尺、立方公分、公升',p:U.pool.cub},
 {n:'大漠古道',s:'時速、分速、秒速',p:U.pool.sp},
 {n:'客棧老街',s:'台斤、兩、打、坪、英制',p:[...U.pool.tw,...U.pool.en]},
 {n:'天宮雲路',s:'全部單位大混合',cats:Object.keys(U.pool),max:.2},
];
GAMES.units={nm:'單位換算',tab:'單位換算',col:'#07704f',N:3,U,cats:UC,catT:'選想練的單位，會越來越快',tracks:[{n:'基礎',lv:ULV},{n:'進階',lv:ULV.map(l=>({...l,hard:1,max:.15}))}], endless:k=>({cats:k=='all'?Object.keys(U.pool):[k],max:.15,hard:Math.random()<.5}),
 get(L,p){const q=U.get(L,p);q.tab=q.cat;return q},
 bill(L){const id=L.p?pick(L.p):pick(L.cats.flatMap(c=>U.pool[c])),m=U.rule(id).match(/^(.+? [=≈]) (.+)$/);return[m[1],m[2]]},
 tab0:L=>L.p?U.P[L.p[0]][3]:'len', tabs:()=>UC.slice(1),
 sheet:k=>list(U.pool[k].map(U.rule))+[['大換小用乘，小換大用除','5 公里 → 5 × 1000 = 5000 公尺','3000 公分 → 3000 ÷ 100 = 30 公尺'],['兩個單位要補 0','6 公里 8 公尺 = 6008 公尺','不是 608，也不是 6800']].map(n=>`<div><h3>${n[0]}</h3><p>${n[1]}</p><p>${n[2]}</p></div>`).join('')+(k=='tw'||k=='en'?'<div class="wide"><p>≈ 表示大約。台斤、坪、英制不是法定單位，但生活中常看到。</p></div>':'')};

/* ── 2 英文單字 ── */
{const TR=[...WORDS,...(window.WORDS2||[])].map(([n,th],t)=>({n,th:th.map(([m,ws],i)=>{const a=ws.map(([w,z])=>({w,z,t,i}));a.forEach(x=>x.th=a);a.n=m;return a})})), all=t=>TR[t].th.flat();
TR.forEach((t,i)=>t.all=all(i));const every=[...new Map(TR.flatMap(t=>t.all).map(x=>[x.w.toLowerCase(),x])).values()],DICT=new Set(every.map(x=>x.w.toLowerCase()));
const cs=z=>new Set([...z].filter(c=>!'的使、（）了'.includes(c)));
const near=(a,b)=>{const x=cs(a.z),y=cs(b.z);let n=0;x.forEach(c=>y.has(c)&&n++);return n>=2||n&&n/Math.min(x.size,y.size)>=.5||a.w.slice(0,5).toLowerCase()==b.w.slice(0,5).toLowerCase()};
// 單字填空：挖掉 1～2 個連在一起的字母（第一個字母留著）
const AB='abcdefghijklmnopqrstuvwxyz',VW='aeiou',LK={b:'dpv',c:'ksg',d:'bt',f:'vph',g:'jkc',h:'n',j:'gy',k:'cg',l:'r',m:'n',n:'m',p:'bf',q:'k',r:'l',s:'cz',t:'d',v:'fw',w:'v',x:'ks',y:'i',z:'s'};
const alt1=c=>{const s=VW.includes(c)?VW+'y':(LK[c]||'')+'rstlnm';return shuf([...new Set(s)].filter(x=>x!=c)).concat(shuf([...AB]))};
function fillQ(x,p){const W=x.w;if(!/^[A-Za-z]{3,}$/.test(W))return null;const n=W.length,k=n>=5&&Math.random()<(p<.35?.25:.6)?2:1,i=1+Math.floor(Math.random()*(n-k)),a=W.slice(i,i+k).toLowerCase();
 const bad=new Set([a]),ws=[];const ok=v=>{if(bad.has(v))return;const t=(W.slice(0,i)+v+W.slice(i+k)).toLowerCase();if(DICT.has(t))return;bad.add(v);ws.push(v)};
 if(k==1)for(const c of alt1(a)){if(ws.length==2)break;ok(c)}
 else{ok(a[1]+a[0]);for(let t=0;t<40&&ws.length<2;t++){const j=Math.random()<.5?0:1,c=alt1(a[j])[Math.floor(Math.random()*3)];ok(j?a[0]+c:c+a[1])}}
 if(ws.length<2)return null;const f=v=>opt([v],v),ans=f(a);
 return{q:W.slice(0,i)+'_'.repeat(k)+W.slice(i+k),sub:x.z+'　缺了哪'+(k==2?'兩':'一')+'個字母？',tag:'單字填空',sp:1,ans,opts:shuf([ans,...ws.map(f)]),full:`${W} = ${x.z}`,why:x.th.n,say:W,tab:x.t+'.'+x.i}}
// 聽音辨字：念出單字，從三個長得像的字裡找出來
function earQ(x,pool){const L=x.w.toLowerCase(),sc=y=>{const b=y.w.toLowerCase();let s=-Math.abs(b.length-L.length);if(b[0]==L[0])s+=3;if(b.slice(-2)==L.slice(-2))s+=2;if(b.slice(0,2)==L.slice(0,2))s+=2;return s+Math.random()*2};
 const o=shuf(pool.concat(x.th)).filter(y=>y.w.toLowerCase()!=L&&/^[A-Za-z]/.test(y.w)).slice(0,80).sort((a,b)=>sc(b)-sc(a));const two=[];for(const y of o){if(two.length==2)break;if(!two.some(e=>e.w.toLowerCase()==y.w.toLowerCase()))two.push(y)}
 const f=y=>opt([y.w],y.w),ans=f(x);return{q:'按這裡再聽一次',sub:'聽發音，選出你聽到的單字（請開聲音）',tag:'聽音辨字',ear:x.w,ans,opts:shuf([ans,...two.map(f)]),full:`${x.w} = ${x.z}`,why:x.th.n,say:x.w,tab:x.t+'.'+x.i}}
// 口語英文：10 類各 10 句，每類一關；玩法 填空／聽音辨字／英翻中
const PT=(window.PHRASES||[]).length?{n:'口語英文',th:PHRASES.map(([m,ps],i)=>{const t=TR.length,a=ps.map(([w,z,ex,exz])=>({w,z,ex,exz,t,i,ph:1}));a.forEach(x=>x.th=a);a.n=m;return a})}:null;if(PT)PT.all=PT.th.flat();
// 文法：國一／國二／國三各一組，9 個主題＋總複習；句子挖一個空，三個選項
const GT=(window.GRAMMAR||[]).map(([n,th],g)=>{const t=TR.length+(PT?1:0)+g,tb=th.map(([sn,fn,sh,its],i)=>{const a=its.map(([s,a,w1,w2,z,r])=>({s,a,x:[w1,w2],z,r,t,i,sh}));a.n=sn;a.fn=fn;a.sh=sh;return a});const all=tb.flat();return{n,th:tb,all}});
const ALL=[...(PT?[...TR,PT]:TR),...GT],PSET=new Set(PT?PT.all.map(x=>x.w.toLowerCase()):[]);
// 選項太長就拆兩行（中文在，／、後面拆；英文在空格拆），字不改
const zl=z=>z.replace(/。$/,''),two=(s,sp)=>{const a=[...s],n=a.length;if(n<=(sp?14:8))return[s];const c=[];a.forEach((ch,i)=>{if(sp?ch==' ':'，／、'.includes(ch))c.push(i)});if(!c.length)return[s];const m=n/2,k=c.reduce((p,q)=>Math.abs(q-m)<Math.abs(p-m)?q:p);return sp?[a.slice(0,k).join(''),a.slice(k+1).join('')]:[a.slice(0,k+1).join(''),a.slice(k+1).join('')]};
const pzh=z=>new Set([...zl(z)].filter(c=>!'，／、？！（）。的一'.includes(c))),pnear=(a,b)=>{const x=pzh(a.z),y=pzh(b.z);let n=0;x.forEach(c=>y.has(c)&&n++);return n>=2||n&&n/Math.min(x.size,y.size)>=.5};
// 錯誤選項：先找同一類的，不夠再從全部 100 句找
const pother=(x,pool,f)=>{const o=[];for(const y of shuf(x.th).concat(shuf(pool)))if(y!==x&&y.w.toLowerCase()!=x.w.toLowerCase()&&(!f||f(y))&&!o.some(e=>e.w==y.w||(f&&!f(y,e)))&&o.push(y)==2)break;return o};
const PST=new Set(['a','an','the','to','of','in','on','at','it','is','i','me','my','up','and','or','be','do','so','go','no']),tok=w=>w.match(/[A-Za-z']+/g)||[];
const PWD=PT?[...new Set(PT.all.flatMap(x=>tok(x.w)).map(t=>t.toLowerCase()))].filter(t=>!PST.has(t)):[];
const cap=(v,like)=>/^[A-Z]/.test(like)?v[0].toUpperCase()+v.slice(1):v;
function phQ(L,way){const x=draw(L.w),base={full:`${x.w} = ${x.z}`,why:`例句：${x.ex}（${x.exz}）`,say:x.w,tab:x.t+'.'+x.i,long:x.w.length>20?1:0};
 if(way=='fill'){const ts=tok(x.w),cs=ts.filter(t=>t.length>=3&&!PST.has(t.toLowerCase())),pk=cs.length?pick(cs):(ts.find(t=>t.length>=2)||ts[0]),L0=pk.toLowerCase();
  const ws=[];for(const d of[2,99])for(const v of shuf(PWD)){if(ws.length==2)break;if(v==L0||Math.abs(v.length-L0.length)>d||ws.includes(v))continue;if(PSET.has(x.w.replace(pk,cap(v,pk)).toLowerCase()))continue;ws.push(v)}
  const f=v=>opt([v],v.toLowerCase()),ans=f(pk);return{q:x.w.replace(pk,'＿＿＿'),sub:zl(x.z)+'　缺了哪個字？',tag:'填空',ans,opts:shuf([ans,...ws.map(v=>f(cap(v,pk)))]),...base}}
 if(way=='ear'){const o=pother(x,PT.all),f=y=>opt(two(y.w,1),y.w),ans=f(x);return{q:'按這裡再聽一次',sub:'聽發音，選出你聽到的句子（請開聲音）',tag:'聽音辨字',ear:x.w,ans,opts:shuf([ans,...o.map(f)]),...base,long:0}}
 const o=pother(x,PT.all,(y,e)=>!pnear(e||x,y)&&!pnear(x,y)),f=y=>opt(two(zl(y.z)),y.w),ans=f(x);return{q:x.w,sub:'中文意思是？',tag:'英翻中',ans,opts:shuf([ans,...o.map(f)]),...base}}
const gsay=f=>f.replace(/(^|\s)[AB]: /g,'$1').trim();
function grQ(L){const x=draw(L.w),f=v=>opt(two(v,1),v),ans=f(x.a),full=x.s.replace('___',x.a),q=x.s.replace('___','＿＿＿');
 return{q,sub:'選出正確的答案',tag:'文法',ans,opts:shuf([ans,...x.x.map(f)]),full,why:`${x.r}　${x.z}`,say:gsay(full),tab:x.t+'.'+x.i,long:q.length>26?1:0}}
GAMES.words={nm:'英文單字',tab:'英文單字',col:'#6b3fa0',N:3,speak:1,catT:'選程度，會越來越快',cats:[...TR.map((t,i)=>[String(i),t.n,t.all.length]),...(PT?[['p','口語英文',PT.all.length,'句']]:[]),['all','全部',every.length]],
 pways:PT?[['fill','填空'],['ear','聽音辨字'],['zh','英翻中']]:null,
 ways:[['mean','選意思'],['fill','單字填空'],['ear','聽音辨字'],['mix','混合']],way:'mean',
 gram:GT.length?null:[['國一','準備中'],['國二','準備中'],['國三','準備中']],
 tracks:TR.map(t=>({n:t.n,c:t.all.length,lv:[...t.th.map(a=>({n:a.n,s:a.slice(0,3).map(x=>x.z).join('、')+'…',w:a})),{n:'總複習',s:t.n+' '+t.all.length+' 個單字',w:t.all}]})).concat(PT?[{n:PT.n,c:PT.all.length,u:'句',ph:1,lv:PT.th.map(a=>({n:a.n,s:a.slice(0,2).map(x=>x.w).join('、')+'…',w:a,ph:1}))}]:[]).concat(GT.map(t=>({n:t.n,c:t.all.length,u:'題',gr:1,lv:[...t.th.map(a=>({n:a.n,s:a.fn,w:a,gr:1})),{n:'總複習',s:t.n+'文法 '+t.all.length+' 題',w:t.all,gr:1}]}))),
 endless:k=>k=='p'&&PT?{w:PT.all,ph:1}:({w:k=='all'?every:(TR[k]||TR[0]).all}),
 get(L,p){let w=this.way;if(L.gr)return grQ(L);if(L.ph)return phQ(L,w);if(w=='mix')w=pick(['mean','fill','ear']);if(w=='fill'){const q=fillQ(draw(L.w),p);if(q)return q;w='mean'}if(w=='ear')return earQ(draw(L.w),L.w);
  const x=draw(L.w),o=(()=>{const o=[];for(const y of shuf(x.th))if(y!==x&&!near(x,y)&&!o.some(e=>near(e,y))&&o.push(y)==2)break;return o})(),en=Math.random()<(p<.35?.7:.4),f=y=>opt([en?y.z:y.w],y.w),ans=f(x);
  return{q:en?x.w:x.z,sub:en?'中文是什麼？':'英文是哪一個？',ans,opts:shuf([ans,...o.map(f)]),full:`${x.w} = ${x.z}`,why:x.th.n,say:x.w,tab:x.t+'.'+x.i}},
 bill:L=>{const x=pick(L.w);return L.gr?[pick(x.sh)[0],'文法小抄']:[x.w,x.z]}, tab0:L=>L.w[0].t+'.'+L.w[0].i,
 tabs:k=>ALL[+k.split('.')[0]].th.map((a,i)=>[k.split('.')[0]+'.'+i,a.n]),
 sheet:k=>{const[t,i]=k.split('.'),a=ALL[t].th[i];if(a.sh)return`<div class="wide"><p><b>${a.fn}</b></p></div>`+a.sh.map(([h,d])=>`<div class="hot"><h3>${h}</h3><p>${d}</p></div>`).join('');return a.map(x=>`<button class="wd" data-say="${x.w}"><b>${x.w}</b>${x.z}</button>`).join('')}}}

/* ── 3 化學元素 ── */
{const E=ELEMENTS.map(([s,n],i)=>({s,n,z:i+1})),by=s=>E.find(e=>e.s==s),rg=(a,b)=>E.slice(a-1,b),set=t=>t.split(' ').map(by);
const per=z=>[2,10,18,36,54,86,118].findIndex(m=>z<=m)+1;
const CL=[['稀有氣體','He Ne Ar Kr Xe Rn'],['鹵素','F Cl Br I'],['鹼金屬','Li Na K Rb Cs'],['鹼土金屬','Be Mg Ca Sr Ba']].map(([n,t])=>({n,e:set(t)}));
CL.push({n:'金屬',e:set('Fe Cu Ag Au Al Zn Mg Na Ca Pb'),no:set('O N C S P Cl He Ne I')},{n:'非金屬',e:set('O N C S P Cl I H'),no:set('Fe Cu Ag Au Al Zn Mg Na Ca')},{n:'常溫下的液體',e:set('Hg Br'),no:set('Fe O Cu N Al He Na C')});
const LVE=[['生活常見','氫、氧、鐵、銅、金…',set('H He C N O Na Mg Al Cl Ca Fe Cu Ag Au Zn'),['ns','sn']],['前20號','1～20 號元素的符號',rg(1,20),['ns','sn']],['原子序','1～20 號元素排第幾',rg(1,20),['nz','zn']],['常見金屬','鈦、鉻、鎳、鎢、鉑…',set('Li Al Ti Cr Mn Fe Co Ni Cu Zn Ag Sn Ba W Pt Au Hg Pb U'),['ns','sn']],['生活應用','它用在哪裡？',0,['f']],['元素分類','稀有氣體、鹵素、鹼金屬…',0,['c']],['第四週期','19～36 號',rg(19,36),['ns','sn']],['第五週期','37～54 號',rg(37,54),['ns','sn']],['六七週期','55～103 號',rg(55,103),['ns','sn']],['總複習','全部 118 個元素',E,['ns','sn','nz','zn','f','c']]].map(([n,s,e,ty])=>({n,s,e,ty}));
// 化合物、離子、英文名稱
const CP='氧氣 O₂;氫氣 H₂;氮氣 N₂;氯氣 Cl₂;水 H₂O;二氧化碳 CO₂;一氧化碳 CO;食鹽（氯化鈉） NaCl;氨 NH₃;甲烷 CH₄;臭氧 O₃;雙氧水（過氧化氫） H₂O₂;鹽酸（氯化氫） HCl;硫酸 H₂SO₄;硝酸 HNO₃;醋酸 CH₃COOH;酒精（乙醇） C₂H₅OH;葡萄糖 C₆H₁₂O₆;小蘇打（碳酸氫鈉） NaHCO₃;蘇打（碳酸鈉） Na₂CO₃;碳酸鈣 CaCO₃;氧化鈣（生石灰） CaO;氫氧化鈣（熟石灰） Ca(OH)₂;氫氧化鈉 NaOH;氯化鈣 CaCl₂;氧化鎂 MgO;氧化鐵 Fe₂O₃;氧化鋁 Al₂O₃;氧化銅 CuO;硫酸銅 CuSO₄;二氧化硫 SO₂;二氧化矽 SiO₂;二氧化錳 MnO₂;硝酸銀 AgNO₃;氯化銀 AgCl;硫酸鋇 BaSO₄;碳酸 H₂CO₃;次氯酸鈉 NaClO;氯化鉀 KCl;丙烷 C₃H₈;亞硫酸 H₂SO₃;氫氧化鉀 KOH;硫酸鈣（石膏主成分） CaSO₄;蔗糖 C₁₂H₂₂O₁₁;二氧化氮 NO₂;一氧化氮 NO;氧化鈉 Na₂O;氧化鋅 ZnO;氯化鎂 MgCl₂;氫氧化鎂 Mg(OH)₂;硫酸鈉 Na₂SO₄;甲醇 CH₃OH;次氯酸 HClO;氯化鋅 ZnCl₂;硫酸鎂 MgSO₄;硫酸鋅 ZnSO₄;氯化銨 NH₄Cl;醋酸鈉 CH₃COONa;乙烷 C₂H₆;硝酸鉀 KNO₃;乙酸乙酯 CH₃COOC₂H₅;磷酸 H₃PO₄;硫酸銨 (NH₄)₂SO₄;過錳酸鉀 KMnO₄;鉻酸鉀 K₂CrO₄;重鉻酸鉀 K₂Cr₂O₇;硫代硫酸鈉 Na₂S₂O₃;磷酸鈣 Ca₃(PO₄)₂;碳酸氫鈣 Ca(HCO₃)₂;硝酸銅 Cu(NO₃)₂;硝酸亞鐵 Fe(NO₃)₂;溴化鐵 FeBr₃;氯化汞 HgCl₂;氯化亞汞 Hg₂Cl₂;二氧化鉛 PbO₂'.split(';').map(t=>{const i=t.lastIndexOf(' ');return{n:t.slice(0,i),s:t.slice(i+1)}});
const IO='氫離子 H⁺;鈉離子 Na⁺;鉀離子 K⁺;銀離子 Ag⁺;鎂離子 Mg²⁺;鈣離子 Ca²⁺;鋇離子 Ba²⁺;鋅離子 Zn²⁺;銅離子 Cu²⁺;亞鐵離子 Fe²⁺;鐵離子 Fe³⁺;鋁離子 Al³⁺;氯離子 Cl⁻;氟離子 F⁻;碘離子 I⁻;溴離子 Br⁻;氧離子 O²⁻;硫離子 S²⁻;氫氧根離子 OH⁻;硝酸根離子 NO₃⁻;硫酸根離子 SO₄²⁻;碳酸根離子 CO₃²⁻;碳酸氫根離子 HCO₃⁻;銨根離子 NH₄⁺;醋酸根離子 CH₃COO⁻;磷酸根離子 PO₄³⁻;鋰離子 Li⁺;亞銅離子 Cu⁺;鉛離子 Pb²⁺;汞離子 Hg²⁺;亞汞離子 Hg₂²⁺;錫離子 Sn⁴⁺;亞錫離子 Sn²⁺;亞硫酸根離子 SO₃²⁻;亞硝酸根離子 NO₂⁻;硫代硫酸根離子 S₂O₃²⁻;過錳酸根離子 MnO₄⁻;鉻酸根離子 CrO₄²⁻;重鉻酸根離子 Cr₂O₇²⁻'.split(';').map(t=>{const i=t.lastIndexOf(' ');return{n:t.slice(0,i),s:t.slice(i+1)}});
// 化學式分組：氣體與氧化物／酸鹼鹽與有機物；長得像的優先當錯誤選項
const OX=/^(O₂|H₂|N₂|Cl₂|O₃|CO₂?|H₂O₂?|[SN]O₂?|SiO₂|MnO₂|PbO₂|(Ca|Mg|Cu|Zn|Na₂|Fe₂|Al₂)O₃?|NH₃|CH₄|C₂H₆|C₃H₈)$/,CPB=CP.slice(0,40),CPG=CP.filter(c=>OX.test(c.s)),CPS=CP.filter(c=>!OX.test(c.s)),at=s=>new Set(s.match(/[A-Z][a-z]?/g)),
near2=(x,A)=>{const a=at(x.s),sc=e=>{const b=at(e.s);return[...b].filter(v=>a.has(v)).length*2-Math.abs(a.size-b.size)};return shuf(shuf(A.filter(e=>e!==x)).sort((p,q)=>sc(q)-sc(p)).slice(0,6)).slice(0,2)};
const CNM=CHEM.CN.map(([u,n,s])=>({u,n,s})),QA=t=>t.map(([q,a,w,why])=>({q,a,w:w.split(','),why})),KN=QA(CHEM.KN),RX=QA(CHEM.RX);
const EN='H Hydrogen;He Helium;Li Lithium;Be Beryllium;B Boron;C Carbon;N Nitrogen;O Oxygen;F Fluorine;Ne Neon;Na Sodium;Mg Magnesium;Al Aluminum;Si Silicon;P Phosphorus;S Sulfur;Cl Chlorine;Ar Argon;K Potassium;Ca Calcium;Ti Titanium;Cr Chromium;Mn Manganese;Fe Iron;Co Cobalt;Ni Nickel;Cu Copper;Zn Zinc;Br Bromine;Kr Krypton;Ag Silver;Sn Tin;I Iodine;Xe Xenon;Ba Barium;W Tungsten;Pt Platinum;Au Gold;Hg Mercury;Pb Lead;Rn Radon;Ra Radium;U Uranium'.split(';').map(t=>{const[a,b]=t.split(' ');return{e:by(a),en:b}});
// 主族：1 2 13~18
const FAM={1:'Li Na K Rb Cs',2:'Be Mg Ca Sr Ba',13:'B Al Ga In Tl',14:'C Si Ge Sn Pb',15:'N P As Sb Bi',16:'O S Se Te Po',17:'F Cl Br I At',18:'He Ne Ar Kr Xe Rn'},FM=Object.entries(FAM).flatMap(([g,t])=>set(t).map(e=>({e,g:+g})));
const nm=e=>`${e.n} ${e.s}`,info=e=>`${e.n} = ${e.s}，第 ${e.z} 號`;
// 符號長得像（同字首）的優先當錯誤選項
const like=(x,pool)=>{const a=shuf(rg(1,103).filter(e=>e!==x&&e.s[0]==x.s[0]&&Math.abs(e.z-x.z)<60)),b=shuf(pool.filter(e=>e!==x&&e.z<=103));return[...new Set([a[0],...b])].filter(Boolean).slice(0,2)};
const FT=EFACTS.map(([q,a,w,why])=>({q,a:by(a),w:set(w),why}));
LVE.slice(9)[0].ty=['ns','sn','nz','zn','f','c','cp'];
const LVA=[['必考元素','前 20 號加鐵、銅、鋅、銀…',['ns','sn','nz','zn'],set('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Fe Cu Zn Ag Au Hg Sn Pb Ba I')],['四大家族','週期表觀念與族的特性',['kn']],['週期與族','在哪一族？誰和它同族？',['pp','fa']],['氧化物類','氧氣、二氧化碳、氧化鐵…',['cp'],0,CPG],['酸鹼鹽類','硫酸、氫氧化鈉、碳酸鈣…',['cp'],0,CPS],['常考俗名','生石灰、小蘇打、大理石…',['cn']],['離子','鈉離子、硫酸根離子…',['io']],['化學反應','產生什麼？係數多少？',['rx']],['過渡稀土','21 號以後的元素和新元素',['ns','sn'],[...rg(21,30),...rg(39,48),...rg(57,118)]],['總複習','進階題全部混合',['cp','cn','io','kn','rx','pp','fa','en','ns','sn'],E]].map(([n,s,ty,e,c])=>({n,s,ty,e,c}));
const EX={a0:{n:'化學式',ty:['cp']},a1:LVA[6],a3:LVA[2],a4:{n:'英文名稱',ty:['en']},a5:LVA[0],a6:LVA[5],a7:LVA[7],a8:LVA[1],a9:LVA[9],8:{n:'稀土與新元素',ty:['ns','sn'],e:rg(55,118)}};
GAMES.elements={nm:'化學元素',tab:'化學元素',col:'#0b6c80',N:3,catT:'選想練的內容，會越來越快',cats:[['9','基礎全部'],['a9','進階全部'],['4','生活應用'],['a5','必考元素'],['a8','觀念題'],['a3','週期與族'],['a0','化學式'],['a6','俗名'],['a1','離子'],['a7','化學反應'],['a4','英文名稱'],['8','55～118']],tracks:[{n:'基礎',lv:LVE},{n:'進階',lv:LVA}],
 endless:k=>EX[k]||LVE[k]||LVE[9],
 get(L){let t=pick(L.ty);
  if(t=='f'){const f=draw(FT),o=e=>opt([e.n,e.s],e.s),ans=o(f.a);return{q:f.q,long:1,ans,opts:shuf([ans,...f.w.map(o)]),full:info(f.a),why:f.why,tab:'fact'}}
  if(t=='c'){const c=draw(CL),x=pick(c.e),o=e=>opt([e.n,e.s],e.s),ans=o(x),bad=c.no||CL.slice(0,4).filter(d=>d!==c).flatMap(d=>d.e);return{q:c.no&&c.n[0]=='常'?'常溫下，哪一個是液體？':`哪一個是${c.n}？`,ans,opts:shuf([ans,...shuf(bad).slice(0,2).map(o)]),full:`${nm(x)} 是${c.n}`,why:c.no?`第 ${x.z} 號元素`:c.n+'：'+c.e.map(e=>e.n).join('、'),tab:'cls'}}
  if(t=='kn'||t=='rx'){const x=draw(t=='kn'?KN:RX),o=v=>opt([v],v),ans=o(x.a);return{q:x.q,long:1,ans,opts:shuf([ans,...x.w.map(o)]),full:x.a,why:x.why,tab:t}}
  if(t=='cn'){const x=draw(CNM),a=R(0,1),o=e=>opt([a?e.s:e.u],e.s),ans=o(x);return{q:a?x.u:x.s,sub:a?'化學式是？':'俗名是？',ans,opts:shuf([ans,...near2(x,CNM).map(o)]),full:`${x.u} = ${x.s}`,why:x.n,tab:'cn'}}
  if(t=='cp'||t=='io'){const A=t=='cp'?L.c||(LVE.includes(L)?CPB:CP):IO,x=draw(A),a=R(0,1),o=e=>opt([a?e.s:e.n.replace(/（.*/,'')],e.s),ans=o(x),short=x.n.replace(/（.*/,'');return{q:a?x.n:x.s,sub:a?(t=='cp'?'化學式是？':'怎麼寫？'):'這是什麼？',ans,opts:shuf([ans,...near2(x,A).map(o)]),full:`${short} = ${x.s}`,why:x.n,tab:t}}
  if(t=='pp'){const{e,g}=draw(FM),a=R(0,1),p=per(e.z),o=v=>opt(['第 '+v,a?'族':'週期'],v),ans=o(a?g:p),w=a?shuf(Object.keys(FAM).map(Number).filter(v=>v!=g)):shuf([1,2,3,4,5,6].filter(v=>v!=p));return{q:nm(e),sub:a?'在第幾族（直排）？':'在第幾週期（橫排）？',ans,opts:shuf([ans,...w.slice(0,2).map(o)]),full:`${nm(e)}：第 ${p} 週期、第 ${g} 族`,why:`原子序 ${e.z}`,tab:'tbl',el:0}}
  if(t=='fa'){const x=draw(FM),o=y=>opt([y.e.n,y.e.s],y.e.s),y=pick(FM.filter(m=>m.g==x.g&&m!==x)),ans=o(y);return{q:`和 ${nm(x.e)} 同一族的是？`,ans,opts:shuf([ans,...shuf(FM.filter(m=>m.g!=x.g)).slice(0,2).map(o)]),full:`${nm(x.e)} 和 ${nm(y.e)} 都是第 ${x.g} 族`,why:'同一族：'+FM.filter(m=>m.g==x.g).map(m=>m.e.n).join('、'),tab:'tbl'}}
  if(t=='en'){const x=draw(EN),a=R(0,1),o=y=>opt(a?[y.e.n,y.e.s]:[y.en],y.en),ans=o(x);return{q:a?x.en:nm(x.e),sub:a?'是哪一個元素？':'英文名稱是？',ans,opts:shuf([ans,...shuf(EN.filter(y=>y!==x)).slice(0,2).map(o)]),full:`${x.en} = ${nm(x.e)}`,why:`原子序 ${x.e.z}`,tab:'en',say:x.en}}
  const x=draw(L.e||E);if(x.z>103)t=pick(['sz','zs']);
  const mk=(q,sub,f,o)=>{const ans=f(x);return{q,sub,ans,opts:shuf([ans,...o.map(f)]),full:x.z>103?`${x.s} = 第 ${x.z} 號`:info(x),why:`在週期表第 ${per(x.z)} 週期`,tab:'tbl',el:x.z}},S=e=>opt([e.s],e.s),N=e=>opt([e.n],e.n),Z=e=>opt([String(e.z),'號'],e.z);
  const near=()=>shuf([1,2,3,-1,-2,-3,8,-8]).map(d=>E[x.z-1+d]).filter(e=>e&&(x.z>103?e.z>95:1)).slice(0,2);
  return t=='ns'?mk(x.n,'元素符號是？',S,like(x,L.e)):t=='sn'?mk(x.s,'是哪一個元素？',N,like(x,L.e)):t=='nz'?mk(nm(x),'原子序是幾號？',Z,near()):t=='zn'?mk(`第 ${x.z} 號`,'是哪一個元素？',e=>e.z>103?S(e):opt([e.n,e.s],e.s),near()):t=='sz'?mk(x.s,'原子序是幾號？',Z,near()):mk(`第 ${x.z} 號`,'元素符號是？',S,near())},
 bill(L){const e=pick(L.e||rg(1,36));return e.z>103?[e.s,`第 ${e.z} 號`]:[nm(e),`第 ${e.z} 號`]},
 tab0:L=>({f:'fact',c:'cls',cp:'cp',io:'io',en:'en',kn:'kn',rx:'rx',cn:'cn'})[L.ty[0]]||'tbl', tabs:()=>[['tbl','週期表'],['cls','分類'],['kn','觀念'],['cp','化學式'],['cn','俗名'],['io','離子'],['rx','反應'],['fact','應用'],['en','英文']],
 sheet(k,L){if(k=='cls')return CL.map(c=>`<div class="hot"><h3>${c.n}</h3><p>${c.e.map(nm).join('、')}</p></div>`).join('');
  if(k=='cn')return CNM.map(c=>`<div class="wd"><b>${c.u}</b>${c.s}<br>${c.n}</div>`).join('');if(k=='kn'||k=='rx')return(k=='kn'?KN:RX).map(f=>`<div class="hot"><p>${f.q}</p><p><b>${f.a}</b>　${f.why}</p></div>`).join('');
  if(k=='cp'||k=='io')return(k=='cp'?CP:IO).map(c=>`<div class="wd"><b>${c.s}</b>${c.n}</div>`).join('');
  if(k=='en')return EN.map(c=>`<button class="wd" data-say="${c.en}"><b>${c.en}</b>${nm(c.e)}</button>`).join('');
  if(k=='fact')return FT.map(f=>`<div class="hot"><p>${f.why}</p><p><b>${nm(f.a)}</b></p></div>`).join('');
  const on=new Set((L&&L.e&&L.e.length<118?L.e:[]).map(e=>e.z)),kind=z=>[2,10,18,36,54,86,118].includes(z)?'g':[1,6,7,8,9,15,16,17,34,35,53].includes(z)?'n':[5,14,32,33,51,52,84,85,117].includes(z)?'s':'m';
  const pos=z=>{if(z>=57&&z<=71)return[8,z-57+3];if(z>=89&&z<=103)return[9,z-89+3];const p=per(z),st=[1,3,11,19,37,55,87][p-1],i=z-st;let c;if(p==1)c=z==1?1:18;else if(p<4)c=i<2?i+1:i+11;else if(p<6)c=i+1;else c=i<2?i+1:i-13;return[p,c]};
  return`<div class="wide"><p>顏色：<span class="ky m">金屬</span> <span class="ky s">類金屬</span> <span class="ky n">非金屬</span> <span class="ky g">稀有氣體</span>　左右滑動看全部</p></div><div class="wide pt">${E.map(e=>{const[a,b]=pos(e.z);return`<div class="${kind(e.z)}${on.has(e.z)?' on':''}" style="grid-row:${a};grid-column:${b}"><small>${e.z}</small><b>${e.s}</b>${e.n}</div>`}).join('')}</div>`}};}

/* ── 4 成語 ── */
{/* 教育部原文照存；只在畫面上拿掉 Excel 的換行記號 _x000D_（後面本來就接著換行），文字不動 */
const esc=t=>String(t).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
window.IDSRC='標「教育部」的釋義取自：中華民國教育部《成語典》（2020版；文字資料庫版本 dict_idioms_2020_20260929），<a href="https://dict.idioms.moe.edu.tw/" target="_blank" rel="noopener">dict.idioms.moe.edu.tw</a>，依 <a href="https://creativecommons.org/licenses/by-nd/3.0/tw/" target="_blank" rel="noopener">CC BY-ND 3.0 臺灣</a> 授權使用，內容未修改。<a href="moe-idioms-license.pdf" target="_blank" rel="noopener">教育部成語典公眾授權使用說明（PDF）</a>';
const pz=(i,s)=>s?{k:+s[0],x:[...s.slice(1)]}:null;
const TR=IDIOMS.map(([n,th],t)=>({n,th:th.map(([m,ws],i)=>{const a=ws.map(([w,b1,b2,d,h])=>({w,c:[...w],b:[pz(w,b1),pz(w,b2)].filter(Boolean),d,dv:d.replace(/_x000D_/g,''),h:h||d,src:!!h,t,i}));a.n=m;return a})}));TR.forEach(t=>t.all=t.th.flat());const every=TR.flatMap(t=>t.all);
const blank=(x,ks)=>x.c.map((c,i)=>ks.includes(i)?'□':c).join(''), ch=(c,v)=>({ls:[c],t:c,v});
const fill=(x,b,q,tag)=>{const ans=ch(x.c[b.k],1);return{q,sub:x.h,tag,ans,opts:shuf([ans,...b.x.map(c=>ch(c,0))]),full:x.w,why:x.dv,tab:x.t+'.'+x.i,tile:1}};
const uniq=x=>new Set(x.c).size==4;
const TY=[['0','補一個字'],['1','挑錯字'],['2','補兩個字']];
GAMES.idioms={nm:'國語成語',unit:'句',tab:'國語成語',col:'#8c2f63',N:4,catT:'選程度和題型，會越來越快',cats:['國中','高中'].flatMap((n,t)=>[[t+'.a',n+'全部',TR[t].all.length],...TY.map(([k,m])=>[t+'.'+k,n==='國中'?'國中'+m.replace('個',''):'高中'+m.replace('個','')])]),
 tracks:TR.map(t=>({n:t.n,c:t.all.length,lv:[...t.th.map(a=>({n:a.n,s:a.slice(0,2).map(x=>x.w).join('、')+'…',w:a})),{n:'總複習',s:t.n+' '+t.all.length+' 個成語',w:t.all}]})),
 endless:k=>{const[t,y]=k.split('.');return{w:(TR[t]||TR[0]).all,ty:y=='a'||y==null?null:+y}},
 get(L,p){const x=draw(L.w);let y=L.ty??(p<.35?0:p<.65?R(0,1):R(0,2));if(y==1&&!uniq(x))y=0;if(y==2&&x.b.length<2)y=0;
  if(y==0){const b=pick(x.b);return fill(x,b,blank(x,[b.k]),'補一個字')}
  if(y==1){const b=pick(x.b),bad=pick(b.x.filter(c=>!x.c.includes(c))),cs=x.c.map((c,i)=>i==b.k?bad:c),opts=cs.map((c,i)=>ch(c,i==b.k?1:0));return{q:cs.join(''),sub:x.h,tag:'挑出錯字',ans:opts[b.k],opts,full:x.w,why:`「${bad}」要改成「${x.c[b.k]}」。${x.dv}`,tab:x.t+'.'+x.i,tile:1}}
  const[a,b]=x.b.slice().sort((m,n)=>m.k-n.k),q=fill(x,a,blank(x,[a.k,b.k]),'補兩個字：第一個');q.next=fill(x,b,blank(x,[b.k]),'補兩個字：第二個');return q},
 bill:L=>{const w=pick(L.w).w;return[w.slice(0,2),w.slice(2)]}, tab0:L=>L.w[0].t+'.'+L.w[0].i,
 tabs:k=>TR[+k.split('.')[0]].th.map((a,i)=>[k.split('.')[0]+'.'+i,a.n]),
 sheet:k=>{const[t,i]=k.split('.'),a=TR[t].th[i];return a.map(x=>`<div class="hot"><h3>${x.w}${x.src?'<small class="mo">教育部</small>':''}</h3><p class="pl">${esc(x.dv)}</p></div>`).join('')+(a.some(x=>x.src)?`<div class="isrc">${IDSRC}</div>`:'')}}}
}
