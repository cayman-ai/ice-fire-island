/* 武俠風：採用乙「月夜竹林」（甲 A 水墨江湖、丙 C 金漆武林保留備用）＋五款人物造型。
   人物造型取自冰火島上的劍客、俠女、斗笠刀客、書生、武僧、道長 */
const hsl={},hx=c=>'#'+c.getHexString();
const toneFn={A(c){c.getHSL(hsl);const red=(hsl.h<.05||hsl.h>.95)&&hsl.s>.45;c.setHSL(hsl.h,red?hsl.s*.8:hsl.s*.24,red?hsl.l*.92:.1+hsl.l*.84)},
 B(c){c.getHSL(hsl);const warm=(hsl.h<.14||hsl.h>.95)&&hsl.s>.4;c.setHSL(warm?hsl.h:hsl.h*.45+.45*.55,warm?hsl.s*.7:Math.min(.5,hsl.s*.6+.1),hsl.l*(warm?.52:.42)+.012)},
 C(c){c.getHSL(hsl);c.setHSL(hsl.h,Math.min(1,hsl.s*1.08),hsl.l*.97);c.lerp(new T3.Color('#ffb84d'),.07)}};
const tn=(h,k)=>{const c=new T3.Color(h);toneFn[k](c);return hx(c)},mixc=(a,b,t)=>hx(new T3.Color(a).lerp(new T3.Color(b),t));
const SKS={
 A:{n:'水墨江湖',font:'"LXGW WenKai TC","Kaiti TC","BiauKai","Noto Serif TC",serif',col:{units:'#3d5a4c',words:'#4a4460',elements:'#2f5563',idioms:'#7a2f26'},roof:'#4a4a48',wall:'#efeae0',beam:'#5a4a40',cloud:'#f4f1e8',post:'#6b5a48',hemi:['#ffffff','#b9b4a8',1.95],dir:['#fff8ea',1.7]},
 B:{n:'月夜竹林',font:'"Noto Serif TC","Songti TC","PMingLiU",serif',col:{units:'#1f6b52',words:'#4b4a86',elements:'#1d6378',idioms:'#7c3a56'},roof:'#24433d',wall:'#6f7f72',beam:'#4a2f28',cloud:'#5d8f8a',post:'#5b4a34',hemi:['#e6eee4','#4a5a50',1.65],dir:['#fff0d8',1.75]},
 C:{n:'金漆武林',font:'"Noto Serif TC","Songti TC","PMingLiU",serif',col:{units:'#1e6a52',words:'#5b3a86',elements:'#17607a',idioms:'#a3271c'},roof:'#2f7d6b',wall:'#fbf0d8',beam:'#b8332a',cloud:'#fff1cc',post:'#b8332a',hemi:['#fffaf0','#c9a070',1.85],dir:['#ffeccb',2.2]}};
let SK=SKS.B,SKID='B';
const TH0=JSON.parse(JSON.stringify(TH));

