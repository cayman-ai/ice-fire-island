/* 進場畫面「山門」：夜色山門、月相照台灣日期、月圓才有嫦娥和玉兔、竹林裡會眨的眼睛、偶爾蛙鳴鳥叫。
   按「入山門」或四科木牌進遊戲選單；今日任務／錯題本／修煉日誌直接打開那一項。
   分享成績連結（#rp=）不顯示山門。
   一打開就先顯示（在 3D 遊戲程式之前載入），3D 在後面準備；按鈕要做的事等遊戲準備好才做。 */
(()=>{
if(location.hash.startsWith('#rp='))return;
const $=s=>document.querySelector(s);
const ready=f=>{if(window.__play)f();else setTimeout(()=>ready(f),50)};
const SUB=[['units','單位換算','52 種','U'],['words','英文單字','2,453 字','E'],['elements','化學元素','481 題','C'],['idioms','國語成語','1,500 句','I']];

const css=`
#gt{position:fixed;inset:0;z-index:1000;overflow:hidden;background:#0b211c;color:#eef3dc;font:500 16px/1.5 "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif;transition:opacity .45s}
#gt.out{opacity:0;pointer-events:none}
#gt *{box-sizing:border-box;min-width:0}
#gt button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#gt button:focus-visible{outline:3px solid #fff4c4;outline-offset:2px}
#gt h1,#gt p{margin:0}
#gt .g-bg{position:absolute;inset:0;width:100%;height:100%;display:block}
#gt .g-shade{position:absolute;left:0;right:0;bottom:0;height:52%;background:linear-gradient(transparent,rgba(8,24,20,.82) 38%,rgba(8,24,20,.94));pointer-events:none}
#gt .g-ui{position:relative;height:100%;display:flex;flex-direction:column;gap:12px;max-width:500px;margin:0 auto;padding:max(24px,calc(env(safe-area-inset-top) + 16px)) 16px max(14px,env(safe-area-inset-bottom))}
#gt h1{font:900 clamp(46px,13vw,66px)/1.05 "Noto Serif TC","Songti TC","PMingLiU",serif;color:#f3e6ae;letter-spacing:.06em;text-shadow:0 3px 0 #06140f,0 0 24px rgba(217,194,122,.35)}
#gt .g-tag{font:700 18px/1.4 "Noto Serif TC","Songti TC",serif;margin-top:6px}
#gt .g-tag i{font-style:normal;color:#d9c27a}
#gt .g-sp{flex:1}
#gt .g-ctl{display:grid;gap:10px}
#gt .g-sub{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding-top:9px}
#gt .g-sub button{display:flex;align-items:center;gap:8px;min-height:56px;padding:6px 10px;text-align:left;line-height:1.2;background:linear-gradient(#6b4a30,#4f3422);border:1.5px solid #c9a46a;border-radius:6px 6px 14px 14px;color:#fbefd0;position:relative}
#gt .g-sub button::before{content:"";position:absolute;top:-9px;left:50%;width:2px;height:9px;background:#c9a46a}
#gt .g-sub svg{width:30px;height:30px;flex:none}
#gt .g-sub b{display:block;font-size:16px;font-weight:900}
#gt .g-sub small{font-size:13px;color:#e8cfa0}
#gt .g-go{min-height:56px;border-radius:28px;background:#d9c27a;color:#11231d;border:2px solid #fff1bd;box-shadow:0 5px 0 #7d6a2c;font:900 22px/1 "Noto Serif TC","Songti TC",serif;letter-spacing:.1em}
#gt .g-go:active{transform:translateY(4px);box-shadow:0 1px 0 #7d6a2c}
#gt .g-dy{display:flex;gap:6px}
#gt .g-dy button{flex:1;min-height:44px;border-radius:12px;border:1.5px solid #4c7a69;background:rgba(9,28,23,.7);font-weight:700;font-size:14px;line-height:1.15}
#gt .g-dy small{display:block;font-size:13px;color:#d9c27a}#gt .g-dy small:empty{display:none}
#gt .g-cr{justify-self:center;min-height:32px;padding:0 10px;font-size:13px;color:#a9c2b0;text-decoration:underline}
#gt .g-crt{font-size:13px;color:#cfe0cd;background:rgba(9,28,23,.94);border:1.5px solid #4c7a69;border-radius:12px;padding:8px 12px}#gt .g-crt a{color:#d9c27a}
#gt #g-snd{margin-top:8px;min-height:40px;padding:0 14px;border-radius:20px;border:1.5px solid #d9c27a;background:rgba(9,28,23,.8);font-weight:700;font-size:14px;color:#f3e6ae;display:inline-flex;align-items:center;gap:6px}
#gt #g-snd svg{width:18px;height:18px}#gt #g-snd[aria-pressed=true]{background:#d9c27a;color:#11231d}
#gt .g-sway{transform-box:fill-box;transform-origin:50% 0;animation:g-sway 3.2s ease-in-out infinite alternate}
@keyframes g-sway{from{transform:rotate(-5deg)}to{transform:rotate(5deg)}}
#gt .g-tw{animation:g-tw 2.4s ease-in-out infinite alternate}
@keyframes g-tw{from{opacity:.25}to{opacity:1}}
#gt .g-fly{animation:g-fly 3.6s ease-in-out infinite alternate}
@keyframes g-fly{from{transform:translate(0,0)}to{transform:translate(-6px,-10px)}}
#gt .g-rib{transform-box:fill-box;transform-origin:100% 0;animation:g-rib 2.4s ease-in-out infinite alternate}
@keyframes g-rib{from{transform:rotate(-6deg)}to{transform:rotate(8deg)}}
#gt .g-hop{animation:g-hop .6s ease-in-out infinite alternate}
@keyframes g-hop{from{transform:translateY(0)}to{transform:translateY(-4px)}}
#gt .g-pound{transform-box:view-box;transform-origin:676px 286px;animation:g-pound .6s ease-in-out infinite alternate}
@keyframes g-pound{from{transform:rotate(-15deg)}to{transform:rotate(22deg)}}
#gt .g-blink{transform-box:fill-box;transform-origin:center;animation:g-blink 5s infinite}
@keyframes g-blink{0%,88%,100%{transform:scaleY(1)}93%{transform:scaleY(.08)}}
@media (prefers-reduced-motion:reduce){#gt *,#gt{animation:none!important;transition:none!important}}
@media (max-height:700px){#gt h1{font-size:44px}#gt .g-tag{font-size:16px}#gt .g-sub button,#gt .g-go{min-height:50px}#gt .g-dy button{min-height:40px}#gt .g-ui{gap:9px}}
@media (min-width:900px) and (min-aspect-ratio:4/3){
 #gt .g-ui{max-width:none;display:grid;grid-template-columns:minmax(0,1fr) 400px;grid-template-rows:auto minmax(0,1fr);column-gap:5vw;row-gap:16px;padding:60px 6vw 40px;align-content:center}
 #gt .g-hd{grid-column:2;grid-row:1}#gt .g-ctl{grid-column:2;grid-row:2;align-self:start}#gt .g-sp{display:none}
 #gt .g-shade{left:auto;top:0;height:auto;width:46%;background:linear-gradient(90deg,transparent,rgba(8,24,20,.8) 30%,rgba(8,24,20,.92))}
}`;

const ICON={U:'<rect x="3" y="11" width="26" height="10" rx="2" fill="#d9c27a" stroke="#5a4a20" stroke-width="1.5"/><path d="M8 11v5M13 11v3M18 11v5M23 11v3" stroke="#5a4a20" stroke-width="1.5"/>',
 E:'<path d="M5 6h16l6 6v14H5Z" fill="#eef3dc" stroke="#4b4a86" stroke-width="1.5"/><text x="15" y="23" text-anchor="middle" font-size="12" font-weight="900" fill="#4b4a86" font-family="Arial,sans-serif">ABC</text>',
 C:'<path d="M12 4h8M14 4v8L6 26a2 2 0 0 0 2 3h16a2 2 0 0 0 2-3L18 12V4" fill="#8fe0ff" stroke="#1d6378" stroke-width="1.5" stroke-linejoin="round"/><circle cx="14" cy="22" r="2" fill="#fff"/><circle cx="19" cy="25" r="1.4" fill="#fff"/>',
 I:'<rect x="5" y="4" width="22" height="24" rx="3" fill="#f4ecd2" stroke="#7c3a56" stroke-width="1.5"/><path d="M10 10h12M10 15h12M10 20h8" stroke="#7c3a56" stroke-width="2" stroke-linecap="round"/><rect x="19" y="18" width="7" height="7" rx="1" fill="#a3271c"/>'};

const MONK=`<ellipse cx="30" cy="83" rx="19" ry="3.2" fill="#000" opacity=".35"/><ellipse cx="22" cy="80" rx="6" ry="3" fill="#2a1c16"/><ellipse cx="38" cy="80" rx="6" ry="3" fill="#2a1c16"/>
<path d="M13 45 Q30 36 47 45 L51 77 Q30 83 9 77Z" fill="#e0953a"/><path d="M30 39 Q44 41 47 45 L51 77 Q41 81 30 81Z" fill="#b8662b" opacity=".6"/><path d="M17 46 L43 72 L38 76 L13 51Z" fill="#8a2f24"/>
<ellipse cx="12" cy="58" rx="5" ry="9" fill="#e0953a" transform="rotate(18 12 58)"/><ellipse cx="48" cy="58" rx="5" ry="9" fill="#b8662b" transform="rotate(-18 48 58)"/>
<rect x="38" y="60" width="16" height="12" rx="2" fill="#d9c27a" stroke="#7d6a2c" stroke-width="1.2" transform="rotate(-12 46 66)"/>
<circle cx="16.5" cy="27" r="3.6" fill="#eab88e"/><circle cx="43.5" cy="27" r="3.6" fill="#e3ab80"/><circle cx="30" cy="25" r="14.5" fill="#f3cba2"/>
<path d="M30 10.5 A14.5 14.5 0 0 1 44.5 25 A14.5 14.5 0 0 1 36 38 Q42 26 30 10.5Z" fill="#e3ab80" opacity=".7"/><path d="M20 16 Q24 12 29 11.5" stroke="#fff4e0" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/>
<ellipse cx="25" cy="27" rx="1.9" ry="2.4" fill="#2a1c16"/><ellipse cx="35" cy="27" rx="1.9" ry="2.4" fill="#2a1c16"/>
<circle cx="21.5" cy="31.5" r="2.6" fill="#ff8f80" opacity=".45"/><circle cx="38.5" cy="31.5" r="2.6" fill="#ff8f80" opacity=".45"/><path d="M26.5 32.5 Q30 35.5 33.5 32.5" stroke="#7a3a24" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;

const FAIRY=`<path d="M684 288h20l-3 15h-14Z" fill="#8a6a52"/><ellipse cx="694" cy="288" rx="10" ry="2.5" fill="#5a4030"/>
<g class="g-hop"><circle cx="648" cy="293" r="4.5" fill="#fff"/><ellipse cx="662" cy="290" rx="16" ry="13" fill="#fff" stroke="#c9b97a" stroke-width="1.5"/>
<ellipse cx="668" cy="257" rx="3.6" ry="11" fill="#fff" stroke="#c9b97a" stroke-width="1.2" transform="rotate(-14 668 257)"/><ellipse cx="677" cy="258" rx="3.6" ry="11" fill="#fff" stroke="#c9b97a" stroke-width="1.2" transform="rotate(12 677 258)"/>
<ellipse cx="668" cy="258" rx="1.4" ry="7" fill="#ffb6c8" transform="rotate(-14 668 258)"/><circle cx="674" cy="275" r="9.5" fill="#fff" stroke="#c9b97a" stroke-width="1.5"/>
<circle cx="678" cy="273" r="1.8" fill="#d8432f"/><circle cx="683" cy="277" r="1.3" fill="#ffb6c8"/>
<g class="g-pound"><line x1="676" y1="286" x2="696" y2="278" stroke="#6b4a30" stroke-width="3.5" stroke-linecap="round"/><ellipse cx="677" cy="287" rx="4" ry="3" fill="#fff" stroke="#c9b97a"/></g></g>
<g transform="translate(640 82) scale(1.1)"><g class="g-fly">
<path class="g-rib" d="M14 40 Q-20 28 -46 52 Q-60 64 -40 72 Q-30 58 -12 56 Q2 54 14 48Z" fill="#ff8fb0" opacity=".9"/>
<path class="g-rib" style="transform-origin:0 0;animation-delay:-1.2s" d="M46 38 Q66 44 72 64 Q74 76 62 76 Q62 62 54 56 Q48 52 44 48Z" fill="#8fe0ff" opacity=".75"/>
<path d="M22 34 Q20 64 4 96 Q30 88 64 98 Q50 66 44 34Z" fill="#fbf3e0"/><path d="M33 34 L44 34 Q50 66 64 98 Q50 94 40 94 Q38 64 33 34Z" fill="#e6d9bc"/>
<path d="M24 33 Q22 18 33 14 Q44 18 42 33Z" fill="#ffd6e2"/><rect x="20" y="32" width="26" height="6" rx="3" fill="#d8432f"/>
<path d="M26 20 Q14 22 8 12" stroke="#ffd6e2" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M40 20 Q52 26 56 36" stroke="#ffd6e2" stroke-width="5" fill="none" stroke-linecap="round"/>
<circle cx="8" cy="12" r="2.8" fill="#f6d6b8"/><circle cx="56" cy="36" r="2.8" fill="#f6d6b8"/><circle cx="33" cy="6" r="7.5" fill="#f6d6b8"/>
<path d="M25 6 Q26 -4 33 -2 Q41 -4 41 6 Q40 0 33 1 Q27 0 25 6Z" fill="#2a1c16"/><circle cx="33" cy="-6" r="5" fill="#2a1c16"/><circle cx="38" cy="-7" r="1.8" fill="#d9c27a"/>
<path d="M29 7 q1.5 1.2 3 0 M35 7 q1.5 1.2 3 0" stroke="#2a1c16" stroke-width="1" fill="none"/><circle cx="29" cy="10" r="1.6" fill="#ff8f80" opacity=".5"/><circle cx="38" cy="10" r="1.6" fill="#ff8f80" opacity=".5"/>
</g></g>`;

const LANT=x=>`<g class="g-sway"><line x1="${x}" y1="438" x2="${x}" y2="500" stroke="#2a1c16" stroke-width="2"/><circle cx="${x}" cy="520" r="44" fill="url(#g-lglow)"/><ellipse cx="${x}" cy="522" rx="15" ry="20" fill="#d8432f"/><rect x="${x-6}" y="500" width="12" height="4" fill="#d9c27a"/><rect x="${x-6}" y="540" width="12" height="4" fill="#d9c27a"/></g>`;

const svg=`<svg class="g-bg" id="g-svg" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
<defs><radialGradient id="g-glow"><stop offset="0" stop-color="#f3e6ae" stop-opacity=".45"/><stop offset="1" stop-color="#f3e6ae" stop-opacity="0"/></radialGradient>
<radialGradient id="g-eglow"><stop offset="0" stop-color="#ffe14a" stop-opacity=".35"/><stop offset="1" stop-color="#ffe14a" stop-opacity="0"/></radialGradient>
<radialGradient id="g-lglow"><stop offset="0" stop-color="#ff9a5a" stop-opacity=".6"/><stop offset="1" stop-color="#ff9a5a" stop-opacity="0"/></radialGradient>
<linearGradient id="g-night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#06150f"/><stop offset=".7" stop-color="#1f4f43"/><stop offset="1" stop-color="#16382f"/></linearGradient>
<clipPath id="g-mclip"><path id="g-mcp"/></clipPath></defs>
<rect x="-3000" y="-200" width="7000" height="1400" fill="url(#g-night)"/><g id="g-st"></g>
<g id="g-moon"><circle id="g-mhalo" cx="650" cy="235" r="190" fill="url(#g-glow)"/><circle cx="650" cy="235" r="78" fill="#2a4a40" opacity=".55"/><path id="g-mlit" fill="#f3e6ae"/>
<g clip-path="url(#g-mclip)"><circle cx="618" cy="212" r="13" fill="#e6d79a"/><circle cx="604" cy="252" r="7" fill="#e6d79a"/><circle cx="670" cy="196" r="6" fill="#e6d79a"/><circle cx="690" cy="260" r="10" fill="#e6d79a"/></g>
<g id="g-fairy">${FAIRY}</g></g>
<path d="M-3000 470 L-200 470 Q-100 420 0 520 Q120 380 240 470 Q330 340 470 450 Q600 330 720 440 Q860 350 1000 470 Q1120 380 1240 450 L4000 450 V1200H-3000Z" fill="#2f5f52" opacity=".75"/>
<path d="M-3000 560 L-160 560 Q-80 520 0 600 Q160 470 300 560 Q420 480 520 560 Q680 450 820 560 Q920 500 1000 560 Q1100 500 1200 560 L4000 560 V1200H-3000Z" fill="#1d443a"/>
<ellipse cx="500" cy="600" rx="520" ry="40" fill="#cfe8d8" opacity=".07"/>
<g id="g-bm"></g><g id="g-ey"></g>
<path d="M430 640 H570 L640 760 H360Z" fill="#3b4a44"/><path d="M430 640H570L580 657H420Z" fill="#5d6e66"/>
<path d="M400 700 H600 L700 1000 H300Z" fill="#46564f"/><path d="M400 700H600L606 714H394Z" fill="#6b7d74"/>
<path d="M370 780 H630 L760 1000 H240Z" fill="#3b4a44"/><path d="M370 780H630L638 796H362Z" fill="#5d6e66"/>
<rect x="380" y="640" width="240" height="14" fill="#2a3530"/>
<rect x="398" y="420" width="32" height="222" fill="#6b2a22"/><rect x="398" y="420" width="9" height="222" fill="#8a3a2c"/>
<rect x="570" y="420" width="32" height="222" fill="#5a2019"/><rect x="570" y="420" width="9" height="222" fill="#7a3226"/>
<rect x="386" y="620" width="56" height="24" rx="3" fill="#5d6e66"/><rect x="558" y="620" width="56" height="24" rx="3" fill="#4f5f58"/>
<rect x="370" y="412" width="260" height="26" fill="#4a2f28"/><rect x="370" y="412" width="260" height="6" fill="#6a4538"/>
<path d="M330 398 Q420 380 500 352 Q580 380 670 398 L690 380 L660 384 Q580 362 500 330 Q420 362 340 384 L310 380Z" fill="#24433d" stroke="#d9c27a" stroke-width="3" stroke-linejoin="round"/>
<path d="M350 412 Q500 392 650 412 L640 398 Q500 380 360 398Z" fill="#16302a"/>
<rect x="436" y="444" width="128" height="50" rx="4" fill="#d9c27a" stroke="#fff1bd" stroke-width="2.5"/>
<text x="500" y="481" text-anchor="middle" font-family="Noto Serif TC,serif" font-weight="900" font-size="30" fill="#11231d">練武功</text>
${LANT(414)}${LANT(586)}
<svg x="466" y="548" width="68" height="98" viewBox="0 0 60 86">${MONK}</svg>
<g id="g-bf"></g></svg>`;

const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
const el=document.createElement('div');el.id='gt';el.setAttribute('role','dialog');el.setAttribute('aria-label','練武功 山門');
el.innerHTML=svg+`<div class="g-shade"></div><div class="g-ui">
<div class="g-hd"><h1>練武功</h1><p class="g-tag">每天十分鐘，<i>邊玩邊練功</i></p><button id="g-snd" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9Z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg><span>開聲音</span></button></div>
<div class="g-sp"></div>
<div class="g-ctl"><div class="g-sub">${SUB.map(([k,n,c,i])=>`<button data-k="${k}"><svg viewBox="0 0 32 32" aria-hidden="true">${ICON[i]}</svg><span><b>${n}</b><small>${c}</small></span></button>`).join('')}</div>
<button class="g-go" id="g-go">入山門</button>
<div class="g-dy"><button data-b="dyT">今日任務<small data-s="dyTs"></small></button><button data-b="dyW">錯題本<small data-s="dyWs"></small></button><button data-b="dyR">修煉日誌<small data-s="dyRs"></small></button></div>
<button class="g-cr" id="g-cr" aria-expanded="false">音效出處</button><p class="g-crt" id="g-crt" hidden>蛙鳴：<a href="https://commons.wikimedia.org/wiki/File:Microhyla_laterite_call_(10.1371-journal.pone.0149727).wav" target="_blank" rel="noopener">Seshadri KS 等（2016）PLoS ONE</a>，<a href="https://creativecommons.org/licenses/by/4.0" target="_blank" rel="noopener">CC BY 4.0</a>，經 Wikimedia Commons，已剪輯。鳥叫為程式合成。</p>
</div></div>`;
document.body.appendChild(el);
const q=s=>el.querySelector(s);

/* 竹子、星星、眼睛 */
const rnd=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(7);
const bam=(x,top,w,col,lc)=>{let o=`<rect x="${x}" y="${top}" width="${w}" height="${1000-top}" fill="${col}"/>`;for(let y=top+60+rnd()*40;y<1000;y+=70+rnd()*30)o+=`<rect x="${x-1}" y="${y}" width="${w+2}" height="3" fill="${lc}"/>`;
 for(let k=0;k<4;k++){const y=top+40+rnd()*380,d=rnd()<.5?-1:1,L=50+rnd()*40;o+=`<path d="M${x+w/2} ${y} q${d*L*.5} -14 ${d*L} 6 q${-d*L*.5} 4 ${-d*L} -6Z" fill="${lc}"/>`}return o};
const grove=(xs,col,lc,top)=>xs.map(x=>bam(x,top+rnd()*80,10+rnd()*8,col,lc)).join('');
q('#g-st').innerHTML=Array.from({length:70},()=>`<circle class="g-tw" style="animation-delay:${(rnd()*2.4).toFixed(2)}s" cx="${(rnd()*3000-1000).toFixed(0)}" cy="${(rnd()*330).toFixed(0)}" r="${(1+rnd()*2).toFixed(1)}" fill="#f3e6ae"/>`).join('');
q('#g-bm').innerHTML=grove([-640,-520,-400,-280,-160,-60,40,110,170,240,300,750,820,880,950,1060,1170,1290,1410,1530,1660],'#163a31','#1f4f43',250);
q('#g-ey').innerHTML=[[332,548,0],[668,580,1.3],[304,630,2.6],[712,468,3.4],[160,560,.7],[860,620,2],[930,470,4.1],[-150,600,1.8],[-380,520,3],[1150,560,.4]].map(([x,y,dl],i)=>{const c=i%2?'#b6ff7a':'#ffe14a';return `<g class="g-blink" style="animation-delay:${dl}s;animation-duration:${4.5+i%3}s"><circle cx="${x}" cy="${y}" r="26" fill="url(#g-eglow)"/>${[-9,9].map(o=>`<ellipse cx="${x+o}" cy="${y}" rx="5.5" ry="6.5" fill="${c}"/><ellipse cx="${x+o}" cy="${y}" rx="1.6" ry="5" fill="#11231d"/>`).join('')}</g>`}).join('');
q('#g-bf').innerHTML=grove([-720,-590,-470,-330,-210,-90,-10,60,140,890,960,1070,1190,1320,1450,1590,1720],'#0a1f1a','#123229',120);

/* 月相：台灣日期當晚 9 點的日月角距；月圓前後一晚才有嫦娥和玉兔 */
{const r=Math.PI/180,s=x=>Math.sin(x*r),ds=new Date(Date.now()+8*36e5).toISOString().slice(0,10),d=Date.parse(ds+'T21:00:00+08:00')/864e5-10957.5;
 const L1=218.316+13.176396*d,M1=134.963+13.064993*d,F=93.272+13.22935*d,D0=297.85+12.190749*d,M=357.529+.98560028*d,L=280.459+.98564736*d;
 const lm=L1+6.289*s(M1)+1.274*s(2*D0-M1)+.658*s(2*D0)+.214*s(2*M1)-.186*s(M)-.114*s(2*F),D=(((lm-L-1.915*s(M)-.02*s(2*M))%360)+360)%360;
 const full=Math.abs(D-180)<13,R=78,cx=650,cy=235,c=Math.cos(D*r),rx=(R*Math.abs(c)).toFixed(1),k=(1-c)/2;
 const p=full?`M${cx} ${cy-R}A${R} ${R} 0 1 1 ${cx} ${cy+R}A${R} ${R} 0 1 1 ${cx} ${cy-R}Z`:D<180?`M${cx} ${cy-R}A${R} ${R} 0 0 1 ${cx} ${cy+R}A${rx} ${R} 0 0 ${c>0?0:1} ${cx} ${cy-R}Z`:`M${cx} ${cy-R}A${R} ${R} 0 0 0 ${cx} ${cy+R}A${rx} ${R} 0 0 ${c>0?1:0} ${cx} ${cy-R}Z`;
 q('#g-mlit').setAttribute('d',p);q('#g-mcp').setAttribute('d',p);q('#g-fairy').style.display=full?'':'none';q('#g-mhalo').setAttribute('opacity',(full?1:.25+.75*k).toFixed(2))}

/* 今日任務等按鈕上的數字，照遊戲選單現在顯示的 */
const sync=()=>el.querySelectorAll('[data-s]').forEach(x=>{const m=document.getElementById(x.dataset.s);x.textContent=m?m.textContent.trim():''});
sync();ready(()=>{sync();setTimeout(sync,600)});

/* 聲音預設開：一打開先蛙鳴一聲，之後蛙鳴（真錄音 frog.mp3）或鳥叫（程式合成）7～16 秒隨機一次；關掉會記住 */
let AC=null,FB=null,on=true,first=false,snd=true;try{snd=localStorage.getItem('gt-snd')!=='0'}catch(e){}
const save=()=>{try{localStorage.setItem('gt-snd',snd?'1':'0')}catch(e){}};
const upd=()=>{const b=q('#g-snd');b.setAttribute('aria-pressed',snd);b.querySelector('span').textContent=snd?'關聲音':'開聲音'};
const tone=(t,f0,f1,dur,vol)=>{const o=AC.createOscillator(),g=AC.createGain();o.type='sine';o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+dur);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g).connect(AC.destination);o.start(t);o.stop(t+dur+.02)};
const bird=()=>{let t=AC.currentTime+.05;const n=2+Math.random()*4|0,b=2400+Math.random()*900;for(let i=0;i<n;i++){tone(t,b,b*1.6,.09,.05);t+=.13+Math.random()*.06}};
const frog=()=>{if(!FB)return bird();const s=AC.createBufferSource(),g=AC.createGain();s.buffer=FB;s.playbackRate.value=.92+Math.random()*.16;g.gain.value=.7;s.connect(g).connect(AC.destination);s.start(AC.currentTime+.05)};
const ok=()=>on&&snd&&AC&&AC.state==='running'&&!document.hidden;
const play=()=>{if(ok())(Math.random()<.5?frog:bird)()};
const tick=()=>setTimeout(()=>{if(!on)return;play();tick()},(7+Math.random()*9)*1000);
/* 第一聲：一打開就蛙鳴；瀏覽器擋自動播放時，等第一次點擊或按鍵立刻補叫 */
const kick=()=>{el.dataset.as=AC?AC.state:'none';if(first||!FB||!ok())return;first=true;el.dataset.first='1';frog();tick()};
try{AC=new(window.AudioContext||window.webkitAudioContext)();AC.onstatechange=kick}catch(e){}
if(AC){fetch('frog.mp3').then(r=>r.arrayBuffer()).then(b=>new Promise((y,n)=>AC.decodeAudioData(b,y,n))).then(b=>{FB=b;kick()}).catch(()=>{});AC.resume().then(kick).catch(()=>{})}
const wake=()=>{if(AC&&on)AC.resume().then(kick).catch(()=>{})},EV=['pointerdown','touchstart','keydown'];
EV.forEach(t=>addEventListener(t,wake,{capture:true,passive:true}));
upd();
q('#g-snd').addEventListener('click',()=>{snd=!snd;save();upd();if(snd&&AC)AC.resume().then(()=>{if(first)frog();else kick()}).catch(()=>{})});

/* 音效出處 */
q('#g-cr').addEventListener('click',()=>{const t=q('#g-crt'),o=t.hidden;t.hidden=!o;q('#g-cr').setAttribute('aria-expanded',o)});

/* 電腦寬螢幕：整座山門放進畫面，置中在右側選單左邊的空間 */
const WIDE=matchMedia('(min-width:900px) and (min-aspect-ratio:4/3)'),sv=q('#g-svg');
const fit=()=>{if(WIDE.matches){const W=innerWidth,H=innerHeight,Y0=40,VH=960,s=H/VH,free=W-W*.06-400-W*.025,x0=500-(free/2)/s;sv.setAttribute('viewBox',`${x0.toFixed(1)} ${Y0} ${(W/s).toFixed(1)} ${VH}`);sv.setAttribute('preserveAspectRatio','none')}else{sv.setAttribute('viewBox','0 0 1000 1000');sv.setAttribute('preserveAspectRatio','xMidYMin slice')}};
fit();addEventListener('resize',fit);

/* 進遊戲 */
const close=then=>{on=false;removeEventListener('resize',fit);EV.forEach(t=>removeEventListener(t,wake,{capture:true}));el.classList.add('out');try{AC&&AC.close()}catch(e){}setTimeout(()=>{el.remove();st.remove()},500);if(then)ready(then)};
q('#g-go').addEventListener('click',()=>close());
el.querySelectorAll('[data-k]').forEach(b=>b.addEventListener('click',()=>close(()=>{try{window.__play?.setGame(b.dataset.k)}catch(e){}})));
el.querySelectorAll('[data-b]').forEach(b=>b.addEventListener('click',()=>close(()=>document.getElementById(b.dataset.b)?.click())));
})();