/* ── 天空 ── */
const ridge=(x,w,s,f)=>{const u=x/w*Math.PI*2;return Math.abs(Math.sin(u*f+s))*.5+Math.abs(Math.sin(u*(f*2+1)+s*2.3))*.28+Math.abs(Math.sin(u*(f*5+2)+s*4.1))*.13+Math.sin(u*(f*11)+s)*.04};
paintSky=function(t){const w=2048,h=1024,c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d'),H=h*.848,o=TH0[curTh]||TH0.park,nt=curTh=='night'||curTh=='space';seed=11+curTh.length*7;
 const grad=(st)=>{const q=g.createLinearGradient(0,h*.06,0,H);st.forEach((k,i)=>q.addColorStop(i/(st.length-1),k));g.fillStyle=q;g.fillRect(0,0,w,h)};
 const hill=(y,a,s,f,top,bot,line)=>{const q=g.createLinearGradient(0,H-y-a,0,H+6);q.addColorStop(0,top);q.addColorStop(1,bot);g.fillStyle=q;g.beginPath();g.moveTo(0,h);for(let x=0;x<=w;x+=4)g.lineTo(x,H-y-ridge(x,w,s,f)*a);g.lineTo(w,h);g.fill();if(line){g.strokeStyle=line;g.lineWidth=2.5;g.beginPath();for(let x=0;x<=w;x+=4)g.lineTo(x,H-y-ridge(x,w,s,f)*a);g.stroke()}};
 const disc=(x,y,r,k,gl)=>{const q=g.createRadialGradient(x,y,r*.8,x,y,r*3.4);q.addColorStop(0,gl+'88');q.addColorStop(1,gl+'00');g.fillStyle=q;g.fillRect(0,0,w,h);g.fillStyle=k;g.beginPath();g.arc(x,y,r,0,7);g.fill()};
 const sx=w*o.sp[0],sy=H-h*(.24+o.sp[1]*.45);
 if(SKID=='A'){const ti=k=>mixc(nt?'#c9ccd0':'#f6f1e4',k,.16);grad([ti(o.sky[0]),ti(o.sky[1]),t.fog]);disc(sx,sy,nt?46:40,nt?'#fbf8ee':'#c4432f',nt?'#ffffff':'#e8a08a');
  hill(70,230,1.2,2,'rgba(70,74,78,.34)','rgba(70,74,78,0)');hill(40,190,3.1,3,'rgba(52,56,60,.46)','rgba(60,64,68,0)');hill(14,130,5.2,4,'rgba(34,38,42,.6)','rgba(60,64,68,.02)');hill(0,64,2.2,7,'rgba(26,30,32,.62)',t.fog);
  g.strokeStyle='rgba(30,30,30,.75)';g.lineWidth=3;for(let i=0;i<9;i++){const x=sx+rr(80,360),y=sy+rr(-60,60),q=rr(7,13);g.beginPath();g.moveTo(x-q,y-q*.5);g.quadraticCurveTo(x-q*.4,y-q*.5,x,y);g.quadraticCurveTo(x+q*.4,y-q*.5,x+q,y-q*.5);g.stroke()}}
 if(SKID=='B'){grad([mixc('#04110f',o.sky[0],.1),mixc('#0d3530',o.sky[1],.14),t.fog]);for(let i=0;i<320;i++){g.fillStyle=`rgba(235,250,240,${rr(.25,.95)})`;g.beginPath();g.arc(rr(0,w),rr(0,H*.8),rr(.7,2.2),0,7);g.fill()}
  disc(sx,sy-30,84,'#f6f3d4','#dff0c8');g.fillStyle='rgba(190,196,160,.28)';for(const[a,b,r]of[[-26,-14,17],[22,18,24],[8,-38,11],[-30,30,12]]){g.beginPath();g.arc(sx+a,sy-30+b,r,0,7);g.fill()}
  for(let i=0;i<10;i++){const x=rr(0,w),y=H-rr(120,430);g.fillStyle='rgba(140,190,176,.16)';for(let q=0;q<4;q++){g.beginPath();g.ellipse(x+q*60-90,y+(q%2)*9,rr(80,140),rr(7,13),0,0,7);g.fill()}}
  hill(44,200,1.7,3,'#0f3a35',mixc('#0f3a35',t.fog,.7));hill(10,140,4.2,4,'#0a2a27',mixc('#0a2a27',t.fog,.8));
  g.strokeStyle='rgba(6,24,20,.92)';for(let i=0;i<46;i++){const x=rr(0,w),k=rr(150,330);g.lineWidth=rr(3,7);g.beginPath();g.moveTo(x,H+10);g.quadraticCurveTo(x+4,H-k*.6,x+rr(-26,26),H-k);g.stroke();g.fillStyle='rgba(6,24,20,.9)';for(let q=0;q<9;q++){const y=H-k*rr(.5,1),a=rr(-1,1);g.save();g.translate(x+rr(-14,14),y);g.rotate(a+(q%2?2.6:.5));g.beginPath();g.ellipse(17,0,19,3.4,0,0,7);g.fill();g.restore()}}}
 if(SKID=='C'){const nk=nt?.0:.16;grad(nt?['#14183f','#4a2f63','#c9704a']:[mixc(o.sky[0],'#3f9fc4',.35),mixc(o.sky[1],'#ffe2a8',.42),t.fog]);disc(sx,sy,nt?52:60,nt?'#fff3cf':'#ff7a45',nt?'#ffd98a':'#ffd98a');
  const cur=(x,y,r)=>{g.fillStyle=nt?'#7a5a86':'#fff6e2';g.beginPath();for(const[a,b,q]of[[-1.7,.25,.7],[-.7,-.15,1],[.5,-.35,1.2],[1.7,.2,.8]]){g.moveTo(x+a*r+q*r,y+b*r);g.arc(x+a*r,y+b*r,q*r,0,7)}g.rect(x-2.6*r,y+.2*r,5.2*r,.75*r);g.fill();g.strokeStyle='#e0a030';g.lineWidth=3;for(const[a,b,q]of[[-.7,-.15,1],[.5,-.35,1.2],[1.7,.2,.8]])for(const k of[.78,.5,.24]){g.beginPath();g.arc(x+a*r,y+b*r,q*r*k,Math.PI*.9,Math.PI*2.35);g.stroke()}};
  hill(56,220,1.1,2,nt?'#4d4a72':'#8fc9b8',mixc(nt?'#4d4a72':'#8fc9b8',t.fog,.75),'rgba(240,190,80,.8)');for(let i=0;i<9;i++)cur(rr(120,w-120),H-rr(170,520),rr(22,44));hill(16,150,3.7,4,nt?'#39355e':'#4fa390',mixc(nt?'#39355e':'#4fa390',t.fog,.8),'rgba(240,190,80,.9)');
  const pg=(x,y,s)=>{g.fillStyle=nt?'#2b2748':'#a8452f';for(let i=0;i<5;i++){const W=(46-i*7)*s,Y=y-i*30*s;g.fillRect(x-W*.33,Y-22*s,W*.66,22*s);g.beginPath();g.moveTo(x-W*.62,Y-18*s);g.quadraticCurveTo(x-W*.3,Y-24*s,x-W*.2,Y-34*s);g.lineTo(x+W*.2,Y-34*s);g.quadraticCurveTo(x+W*.3,Y-24*s,x+W*.62,Y-18*s);g.fill()}g.fillRect(x-1.5*s,y-172*s,3*s,24*s)};pg(w*.2,H-26,1.05);pg(w*.8,H-18,.8)}
 const F=g.createLinearGradient(0,H-60,0,H+4);F.addColorStop(0,t.fog+'00');F.addColorStop(1,t.fog);g.fillStyle=F;g.fillRect(0,H-60,w,64);g.fillStyle=t.fog;g.fillRect(0,H+3,w,h);
 const x=new T3.CanvasTexture(c);x.colorSpace=T3.SRGBColorSpace;x.wrapS=T3.RepeatWrapping;x.repeat.x=3;return x};

/* ── 古代景物 ── */
G.hip=new T3.CylinderGeometry(.42,1,1,4,1).rotateY(Math.PI/4).toNonIndexed();G.hip.computeVertexNormals();
const hipR=(b,x,y,z,w,h,d,c)=>{b.add('hip',x,y+h/2,z,w*.707,h,d*.707,c);b.add('box',x,y-.05,z,w,.12,d,'#3a2a22');b.add('box',x,y+h+.06,z,w*.46,.16,.24,c);for(const e of[-1,1])for(const f of[-1,1])b.add('box',x+e*w*.5,y+.12,z+f*d*.5,.62,.14,.62,c,Math.PI/4,0,0)};
P.bld=function(b,gl,x,z,w,d,h,col,nt,roof){const sd=Math.sign(x)||1,fl=Math.max(1,Math.min(3,Math.round(h/4))),R=roof||SK.roof;let W=w,D=d;b.add('box',x,.2,z,W+.8,.4,D+.6,'#a59c8c');
 for(let f=0;f<fl;f++){const y=.4+f*3.7,fx=x-sd*W/2;b.add('box',x,y+1.4,z,W,2.8,D,f?mixc(SK.wall,col,.25):mixc(SK.wall,col,.4));for(const e of[-.5,-.17,.17,.5])b.add('cyl',fx-sd*.12,y+1.4,z+e*D*.94,.15,2.8,.15,SK.beam);b.add('box',fx-sd*.14,y+2.62,z,.16,.3,D,SK.beam);
  for(const e of[-.335,0,.335]){const on=nt&&rnd()<.75;(on?gl:b).add('box',fx-sd*.03,y+1.35,z+e*D*.94,.1,1.7,D*.22,on?rp(['#ffcf7a','#ffe3a0']):f||e?'#8a6a4c':'#4a3226');for(const q of[-.06,0,.06])b.add('box',fx-sd*.1,y+1.35,z+(e+q)*D*.94,.05,1.7,.06,'#5a3a28')}
  hipR(b,x,y+2.85,z,W+2,1.15,D+1.7,R);W*.86;W*=.86;D*=.86}
 if(d>5){b.add('box',x-sd*(w/2+.35),2.75,z,.12,.62,2.1,'#2b1d18');b.add('box',x-sd*(w/2+.43),2.75,z,.04,.36,1.7,'#e0b04a');for(const e of[-1,1]){b.add('box',x-sd*(w/2+.95),3.1,z+e*d*.33,.05,.3,.05,'#2b1d18');gl.add('ball',x-sd*(w/2+.95),2.7,z+e*d*.33,.25,.3,.25,nt||SKID=='B'?'#ff6a45':'#d8402a');b.add('cyl',x-sd*(w/2+.95),2.36,z+e*d*.33,.05,.16,.05,'#e0b04a')}}};
P.lamp=function(b,gl,x,z,sd){b.add('cyl',x,1.7,z,.09,3.4,.09,'#4a3226');b.add('box',x-sd*.4,3.35,z,1.1,.1,.12,'#4a3226');b.add('hip',x-sd*.75,3.2,z,.36,.18,.36,'#2b1d18');gl.add('ball',x-sd*.75,2.82,z,.27,.33,.27,SKID=='B'?'#ffb45a':'#e0482e');b.add('cyl',x-sd*.75,2.42,z,.05,.2,.05,'#e0b04a');b.add('cyl',x,.15,z,.24,.3,.24,'#8f887a')};
P.bench=function(b,x,z){b.add('box',x,.5,z,.7,.16,2,'#a49c8c');for(const e of[-.7,.7])b.add('box',x,.22,z+e,.5,.44,.3,'#8a8375')};
P.bamboo=function(b,x,z,s,y0=0){if(b.br&&z<-16&&z>-26&&!y0)return;if(!y0)P.shade(b,x,z,s*1.1);for(let i=0;i<5;i++){const a=i*1.26,q=rr(.2,.75)*s,X=x+Math.cos(a)*q,Z=z+Math.sin(a)*q,h=rr(4.2,6.4)*s,l=rr(-.05,.05);b.add('cyl',X,y0+h/2,Z,.075*s,h,.075*s,'#5f9a45',0,l,l,'#a9cf68');for(let k=1;k<5;k++)b.add('cyl',X,y0+h*k/5,Z,.1*s,.05,.1*s,'#d5e6a4');for(let k=0;k<3;k++)b.add('ico',X+rr(-.5,.5)*s,y0+h*(.68+k*.15),Z+rr(-.5,.5)*s,.72*s,.26*s,.6*s,'#3f7f3c',k,rr(-.4,.4),0,'#93c553')}};
P.pav=function(b,gl,x,z,y=0){b.add('cyl',x,y+.2,z,2.7,.4,2.7,'#b0a898');for(let i=0;i<6;i++){const a=i*Math.PI/3;b.add('cyl',x+Math.cos(a)*2,y+1.8,z+Math.sin(a)*2,.12,2.9,.12,SK.beam)}b.add('cone',x,y+4,z,3.4,1.5,3.4,SK.roof);b.add('cone',x,y+4.9,z,1.7,1.1,1.7,SK.roof);b.add('ball',x,y+5.55,z,.18,.24,.18,'#e0b04a');b.add('cyl',x,y+.75,z,.7,.12,.7,'#8a8375');b.add('cyl',x,y+.5,z,.2,.5,.2,'#8a8375');gl.add('ball',x,y+2.7,z,.26,.32,.26,'#ff7a45')};
P.gate=function(b,z){for(const e of[-1,1]){b.add('cyl',e*(RW/2+.95),2.9,z,.3,5.8,.3,SK.beam);b.add('box',e*(RW/2+.95),.35,z,1.1,.7,1.3,'#a59c8c')}b.add('box',0,5,z,RW+3,.4,.4,SK.beam);b.add('box',0,5.85,z,RW+3,.3,.36,'#e0b04a');hipR(b,0,6.1,z,RW+3.6,.95,2.4,SK.roof);hipR(b,0,7.1,z,6,.9,2.6,SK.roof)};
P.flag=function(b,x,z,c){b.add('cyl',x,2.8,z,.09,5.6,.09,'#4a3226');b.add('box',x+.65,5.3,z,1.4,.08,.08,'#4a3226');b.add('box',x+.75,3.9,z,1.05,2.6,.05,c);b.add('box',x+.75,2.55,z,1.05,.14,.07,'#e0b04a');b.add('ball',x,5.7,z,.14,.18,.14,'#e0b04a')};
const chunk0=chunk;chunk=function(t,k,i){Bld.tone=toneFn[SKID];const g=chunk0(TH0[k],k,i);Bld.tone=null;return g};
/* ── 路面 ── */
roadTex=function(t,k){const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d'),rn=Math.random,T=h=>tn(h,SKID),BS={park:'#b3a88f',city:'#9a9a94',sea:'#b88a5c',maple:'#94806a',night:'#6f6a78',farm:'#a88555',snow:'#dfe9f3',desert:'#c49460',old:'#a08672',space:'#8fb8b4'}[k];g.fillStyle=T(BS);g.fillRect(0,0,512,512);
 const speck=(n,a,b,s)=>{for(let i=0;i<n;i++){g.fillStyle=rn()<.5?a:b;g.fillRect(rn()*512,rn()*512,s,s)}},v=(q)=>{const c=new T3.Color(BS);c.offsetHSL(0,0,(rn()-.5)*q);return T(hx(c))};
 if(k=='sea'){for(let y=0;y<512;y+=25.6){g.fillStyle=v(.08);g.fillRect(0,y,512,23.6);g.fillStyle='rgba(50,30,15,.6)';g.fillRect(0,y+23.6,512,2)}}
 else if(['city','night','old','space','park'].includes(k)){const bh=k=='old'?25.6:51.2,bw=k=='old'?51.2:k=='park'?73.15:102.4;g.fillStyle='rgba(0,0,0,.26)';g.fillRect(0,0,512,512);for(let y=0,q=0;y<511;y+=bh,q++)for(let x=-bw;x<512;x+=bw){g.fillStyle=v(.1);rr2(g,x+(q%2)*bw/2+2,y+2,bw-4,bh-4,k=='park'?14:5);g.fill()}speck(2600,'rgba(255,255,255,.07)','rgba(0,0,0,.08)',3)}
 else{speck(6000,'rgba(255,240,210,.15)','rgba(50,30,10,.15)',3.4);g.fillStyle='rgba(50,35,20,.16)';for(const x of[88,196,316,424])for(let y=0;y<512;y+=8)g.fillRect(x+Math.sin(y/512*Math.PI*4)*4-9,y,18,8)}
 g.fillStyle=SKID=='B'?'rgba(214,236,190,.75)':SKID=='C'?'rgba(255,236,180,.95)':k=='snow'?'rgba(40,44,48,.6)':'rgba(255,253,244,.9)';for(let l=1;l<NW;l++){const x=256+(l-NW/2)*LANE/RW*512;g.fillRect(x-4,60,8,200)}
 const x=new T3.CanvasTexture(c);x.colorSpace=T3.SRGBColorSpace;x.wrapT=T3.RepeatWrapping;x.repeat.y=4;x.anisotropy=8;return x};

/* ── 牌子 ── */
drawSign=function(m,ls,bg){const c=m.cv,g=c.getContext('2d'),w=c.width,h=c.height,bill=bg=='#1267c9';g.clearRect(0,0,w,h);let ink='#1d1b19';
 if(SKID=='A'){g.fillStyle='#f8f3e6';g.fillRect(10,h*.07,w-20,h*.86);g.strokeStyle='#2a2724';g.lineWidth=5;g.strokeRect(22,h*.12,w-44,h*.76);for(const y of[0,h*.9]){g.fillStyle='#4a3428';rr2(g,0,y,w,h*.1,h*.05);g.fill();g.fillStyle='#b3271e';g.fillRect(0,y,14,h*.1);g.fillRect(w-14,y,14,h*.1)}}
 if(SKID=='B'){g.fillStyle='#0d2a24';rr2(g,3,3,w-6,h-6,16);g.fill();const q=g.createLinearGradient(0,0,0,h);q.addColorStop(0,'rgba(120,200,160,.32)');q.addColorStop(1,'rgba(20,70,56,.1)');g.fillStyle=q;g.fill();g.strokeStyle='#d9c27a';g.lineWidth=7;rr2(g,12,12,w-24,h-24,11);g.stroke();ink='#fbf0c0'}
 if(SKID=='C'){g.fillStyle='#d9a02c';rr2(g,2,2,w-4,h-4,22);g.fill();g.fillStyle=bill?'#1e6a52':'#a8261b';rr2(g,15,15,w-30,h-30,12);g.fill();g.strokeStyle='#ffd978';g.lineWidth=3;rr2(g,26,26,w-52,h-52,7);g.stroke();for(const[x,y]of[[27,27],[w-27,27],[27,h-27],[w-27,h-27]]){g.fillStyle='#ffd978';g.beginPath();g.arc(x,y,8,0,7);g.fill()}ink='#fff0c2'}
 g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle';const n=ls.length;ls.forEach((s,i)=>{let f=n==1?h*.4:h*.335;g.font=`900 ${f}px ${FNT()}`;const q=g.measureText(s).width;if(q>w-86){f*=(w-86)/q;g.font=`900 ${f}px ${FNT()}`}g.fillText(s,w/2,n==1?h*.52:h*(.33+i*.355))});m.tx.needsUpdate=true};
drawTile=function(m,c,col){const g=m.cv.getContext('2d');g.clearRect(0,0,256,256);let ink='#1d1b19';
 if(SKID=='A'){g.fillStyle='#f8f3e6';g.beginPath();g.arc(128,128,116,0,7);g.fill();g.strokeStyle='#23201d';for(const[r,l,a]of[[112,13,0],[108,5,.5]]){g.lineWidth=l;g.beginPath();g.arc(128,128,r,a,a+5.9);g.stroke()}g.fillStyle='#b3271e';g.fillRect(186,186,34,34)}
 if(SKID=='B'){g.fillStyle='#d9c27a';g.beginPath();g.arc(128,128,122,0,7);g.fill();const q=g.createRadialGradient(110,96,10,128,128,120);q.addColorStop(0,'#fffbe0');q.addColorStop(1,'#d3e6bc');g.fillStyle=q;g.beginPath();g.arc(128,128,111,0,7);g.fill();ink='#0d2a24'}
 if(SKID=='C'){g.fillStyle='#d9a02c';g.save();g.translate(128,128);g.rotate(Math.PI/4);rr2(g,-90,-90,180,180,18);g.fill();g.fillStyle='#c22e20';rr2(g,-80,-80,160,160,12);g.fill();g.restore();ink='#fff0c2'}
 g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle';g.font=`900 ${SKID=='C'?136:150}px ${FNT()}`;g.fillText(c,128,SKID=='A'?132:134);m.tx.needsUpdate=true};

/* ── 五款人物 ── */
const FIT=[{n:'劍客',h:'sword'},{n:'刀客',h:'hat'},{n:'書生',h:'schol'},{n:'武僧',h:'monk'},{n:'道士',h:'tao'}];
const FC={boy:[['#f4f1e8','#c9473b','#b8332a','#33333d'],['#2f4f7f','#e9dec6','#9a5a2c','#222a3a'],['#4e9c7a','#f4f1e8','#1d2a45','#e9e4d6'],['#e0a030','#9a4a22','#6b3f22','#8a5a2a'],['#5b6b8a','#ffffff','#1d2a45','#f0eee6']],
 girl:[['#c9473b','#f4f1e8','#e0a030','#3a2a34'],['#3f8f86','#f3e6c8','#b8332a','#23403e'],['#8a6fc0','#fff4f6','#e59ab0','#efe9f4'],['#c98a4a','#f4ead6','#7a3a2a','#7a5230'],['#f6f4ee','#4f86b8','#3a6a9a','#dfe8f0']]};
const HA='#1d1a1a',GO='#e0a52c',ST='#cfd8de';
makeRider=function(ch,f=S.fit||0,only){const root=only||rider;root.clear();const[top,inn,sash,leg]=FC[ch][f],hat=FIT[f].h,fe=ch=='girl',skin=fe?'#f8cfae':'#f0c096',B={k:ch,shoe:M('#26211f'),fit:f},bold=hat=='monk'&&!fe;
 const mk=(g,c,p,x=0,y=0,z=0,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0)=>{const m=new T3.Mesh(g,typeof c=='string'?M(c):c);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.rotation.set(rx,ry,rz);m.castShadow=true;p.add(m);return m};
 const ball=new T3.SphereGeometry(1,20,14),bx=new T3.BoxGeometry(1,1,1),cy=new T3.CylinderGeometry(1,1,1,10),seg=(a,b)=>new T3.CylinderGeometry(b,a,1,12),lat=(p,n=22)=>new T3.LatheGeometry(p.map(q=>new T3.Vector2(...q)),n),ds=c=>M(c,{side:T3.DoubleSide});
 B.tor=new T3.Group();root.add(B.tor);const T=B.tor;
 mk(lat([[0,-.06],[.17,-.05],[.205,.02],[.19,.12],[.205,.28],[.235,.42],[.215,.53],[.11,.59],[0,.6]]),top,T,0,0,0,1.06,1,.78);
 mk(lat([[.2,.03],[.216,.04],[.212,.14],[.198,.15]]),sash,T,0,0,0,1.08,1,.82);
 mk(lat([[.2,.06],[.235,-.05],[.285,-.19],[.33,-.34],[.325,-.345]],24),ds(top),T,0,0,0,1.02,1,.86);mk(lat([[.327,-.315],[.334,-.345],[.326,-.35]],24),ds(inn),T,0,0,0,1.02,1,.86);
 // 交領
 for(const e of[-1,1]){mk(bx,inn,T,e*.062,.42,-.178,.052,.36,.035,-.12,0,e*.42);mk(bx,inn,T,e*.1,.555,.02,.05,.06,.27,.1,e*.2,0)}
 mk(bx,sash,T,-.09,-.12,-.215,.05,.3,.018,-.28,0,.08);mk(bx,sash,T,-.03,-.1,-.22,.045,.24,.018,-.28,0,-.05);mk(ball,sash,T,-.06,.07,-.185,.045,.04,.03);
 B.tail=new T3.Group();B.tail.position.set(0,.05,.17);T.add(B.tail);for(const e of[-1,1])mk(bx,ds(top),B.tail,e*.095,-.3,.02,.17,.58,.018,0,0,e*.06);mk(bx,sash,B.tail,.02,-.24,.04,.045,.46,.016);
 // 頭
 B.head=new T3.Group();root.add(B.head);const D=B.head;mk(seg(.075,.075),skin,D,0,-.2,0,1,.16,1);mk(ball,skin,D,0,0,0,.215,.23,.215);
 for(const x of[-1,1]){mk(ball,skin,D,x*.215,-.02,-.02,.04,.055,.04);mk(ball,'#231a18',D,x*.078,0,-.2,.026,fe?.042:.036,.02);mk(ball,'#ffffff',D,x*.07,.016,-.218,.009,.011,.006);mk(ball,'#f58f84',D,x*.12,-.07,-.176,.035,.022,.015);mk(bx,hat=='tao'&&!fe?'#f4f4f4':HA,D,x*.08,.068,-.2,fe?.055:.072,fe?.012:.02,.02,0,0,x*(fe?-.12:.2))}
 mk(ball,skin,D,0,-.035,-.215,.024,.022,.026);mk(new T3.TorusGeometry(.05,.011,6,12,Math.PI),'#b4423a',D,0,-.075,-.195,1,1,1,0,0,Math.PI);
 const hc=hat=='tao'&&!fe?'#f1f0ec':HA,cap=new T3.SphereGeometry(1,22,12,0,Math.PI*2,0,Math.PI*.5);
 if(!bold){mk(cap,hc,D,0,.035,.02,.236,.232,.236);mk(ball,hc,D,0,-.01,.06,.222,.21,.19);for(const x of[-1,1])mk(ball,hc,D,x*.19,-.03,-.03,.04,fe?.13:.07,.06)}
 B.pony=[];const ponyC=c=>{for(let i=0;i<5;i++)B.pony.push(mk(ball,i?c:sash,D,0,0,0,i?.085-i*.01:.06,i?.11:.045,i?.085-i*.01:.06))};
 const sword=(c)=>{const g=new T3.Group();g.position.set(0,.3,.235);g.rotation.z=.6;T.add(g);mk(bx,'#5a2f22',g,0,-.02,0,.055,.72,.035);mk(bx,GO,g,0,.36,0,.15,.035,.05);mk(cy,c,g,0,.47,0,.022,.18,.022);mk(ball,GO,g,0,.575,0,.034,.034,.034);mk(new T3.ConeGeometry(1,1,6),'#b8332a',g,.045,.5,.02,.03,.2,.03,Math.PI);mk(bx,GO,g,0,-.36,0,.062,.05,.042)};
 if(hat=='sword'){mk(new T3.TorusGeometry(.232,.017,6,26),fe?sash:'#f4f1e8',D,0,.075,.015,1,1.02,1,Math.PI/2-.12);if(fe){ponyC(HA);mk(ball,GO,D,.17,.17,-.06,.035,.035,.035)}else{mk(ball,HA,D,0,.29,.03,.085,.075,.085);mk(cy,sash,D,0,.235,.03,.06,.035,.06);for(const e of[-1,1])mk(bx,'#f4f1e8',D,e*.035,-.02,.27,.035,.26,.012,.2,0,e*.14)}sword('#8a2f26')}
 if(hat=='hat'){mk(new T3.ConeGeometry(1,1,22),'#d9b86a',D,0,.225,.01,.47,.26,.47);mk(new T3.TorusGeometry(.455,.016,6,28),'#a8843f',D,0,.1,.01,1,1,1,Math.PI/2);mk(ball,sash,D,0,.36,.01,.04,.04,.04);for(const e of[-1,1])mk(bx,sash,D,e*.17,-.08,-.1,.014,.26,.014,0,0,e*.35);if(fe)ponyC(HA);
  const g=new T3.Group();g.position.set(.02,.26,.24);g.rotation.z=-.62;T.add(g);mk(bx,ST,g,0,-.14,0,.12,.62,.022);mk(bx,ST,g,.05,-.42,0,.09,.16,.022,0,0,.5);mk(bx,GO,g,0,.19,0,.17,.035,.06);mk(cy,'#5a2f22',g,0,.31,0,.026,.22,.026);mk(new T3.TorusGeometry(.045,.012,6,12),GO,g,0,.45,0);mk(bx,sash,g,.05,.4,.02,.03,.2,.012,0,0,.4)}
 if(hat=='schol'){mk(bx,'#1d2a45',D,0,.225,.0,.33,.14,.3);mk(bx,'#2c3f66',D,0,.3,.0,.35,.03,.32);mk(bx,GO,D,0,.21,-.155,.05,.05,.02);for(const e of[-1,1])mk(bx,'#1d2a45',D,e*.07,.08,.24,.055,.36,.014,.18,0,e*.1);if(fe)ponyC(HA);
  const g=new T3.Group();g.position.set(0,.27,.24);T.add(g);mk(bx,'#b98552',g,0,0,.02,.3,.38,.15);mk(bx,'#7d5230',g,0,.2,.02,.33,.035,.18);mk(bx,'#7d5230',g,0,0,.1,.31,.03,.02);for(const x of[-.08,0,.08])mk(cy,x?'#f4ead0':'#e9d9b0',g,x,.27,.02,.034,.2,.034);for(const x of[-.08,.08])mk(cy,'#b8332a',g,x,.27,.02,.037,.03,.037)}
 if(hat=='monk'){if(bold){for(let i=0;i<6;i++)mk(ball,'#c98e63',D,(i%2?.04:-.04),.212-(i>>1)*.012,-.09+(i>>1)*.05,.013,.009,.013)}else{mk(cap,'#b9a58a',D,0,.045,.015,.25,.235,.25);mk(new T3.TorusGeometry(.245,.02,6,26),'#8a735a',D,0,.05,.012,1,1,1,Math.PI/2);ponyC(HA)}
  for(let i=0;i<14;i++){const a=i/14*Math.PI*2;mk(ball,'#6b3f22',T,Math.sin(a)*.15,.47-Math.cos(a)*.0-(Math.cos(a)<0?0:.12*Math.cos(a)),-Math.cos(a)*.175,.032,.032,.032)}mk(bx,inn,T,.02,.34,.0,.42,.09,.36,0,0,.62);
  const g=new T3.Group();g.position.set(0,.28,.25);g.rotation.z=.75;T.add(g);mk(cy,'#8a5a2c',g,0,0,0,.026,1.5,.026);for(const y of[-.72,.72])mk(cy,GO,g,0,y,0,.036,.1,.036)}
 if(hat=='tao'){mk(ball,hc,D,0,.285,.02,.08,.075,.08);mk(cy,'#1d2a45',D,0,.255,.02,.085,.05,.085);mk(cy,GO,D,0,.29,.02,.012,.32,.012,0,0,Math.PI/2);if(fe){for(const e of[-1,1])mk(bx,inn,D,e*.05,.06,.24,.035,.38,.012,.2,0,e*.12);ponyC(HA)}else mk(new T3.ConeGeometry(1,1,12),'#f4f4f4',D,0,-.22,-.14,.12,.3,.075,Math.PI-.12);
  const g=new T3.Group();g.position.set(0,.3,.24);g.rotation.z=.7;T.add(g);mk(cy,'#5a2f22',g,0,.12,0,.022,.56,.022);mk(cy,GO,g,0,-.17,0,.035,.06,.035);mk(new T3.ConeGeometry(1,1,12),'#fbfbf6',g,0,-.42,.01,.085,.5,.07);mk(ball,GO,g,0,.41,0,.032,.032,.032)}
 // 四肢：綁腿長褲、布靴、寬袖
 const limb=(a,b,c)=>mk(seg(a,b),c,root),wide=hat=='monk'?.09:hat=='schol'||hat=='tao'?.15:.12;
 B.leg=[0,1].map(()=>({t:limb(.125,.11,leg),s:limb(.108,.08,leg),k:mk(ball,leg,root,0,0,0,.11,.11,.11),pad:mk(ball,leg,root,0,0,0,.02,.02,.02),f:(()=>{const g=new T3.Group();root.add(g);mk(ball,B.shoe,g,0,.055,-.07,.088,.07,.18);mk(cy,B.shoe,g,0,.14,.03,.087,.2,.087);mk(cy,sash,g,0,.235,.03,.092,.03,.092);mk(bx,'#f4efe2',g,0,0,-.05,.165,.035,.35);return g})()}));
 B.arm=[0,1].map(()=>({t:limb(.082,.078,top),s:limb(.078,wide,ds(top)),k:mk(ball,top,root,0,0,0,.08,.08,.08),sh:mk(ball,top,root,0,0,0,.095,.095,.095),h:mk(ball,skin,root,0,0,0,.058,.066,.058)}));
 if(only)return B;body=B;setVeh(S.vh)};
LOOK.boy.shoe=LOOK.girl.shoe='#26211f';
const anim0=animate;animate=function(dt,v){anim0(dt,v);const t=pose.t;if(body.tail){body.tail.rotation.x=(S.vh=='car'?.1:.18)+Math.min(1,v*.032)+Math.sin(t*9)*Math.min(.1,.02+v*.004);body.tail.rotation.z=Math.sin(t*3)*.04-pose.lean*.2}};
// 選單上的五個大頭照：直接用 3D 人物拍照
const faces={};function face(ch,f){const key=ch+f;if(faces[key])return faces[key];const sc=new T3.Scene(),gr=new T3.Group();sc.add(gr,new T3.HemisphereLight('#fff','#b8a890',2.1));const d=new T3.DirectionalLight('#fff',2);d.position.set(-1,2,-3);sc.add(d);const B=makeRider(ch,f,gr);B.head.position.set(0,.8,-.03);B.pony.forEach((m,i)=>m.position.set(.03*i,-.02-i*.08,.25+i*.03));[...B.leg.flatMap(l=>Object.values(l)),...B.arm.flatMap(l=>Object.values(l)),B.tail].forEach(o=>o.visible=false);
 const cm=new T3.PerspectiveCamera(24,1,.1,20);cm.position.set(.75,1.0,-2.35);cm.lookAt(0,.7,0);const N=128,rt=new T3.WebGLRenderTarget(N,N,{samples:4}),a=uA.value.clone(),o=uO.value.clone();uA.value.set(0,0,0);uO.value.set(0,0,0,0);ren.setClearColor('#000',0);ren.setRenderTarget(rt);ren.clear();ren.render(sc,cm);const px=new Uint8Array(N*N*4);ren.readRenderTargetPixels(rt,0,0,N,N,px);ren.setRenderTarget(null);uA.value.copy(a);uO.value.copy(o);rt.dispose();
 const c=document.createElement('canvas');c.width=c.height=N;const g2=c.getContext('2d'),im=g2.createImageData(N,N);for(let y=0;y<N;y++)for(let x=0;x<N;x++){const p=(y*N+x)*4,q=((N-1-y)*N+x)*4,al=px[p+3];for(let k=0;k<3;k++)im.data[q+k]=al?255*Math.pow(Math.min(1,px[p+k]/al),1/2.2):0;im.data[q+3]=al}g2.putImageData(im,0,0);return faces[key]=c.toDataURL()}
function fitMenu(){$('fits').replaceChildren(...FIT.map((f,i)=>{const e=document.createElement('button');e.className='pick'+((S.fit||0)==i?' on':'');e.innerHTML=`<img alt="" src="${face(S.ch,i)}">${f.n}`;e.onclick=()=>{S.fit=i;save();makeRider(S.ch);menu()};return e}))}

/* ── 路人改穿古裝 ── */
FL.splice(0,FL.length,...[['#f4f1e8','#c9473b',0],['#c9473b','#f4f1e8',1],['#2f4f7f','#e9dec6',2],['#e0a030','#8a4a22',3],['#4e9c7a','#f4f1e8',4],['#6b7280','#e9dec6',2],['#d98aa0','#fff4f6',1],['#7d5fa8','#f4f1e8',0]].map(([a,b,h],i)=>{const B=new Bld(),L=new Bld(),R=new Bld(),F=new Bld(),sk=['#f3bd93','#e8ab80','#f8cfae'][i%3];
 B.add('taper',0,1.12,0,.24,.62,.18,a);B.add('cyl',0,.88,0,.2,.1,.17,b);B.add('cone',0,.62,0,.36,.98,.3,a);B.add('box',.05,1.22,.16,.05,.34,.03,b,0,0,.4);B.add('box',-.05,1.22,.16,.05,.34,.03,b,0,0,-.4);B.add('cyl',0,1.46,0,.065,.14,.065,sk);B.add('ball',0,1.64,0,.17,.19,.17,sk);
 if(h!=3){B.add('ball',0,1.7,-.035,.182,.17,.175,HA);if(h!=2)B.add('ball',0,1.9,-.03,.075,.07,.075,HA)}if(h==1){B.add('ball',0,1.45,-.14,.12,.28,.07,HA);B.add('ball',.12,1.86,.02,.035,.035,.035,GO)}if(h==2){B.add('cone',0,1.88,0,.4,.24,.4,'#d9b86a')}if(h==4){B.add('box',0,1.86,0,.27,.13,.25,'#1d2a45');B.add('box',0,1.62,-.2,.12,.36,.02,'#1d2a45')}if(h==0)B.add('tor',0,1.74,0,.18,.18,.18,b,0,1.5);
 for(const e of[-1,1])B.add('ball',e*.065,1.65,.158,.02,.028,.014,'#231a18');B.add('ball',0,1.575,.158,.045,.02,.012,'#b4423a');
 L.add('cyl',0,-.36,0,.075,.72,.075,'#4a4038');L.add('box',0,-.76,.05,.13,.09,.26,'#26211f');for(const q of[R,F]){q.add('cyl',0,-.14,0,.065,.3,.065,a);q.add('taper',0,-.38,0,.12,.26,.11,a);q.add('ball',0,-.54,0,.055,.06,.055,sk)}
 F.add('cyl',0,-.85,0,.015,.7,.015,'#6b4a2c');F.add('box',.24,-1.06,0,.46,.34,.02,['#c9473b','#e0a030','#2f7d6b'][i%3]);return[B,L,R,F].map(x=>x.mesh(litM).geometry)}));
const TW=['加油！','好功夫！','好身手！','快到了！'];
function drawTalk(){TALK.forEach((m,i)=>{const g=m.cv.getContext('2d');g.clearRect(0,0,256,112);const[bg,fg,ln]={A:['#f8f3e6','#1d1b19','#1d1b19'],B:['#12332b','#fbf0c0','#d9c27a'],C:['#fff4d6','#a8261b','#d9a02c']}[SKID];g.fillStyle=bg;g.strokeStyle=ln;g.lineWidth=5;rr2(g,5,5,246,84,20);g.fill();g.stroke();g.beginPath();g.moveTo(106,87);g.lineTo(120,109);g.lineTo(138,87);g.fill();g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';g.font=`900 48px ${FONT}`;g.fillText(TW[i],128,50);m.tx.needsUpdate=true})}

/* ── 換外觀 ── */
let finB,billB;
function applySkin(id,first){SKID=id;SK=SKS[id];FONT=SK.font;const cl=document.body.classList;cl.remove('sA','sB','sC');cl.add('s'+id);
 for(const k in TH){const o=TH0[k],nt=k=='night'||k=='space',t=TH[k];t.g=o.g&&o.g.map(c=>tn(c,id));t.curb=o.curb;t.hemi=[...SK.hemi];t.dir=[...SK.dir];
  t.fog=id=='A'?mixc(nt?'#c4c8cc':'#eeeadf',o.fog,.18):id=='B'?mixc('#1b4a42',o.fog,.12):nt?'#b8705a':mixc(o.fog,'#ffe6b4',.45);if(id=='C'&&nt){t.hemi=['#ffd9c0','#5a3a5a',1.45];t.dir=['#ffc79a',1.5]}}
 for(const k in GAMES)GAMES[k].col=SK.col[k];document.documentElement.style.setProperty('--green',GM?GM.col:SK.col.units);
 for(const k in TH0)TH0[k].curb={A:['#d8d3c6','#5a564e'],B:['#8fae9c','#2f5a4e'],C:['#d9a02c','#a8261b']}[id];
 post.color.set(SK.post);
 if(finB)fin.remove(finB);fin.children.filter(c=>c!==fin.m).forEach(c=>fin.remove(c));{const b=new Bld();P.gate(b,0);finB=b.mesh(litM);fin.add(finB);fin.m.scale.set(.5,.72,1);fin.m.position.set(0,5.35,.45)}
 bill.children.forEach(c=>{if(c!==bill.m)c.material.color.set(SK.post)});drawTalk();
 if(!first){curTh='';setTheme(LV[selLv%NL].th);menu();save()}}
document.fonts?.ready.then(()=>{drawTalk()});for(const f of['900 40px "Noto Serif TC"','700 40px "Noto Serif TC"'])document.fonts?.load?.(f,'加油好功夫身手快到了公里尺分斤克升毫').then(drawTalk).catch(()=>{});
