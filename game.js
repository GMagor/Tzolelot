/* Turns, camera, touch, sound, screens and the link between two phones. */
{
const $=i=>document.getElementById(i),show=(i,v)=>$(i).hidden=!v,CALM=matchMedia('(prefers-reduced-motion:reduce)').matches;
let cfg={mode:2,hard:1,mine:'',other:'',snd:true,extra:true};
try{cfg={...cfg,...JSON.parse(localStorage.getItem('tzolelot')||'{}')}}catch(e){}
const save=()=>{try{localStorage.setItem('tzolelot',JSON.stringify(cfg))}catch(e){}};
const net=()=>cfg.mode===2,AI=()=>cfg.mode===1,shared=()=>cfg.mode===0;
let phase='menu',me=0,P=[],G={},A=null,aim=null,want=null,sel=0,hold=null,T=0,low=1,peek=false,flash=0,shake=0,rip=[],vis=[[],[]],endT=0,aiT=0;
const foe=()=>1-me,blank=(name,ships)=>({name,ships,log:[],shown:0,ready:false}),seen=p=>P[p].log.slice(0,P[p].shown),turn=full=>turnOf(G.start,G.extra,full?[P[0].log,P[1].log]:[seen(0),seen(1)]);
const name=p=>(P[p].name||'').trim()||(p===me?'אני':AI()?'המחשב':'היריב');
const where=(x,y)=>'אבגדהוזחטי'[9-x]+(y+1);
const loser=()=>[0,1].find(p=>sunk(seen(p)).length===KINDS);

/* ---- sound ---- */
let AC=null,surf=null;
const audio=()=>{if(!cfg.snd)return;try{AC=AC||new AudioContext;AC.resume();unpack();if(!surf){const n=AC.sampleRate*4,b=AC.createBuffer(1,n,AC.sampleRate),a=b.getChannelData(0);let l=0;for(let i=0;i<n;i++){l=l*.98+(Math.random()*2-1)*.02;a[i]=l*7*(.55+.45*Math.sin(i/n*PI*2))}const s=AC.createBufferSource(),f=AC.createBiquadFilter();surf=AC.createGain();s.buffer=b;s.loop=true;f.type='lowpass';f.frequency.value=620;surf.gain.value=0;s.connect(f).connect(surf).connect(AC.destination);s.start()}surf.gain.setTargetAtTime(.16,AC.currentTime,1)}catch(e){}};
function noise(d,f0,f1,v,at=0,type='lowpass'){if(!AC||!cfg.snd)return;const n=AC.sampleRate*d|0,b=AC.createBuffer(1,n,AC.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=(Math.random()*2-1)*Math.pow(1-i/n,2.2);const s=AC.createBufferSource(),q=AC.createBiquadFilter(),g=AC.createGain(),t=AC.currentTime+at;s.buffer=b;q.type=type;q.frequency.setValueAtTime(f0,t);q.frequency.exponentialRampToValueAtTime(f1,t+d);g.gain.value=v;s.connect(q).connect(g).connect(AC.destination);s.start(t)}
function tone(f,to,d,v,type='sine',at=0){if(!AC||!cfg.snd)return;const t=AC.currentTime+at,o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(to,t+d);g.gain.setValueAtTime(.0005,t);g.gain.exponentialRampToValueAtTime(v,t+.015);g.gain.exponentialRampToValueAtTime(.0005,t+d);o.connect(g).connect(AC.destination);o.start(t);o.stop(t+d)}
const click=()=>tone(520,700,.07,.12,'triangle'),bad=()=>tone(180,120,.16,.2,'square'),ping=()=>{tone(1180,1120,1.3,.16);tone(1180,1120,1.1,.05,'sine',.35)};

/* recorded effects, from the sounds folder. play() answers false when one is not loaded yet, and the simple sound above is used */
const RAW={},BUF={};let BUS=null;
for(const n of ['fire','incoming','splash1','splash2','hit','pop','sink'])fetch(`sounds/${n}.mp3?v=3`).then(r=>r.ok?r.arrayBuffer():Promise.reject()).then(b=>{RAW[n]=b;unpack()}).catch(()=>{});
function unpack(){if(!AC)return;for(const n in RAW){const b=RAW[n];delete RAW[n];AC.decodeAudioData(b,d=>BUF[n]=d,()=>{})}}
function play(n,v=1,at=0,pan=0){if(!cfg.snd)return true;if(!AC||!BUF[n])return false;if(!BUS){BUS=AC.createDynamicsCompressor();BUS.threshold.value=-9;BUS.ratio.value=5;BUS.attack.value=.002;BUS.release.value=.22;BUS.connect(AC.destination)}
  const s=AC.createBufferSource(),a=AC.createGain();s.buffer=BUF[n];s.playbackRate.value=n==='incoming'?1:rnd(.955,1.045);a.gain.value=v;s.connect(a);if(AC.createStereoPanner){const p=AC.createStereoPanner();p.pan.value=clamp(pan,-.6,.6);a.connect(p).connect(BUS)}else a.connect(BUS);s.start(AC.currentTime+at);return true}

/* ---- screens ---- */
let sayT=0;function say(a,b='',s=1.4,c=''){$('say').children[0].textContent=a;$('say').children[1].textContent=b;$('say').className=s>0?'v '+c:'';sayT=s}
const tip=t=>{if($('tip').textContent!==t)$('tip').textContent=t};
const only=(...on)=>{for(const i of ['setup','inv','cover','menu','end'])show(i,on.includes(i))};
function hud(){const play=phase==='play'||phase==='over';show('top',phase!=='menu'&&phase!=='cover');show('bar',phase==='place'||phase==='wait'||phase==='play');show('place',phase==='place');show('war',phase==='play');
  if(!P.length)return;for(const p of [0,1]){const q=p?foe():me,e=$('p'+p),d=sunk(seen(q));e.classList.toggle('on',phase==='play'&&!A&&turn()===q);e.querySelector('b').textContent=name(q);e.querySelector('.fl').replaceChildren(...LEN.map((n,k)=>{const i=document.createElement('i');i.style.setProperty('--n',n);i.className=d.includes(k)?'x':'';i.title=FLEET[k].n;return i}))}
  const my=can();$('fire').disabled=!my||!aim;$('aimT').textContent=my?(aim?`${where(...aim)} על הכוונת`:'בחרו משבצת'):' ';if(play)mini()}
function mini(){const c=$('mini'),g=c.getContext('2d'),u=26.4,own=look1!==0,p=own?me:foe(),m=marks(seen(p));g.fillStyle=own?'#0d6d7c':'#0a3450';g.fillRect(0,0,264,264);g.strokeStyle='#ffffff2e';g.lineWidth=1;g.beginPath();for(let i=1;i<10;i++){g.moveTo(i*u,0);g.lineTo(i*u,264);g.moveTo(0,i*u);g.lineTo(264,i*u)}g.stroke();
  const list=own||phase==='over'?P[p].ships||[]:seen(p).filter(e=>e.r===2).map(e=>e.s);for(const s of list){const w=s.d?1:LEN[s.k],h=s.d?LEN[s.k]:1;g.fillStyle=sunk(seen(p)).includes(s.k)?'#46201d':'#c9d6dc';g.beginPath();g.roundRect?g.roundRect(s.x*u+4,s.y*u+4,w*u-8,h*u-8,9):g.rect(s.x*u+4,s.y*u+4,w*u-8,h*u-8);g.fill()}
  for(let i=0;i<100;i++)if(m[i]){const x=(i%10+.5)*u,y=((i/10|0)+.5)*u;g.beginPath();if(m[i]===4){g.fillStyle='#ffffff40';g.arc(x,y,2.5,0,7)}else if(m[i]===1){g.fillStyle='#ffffffd0';g.arc(x,y,4.5,0,7)}else{g.fillStyle=m[i]===3?'#ff4a2b':'#ff8a3d';g.arc(x,y,8,0,7)}g.fill()}}

/* ---- camera ---- */
let cam={e:[5,1.6,6],t:[0,.3,0],f:.8,sx:0,sy:0},look1=0,rect={x:0,y:0,w:1,h:1},snap=true;
const look=s=>{if(look1!==s){look1=s;PF=PF.filter(p=>p.k===1?0:p.l<.2)}};
function layout(){const w=innerWidth,h=innerHeight,t=$('top').hidden?0:$('p0').offsetHeight+14,b=$('bar'),o={x:0,y:t,w,h:h-t};if(!b.hidden){const r=b.getBoundingClientRect();if(r.width<w*.8){o.x=r.right;o.w=w-r.right}else o.h=r.top+16-t}rect=o}
/* the closest camera that keeps the whole board inside the free part of the screen */
function boardCam(Z){const w=innerWidth,h=innerHeight,Ar=w/h,f=.52,th=Math.tan(f/2),ph=(rect.w<rect.h?71:58)*PI/180;let lo=6,hi=110,out=null;for(let i=0;i<22;i++){const d=(lo+hi)/2,e=[0,Math.sin(ph)*d,Z+Math.cos(ph)*d],t=[0,0,Z],V=view(e,t).m;let a=9,b=-9,c=9,g=-9;for(const x of [-5.72,5.72])for(const [z,y] of [[-5.85,0],[5.1,0]]){const X=V[0]*x+V[4]*y+V[8]*(Z+z)+V[12],Y=V[1]*x+V[5]*y+V[9]*(Z+z)+V[13],q=-(V[2]*x+V[6]*y+V[10]*(Z+z)+V[14]);a=Math.min(a,X/q/th/Ar);b=Math.max(b,X/q/th/Ar);c=Math.min(c,Y/q/th);g=Math.max(g,Y/q/th)}
    if((b-a)/2*w>rect.w-6||(g-c)/2*h>rect.h-6)lo=d;else{hi=d;out={e,t,f,sx:(rect.x+rect.w/2)/w*2-1-(a+b)/2,sy:1-(rect.y+rect.h/2)/h*2-(c+g)/2}}}return out||{e:[0,80,Z+30],t:[0,0,Z],f,sx:0,sy:0}}
function camera(dt){let c,k=3.4;const wide=innerWidth>innerHeight;
  if(phase==='menu'||phase==='cover'){const a=T*.05+.75,d=wide?5.6:6.1;c={e:[Math.cos(a)*d,1.05+.35*Math.sin(T*.11),Math.sin(a)*d],t:[0,.3,0],f:wide?.62:.86,sx:wide&&innerWidth>=820?-.36:0,sy:wide?.05:.50};k=2.5}
  else{c=boardCam((peek?1-look1:look1)?-BZ:BZ);if(A&&!CALM&&A.t>.12){const b=A.b,ph=(rect.w<rect.h?47:40)*PI/180,d=rect.w<rect.h?17.5:15,x=b[0]*.72,z=c.t[2]+(b[2]-c.t[2])*.8;c={e:[x+d*.10,Math.sin(ph)*d,z+Math.cos(ph)*d],t:[x,.1,z],f:.52,sx:(rect.x+rect.w/2)/innerWidth*2-1,sy:1-(rect.y+rect.h/2)/innerHeight*2};k=2.6}
    if(phase==='over'){const a=Math.sin(T*.18)*.22,Z=c.t[2],d=c.e[2]-Z;c.e=[Math.sin(a)*d*1.2,c.e[1]*.92,Z+Math.cos(a)*d]}}
  const q=snap?1:1-Math.exp(-dt*(CALM?20:k));snap=false;for(const i of ['e','t'])cam[i]=cam[i].map((v,j)=>lerp(v,c[i][j],q));for(const i of ['f','sx','sy'])cam[i]=lerp(cam[i],c[i],q)}
function pick(px,py,Z){const th=Math.tan(cam.f/2),A_=innerWidth/innerHeight,V=view(cam.e,cam.t),x=(px/innerWidth*2-1-cam.sx)*th*A_,y=(1-py/innerHeight*2-cam.sy)*th,d=[0,1,2].map(i=>V.r[i]*x+V.u[i]*y-V.f[i]);if(d[1]>=-.01)return null;const k=-cam.e[1]/d[1],a=Math.floor(cam.e[0]+d[0]*k+5),b=Math.floor(cam.e[2]+d[2]*k-Z+5);return[a,b]}

/* ---- what is on the water ---- */
const DEMO=[[1,0,0,0],[3,-1.6,2.1,.12],[0,1.5,-3.4,-.06],[2,-4.2,-2.2,.1],[4,3.4,1.9,-.15]];
const mid=(s,Z)=>[s.x+(s.d?0:(LEN[s.k]-1)/2)-4.5,Z+s.y+(s.d?(LEN[s.k]-1)/2:0)-4.5];
function shipItem(k,x,z,a,o={}){const y=sea(x,z,T)*.8,e=LEN[k]*.3,C=Math.cos(a),S_=Math.sin(a),pt=(sea(x+C*e,z-S_*e,T)-sea(x-C*e,z+S_*e,T))/(2*e)*.55,rl=(sea(x+S_*.4,z+C*.4,T)-sea(x-S_*.4,z-C*.4,T))/.8*.5,s=o.sink||0,R=m3(m3(RY(a),RZ(pt+s*.10*(k%2?1:-1))),RX(rl+s*.42*(k%2?-1:1))),g=[1,1.18,1.24],q=R.map((v,i)=>v*g[i%3]);
  return{g:GEO.ship[k],m:new Float32Array([q[0],q[1],q[2],x,q[3],q[4],q[5],y+(o.lift||0)-s*.17-(o.under||0),q[6],q[7],q[8],z]),burn:o.burn||0,tint:o.tint,glow:o.glow||0}}
function scene(dt){const items=[],foam=[],lamps=[],menu=phase==='menu'||phase==='cover';
  if(menu)for(const [k,x,z,a] of DEMO){items.push(shipItem(k,x,z,a));foam.push([x,z,LEN[k]/2,a])}
  else for(const side of [0,1]){const p=side?foe():me,Z=side?-BZ:BZ,log=seen(p),dn=sunk(log),list=side&&phase!=='over'?log.filter(e=>e.r===2).map(e=>e.s):P[p].ships||[];
    for(const s of list){const v=vis[side][s.k]=vis[side][s.k]||{x:0,z:0,a:0,l:0,s:dn.includes(s.k)?1:0,u:side&&dn.includes(s.k)?1:0,n:1},[x,z]=mid(s,Z),h=hold&&!side&&hold.k===s.k,q=v.n?1:1-Math.exp(-dt*16);v.n=0;v.x=lerp(v.x,x,q);v.z=lerp(v.z,z,q);v.a=lerp(v.a,s.d?PI/2:0,q);v.l=lerp(v.l,h?.28:0,1-Math.exp(-dt*12));const D=dn.includes(s.k);v.s=Math.min(1,v.s+(D?dt*.45:0));v.u=Math.max(0,v.u-dt*1.6);
      const c=cellsOf(s),hits=c.filter(([a,b])=>log.some(e=>e.x===a&&e.y===b)).length/c.length,no=h&&hold.bad;items.push(shipItem(s.k,v.x,v.z,v.a,{sink:v.s,lift:v.l,under:v.u*.5,burn:D?.36+.34*v.s:hits*.4,glow:no?.8:0}));if(v.l<.1)foam.push([v.x,v.z,LEN[s.k]/2,v.a])}
    if((look1===side)!==peek){const m=marks(log);let n=0;for(let i=99;i>=0;i--)if(m[i]===2||m[i]===3){const x=i%10-4.5,z=Z+(i/10|0)-4.5,h=m[i]===3?.16:side?.06:.24;if(n++<3)lamps.push([x,.45,z,.10+.05*Math.sin(T*13+i)]);if(Math.random()<dt*(m[i]===3?5:8))puff(x+rnd(-.16,.16),h,z+rnd(-.12,.12),rnd(-.05,.05),rnd(.35,.7),rnd(-.05,.05),rnd(.13,.24),.03,rnd(.35,.75),[1,.42,.10],.95,{k:1,dr:.5});if(Math.random()<dt*4)puff(x,h+.15,z,.05,rnd(.35,.6),0,.10,.24,rnd(1.3,2.3),[.055,.05,.05],.5,{dr:.25})}}}
  for(const Z of [BZ,-BZ])if(!menu)for(const x of [-5.45,5.45])for(const z of [-5.45,5.45]){const X=x,Y=Z+z,h=sea(X,Y,T);items.push({g:GEO.buoy,m:new Float32Array([1.1,.05,0,X,-.05,1.1,0,h,0,0,1.1,Y])})}
  if(A&&A.pos){const v=A.vel,f=nrm(v),r=nrm(cross(f,[0,1,0])),u=cross(r,f),k=2.1;items.push({g:GEO.shell,m:new Float32Array([f[0]*k,u[0]*k,r[0]*k,A.pos[0],f[1]*k,u[1]*k,r[1]*k,A.pos[1],f[2]*k,u[2]*k,r[2]*k,A.pos[2]])})}
  if(flash>0&&A&&A.hot)lamps.unshift([...A.hot,flash*2.2]);
  const j=CALM?0:shake*shake*.10,Z=(peek?1-look1:look1)?-BZ:BZ;
  return{t:T,cam:{...cam,e:cam.e.map(v=>v+rnd(-j,j)),t:cam.t.map(v=>v+rnd(-j,j))},focus:menu?[0,0]:[0,Z],R:menu?6.5:7.8,low,grid:menu?0:1,side:phase==='place'||phase==='wait'?[1,0]:[1,1],items,foam,rip:rip.map(r=>[r[0],r[1],T-r[2],r[3]]),lamps,flash}}
const CB=new Uint8Array(400);
function paint(){for(const side of [0,1]){const p=side?foe():me;CB.fill(0);const set=(x,y,r,g,b,a,ring)=>CB.set([r,g,b,a+(ring?128:0)],(y*10+x)*4);if(P.length){const m=marks(seen(p));for(let i=0;i<100;i++){const x=i%10,y=i/10|0;if(m[i]===1)set(x,y,255,255,255,118,1);else if(m[i]===2)set(x,y,255,84,20,70);else if(m[i]===3)set(x,y,200,18,10,62);else if(m[i]===4&&side)set(x,y,150,215,235,26)}
      if(!side&&phase==='place')for(const s of P[me].ships){const h=hold&&hold.k===s.k,c=cellsOf(s);if(h||s.k===sel)for(const [x,y] of c)if(x>=0&&y>=0&&x<10&&y<10)h&&hold.bad?set(x,y,255,40,30,100):h?set(x,y,60,255,150,84):set(x,y,255,214,110,46)}
      if(side&&aim&&(can()||(A&&!A.done&&A.d===p))){const [x,y]=aim,f=70+30*Math.sin(T*6)|0;if(can())for(let i=0;i<10;i++){if(!m[y*10+i])set(i,y,255,225,130,20);if(!m[i*10+x])set(x,i,255,225,130,20)}set(x,y,255,205,60,f)}
      if(!side&&A&&!A.done&&A.d===p)set(A.x,A.y,255,70,40,60+30*Math.sin(T*9)|0)}cells(side,CB)}}

/* ---- shots ---- */
const at=(d,x,y)=>[x-4.5,0,(d===me?BZ:-BZ)+y-4.5];
function launch(d,x,y){const from=1-d,F=P[from].ships,alive=(F||[]).filter(s=>!sunk(P[from].log).includes(s.k)),s=alive[Math.random()*alive.length|0],Z=from===me?BZ:-BZ,o=s?mid(s,Z):[rnd(-3,3),Z];A={d,x,y,t:0,fl:1.6,a:[o[0],.45,o[1]],b:at(d,x,y),done:false,hold:0};look(d===me?0:1);peek=false;
  for(let i=0;i<22;i++)puff(o[0],.5,o[1],rnd(-.6,.6),rnd(.2,1.4),(from===me?-1:1)*rnd(.3,1.8),rnd(.1,.2),rnd(.3,.7),rnd(.6,1.6),[.7,.69,.67],.6);const own=from===me;if(!play('fire',own?.95:.45,0,own?0:rnd(-.3,.3))){noise(1.1,1800,60,.7);noise(.14,8000,900,.4);tone(110,30,.5,.6)}if(!own)play('incoming',.6);hud();tip(d===me?'טיל בדרך אליך!':'הטיל בדרך…')}
function splash(x,z){rip.push([x,z,T,1]);for(let i=0;i<46;i++){const a=rnd(PI*2),r=rnd(.55)*(i%3?1:.4);puff(x+Math.cos(a)*.08,.02,z+Math.sin(a)*.08,Math.cos(a)*r,rnd(1.5,4.1)*(1-r*.6),Math.sin(a)*r,rnd(.018,.05),0,rnd(.7,1.5),[.85,.95,1],.95,{k:2,g:5.2,dr:.25})}for(let i=0;i<20;i++)puff(x+rnd(-.1,.1),rnd(.05,.5),z+rnd(-.1,.1),rnd(-.25,.25),rnd(.5,2.4),rnd(-.25,.25),rnd(.09,.17),rnd(.25,.5),rnd(.6,1.2),[.88,.95,1],.55,{g:2.2,dr:1.4});if(!play(Math.random()<.5?'splash1':'splash2',.9,0,x*.11)){noise(1.0,3800,260,.55);noise(.8,900,120,.4,.35);tone(90,46,.22,.35)}}
function burst(x,y,z,k=1,dl=0){for(let i=0;i<34*k;i++){const v=nrm([rnd(-1,1),rnd(-.1,1.2),rnd(-1,1)]),s=rnd(.4,2.6);puff(x,y,z,v[0]*s,v[1]*s,v[2]*s,rnd(.16,.34),rnd(.4,.9),rnd(.35,1.0),pickC(),1.2,{k:1,dr:3.0,dl})}
  for(let i=0;i<15*k;i++){const v=nrm([rnd(-1,1),rnd(.1,1.4),rnd(-1,1)]),s=rnd(.3,1.4);puff(x,y+.1,z,v[0]*s,v[1]*s,v[2]*s,rnd(.12,.22),rnd(.3,.6),rnd(1.2,2.8),[.075,.068,.064],.72,{dr:1.8,dl:dl+.05})}
  for(let i=0;i<20*k;i++){const a=rnd(PI*2),s=rnd(.6,2.4);puff(x,y,z,Math.cos(a)*s,rnd(1.2,3.8),Math.sin(a)*s,rnd(.014,.032),0,rnd(.5,1.2),[1,.62,.2],1.3,{k:1,g:5,dr:.3,dl})}}
const pickC=()=>[[1,.55,.14],[1,.36,.08],[1,.78,.34]][Math.random()*3|0];
function impact(e){const [x,,z]=A.b,mine=A.d===me;A.done=true;A.pos=null;P[A.d].shown++;A.hot=[x,.6,z];if(A.d===foe())aim=null;
  if(!e.r){splash(x,z);A.wait=1.0;say('מים',mine?'החטיאו אותך':'',1)}
  else{burst(x,mine?.3:.12,z,1.2);rip.push([x,z,T,.8]);flash=1;shake=.8;if(!play('hit',1,0,x*.11)){noise(1.5,2400,50,.95);tone(76,26,.7,.8);noise(.9,5200,700,.25,.05,'bandpass')}if(navigator.vibrate&&mine)try{navigator.vibrate(90)}catch(q){}
    if(e.r===1){A.wait=1.25;say(mine?'נפגעת!':'פגיעה!','',1.15,'hit')}
    else{A.wait=2.9;shake=1.15;cellsOf(e.s).forEach(([a,b],i)=>{const q=at(A.d,a,b);burst(q[0],.25,q[2],.7,.18+i*.22);rip.push([q[0],q[2],T+.1+i*.1,.6]);if(i&&!play('pop',.5,.2+i*.22,q[0]*.11))noise(1.1,1700,50,.6,.2+i*.22)});if(!play('sink',.8,.7,x*.08))tone(140,38,2.4,.16,'sawtooth',.7);if(!mine)vis[1][e.s.k]={...(vis[1][e.s.k]||{}),n:1,s:0,u:1,l:0,x:0,z:0,a:0};say(mine?'טבעה לך!':'הטבעת!',FLEET[e.s.k].n,2.4,'hit')}}
  keep();hud()}
function shots(dt){if(!A)return;A.t+=dt;if(!A.done){const u=Math.min(1,A.t/A.fl),H=5.2,p=t=>{const q=A.a.map((v,i)=>lerp(v,A.b[i],t));q[1]+=4*H*t*(1-t);return q},e=P[A.d].log[P[A.d].shown],w=A.t>=A.fl&&!e?.97:Math.min(u,1);
      if(A.t>=A.fl&&e)return impact(e);A.pos=p(w);const n=p(w+.01);A.vel=n.map((v,i)=>v-A.pos[i]);if(w<.97)for(let i=0;i<2;i++)puff(A.pos[0]+rnd(-.03,.03),A.pos[1],A.pos[2]+rnd(-.03,.03),0,.05,0,.07,.16,rnd(.4,.9),i?[.8,.8,.8]:[1,.5,.15],i?.4:.8,{k:i?0:1,dr:1});if(net()&&A.t>A.fl+.5)tip('מחכים לתשובה מהטלפון השני…')}
  else if((A.wait-=dt)<0){A=null;pump()}}

/* ---- the course of a game ---- */
const can=()=>phase==='play'&&!A&&!want&&turn()===me&&loser()===undefined&&$('menu').hidden&&(!net()||Link.on);
function place(){phase='place';hold=null;aim=null;A=null;want=null;sel=0;look1=0;peek=false;vis=[[],[]];PF=[];only();hud();layout();tip(`${shared()?name(me)+', ':''}גררו ספינה כדי להזיז, געו בה כדי לסובב`)}
function start(){P=[blank(cfg.mine,scatter()),blank(AI()?'המחשב':cfg.other,scatter())];me=0;G={start:Math.random()*2|0,extra:cfg.extra};if(shared())G.start=0;place()}
function ready(){click();P[me].ready=true;if(AI())P[1].ready=true;
  if(shared()&&!P[1].ready)return cover(1,()=>place());
  if(net()){Link.send({t:'ready',gid:G.gid});keep();if(!P[foe()].ready){phase='wait';hud();tip(`${name(foe())} עוד לא סיים לסדר את הצי`);layout();return}}
  battle()}
function battle(){phase='play';keep();only();hud();layout();ping();if(shared())return cover(G.start,()=>{phase='play';pump()});say(turn()===me?'התור שלך':`${name(turn())} מתחיל`,'',1.5);pump()}
function pump(){if(phase!=='play'||A)return;const t=turn(),d=1-t;
  if(P[d].log.length>P[d].shown){const e=P[d].log[P[d].shown];launch(d,e.x,e.y);return}
  if(loser()!==undefined)return finish();
  if(shared()&&t!==me)return cover(t,()=>{phase='play';look1=0;hud();layout();tip('ככה נראה הצי שלך');setTimeout(()=>{if(phase==='play'&&!A)pump()},1700);G.peeked=true});
  if(t===me){look(1);ping();tip(net()&&!Link.on?'הקשר נותק. מתחברים מחדש…':'התור שלך: בחרו משבצת במים של היריב')}else{look(0);tip(`התור של ${name(t)}`);if(AI())aiT=1.1}
  hud();layout()}
function fire(){if(!can()||!aim)return;const [x,y]=aim,d=foe();if(marks(P[d].log)[y*10+x])return bad();audio();
  if(net()){want={x,y};Link.send({t:'fire',gid:G.gid,n:P[d].log.length,x,y})}else P[d].log.push(strike(P[d].ships,P[d].log,x,y));launch(d,x,y)}
function cover(p,then){phase='cover';only('cover');hud();$('ct').textContent=`התור של ${name0(p)}`;$('cs').textContent='העבירו את הטלפון. אל תציצו בצי של היריב.';$('cb').textContent=`אני ${name0(p)}, אפשר להמשיך`;$('cb').onclick=()=>{click();me=p;aim=null;vis=[[],[]];PF=[];only();phase=P[p].ready?'play':'place';snap=true;then()}}
const name0=p=>(P[p].name||'').trim()||`שחקן ${p+1}`;
function finish(){const l=loser(),won=l!==me;phase='over';peek=false;look(won?1:0);if(net())Link.send({t:'reveal',gid:G.gid,ships:P[me].ships});keep();hud();const n=seen(l).length,h=seen(l).filter(e=>e.r).length,W=shared()?name0(1-l):'';
  $('et').textContent=shared()?`${W} ניצח!`:won?'ניצחת!':`${name(1-l)} ניצח`;$('es').textContent=`${n} יריות, ${Math.round(h/n*100)}% פגיעות. ${shared()?'':won?'הצי של היריב בקרקעית.':(n=>n===1?'נשארה לו ספינה אחת.':`נשארו לו ${n} ספינות.`)(KINDS-sunk(seen(1-l)).length)}`;$('again').disabled=false;$('again').textContent='עוד משחק';
  say(won?'ניצחון!':'הצי טבע','',2.4,won?'win':'hit');(won?[392,523,659,784]:[330,294,262,196]).forEach((f,i)=>{tone(f,f,.6,.18,'sawtooth',i*.18);tone(f/2,f/2,.6,.14,'square',i*.18)});endT=2.6}
function toMenu(msg=''){phase='menu';P=[];G={};A=null;want=null;aim=null;hold=null;low=1;snap=true;PF=[];rip=[];vis=[[],[]];forget();only('setup');hud();ui();say('','',0);$('nst').textContent=msg}

/* ---- touch, mouse, keyboard ---- */
let down=null;
cv.addEventListener('pointerdown',e=>{if(!e.isPrimary)return;audio();if(!$('menu').hidden)return;
  if(phase==='place'){const c=pick(e.clientX,e.clientY,BZ);if(!c)return;let best=null,bd=1.2;for(const s of P[me].ships)for(const [i,[x,y]] of cellsOf(s).entries()){const d=Math.max(Math.abs(x-c[0]),Math.abs(y-c[1]));if(d<bd){bd=d;best=[s,i];if(!d)break}}if(!best)return;const s=best[0];sel=s.k;hold={k:s.k,i:best[1],dx:c[0]-s.x,dy:c[1]-s.y,from:{x:s.x,y:s.y,d:s.d},px:e.clientX,py:e.clientY,moved:false,bad:false};try{cv.setPointerCapture(e.pointerId)}catch(x){}click()}
  else if(can()){const c=pick(e.clientX,e.clientY,-BZ);if(peek){peek=false;return}down={x:e.clientX,y:e.clientY,was:aim&&c&&aim[0]===c[0]&&aim[1]===c[1]};target(c);try{cv.setPointerCapture(e.pointerId)}catch(x){}}});
cv.addEventListener('pointermove',e=>{if(hold){if(!hold.moved&&Math.hypot(e.clientX-hold.px,e.clientY-hold.py)<9)return;hold.moved=true;const c=pick(e.clientX,e.clientY,BZ),s=P[me].ships.find(q=>q.k===hold.k);if(!c)return;const n=LEN[s.k];s.x=clamp(c[0]-hold.dx,0,10-(s.d?1:n));s.y=clamp(c[1]-hold.dy,0,10-(s.d?n:1));hold.bad=!fits(s,P[me].ships)}
  else if(down&&can()&&e.isPrimary){if(Math.hypot(e.clientX-down.x,e.clientY-down.y)>9)down.was=false;target(pick(e.clientX,e.clientY,-BZ))}});
const drop=e=>{if(hold){const h=hold,s=P[me].ships.find(q=>q.k===h.k);hold=null;if(e.type==='pointercancel')Object.assign(s,h.from);else if(!h.moved)rotate(s,h.i);else if(!settle(s))Object.assign(s,h.from),bad();else noise(.3,1600,300,.25)}else if(down){const w=down.was;down=null;if(w&&e.type==='pointerup')fire()}};
cv.addEventListener('pointerup',drop);cv.addEventListener('pointercancel',drop);cv.addEventListener('contextmenu',e=>e.preventDefault());
/* the nearest legal spot for a ship dropped in a bad place */
function settle(s,max=2.3){const o={x:s.x,y:s.y};let b=null,bd=max;for(let y=0;y<10;y++)for(let x=0;x<10;x++){const d=Math.hypot(x-o.x,y-o.y);if(d<bd){s.x=x;s.y=y;if(fits(s,P[me].ships)){bd=d;b=[x,y]}}}if(!b){Object.assign(s,o);return false}[s.x,s.y]=b;return true}
function rotate(s,i=LEN[s.k]>>1){const o={x:s.x,y:s.y,d:s.d},c=cellsOf(s)[i];s.d^=1;s.x=c[0]-(s.d?0:i);s.y=c[1]-(s.d?i:0);const n=LEN[s.k];s.x=clamp(s.x,0,10-(s.d?1:n));s.y=clamp(s.y,0,10-(s.d?n:1));if(!settle(s,3.2)){Object.assign(s,o);bad();tip('אין כאן מקום לסיבוב. הזיזו את הספינה קודם')}else noise(.3,1600,300,.25)}
function target(c){if(!c||c[0]<0||c[1]<0||c[0]>9||c[1]>9)return;if(marks(seen(foe()))[c[1]*10+c[0]]){if(!aim)bad();return}if(!aim||aim[0]!==c[0]||aim[1]!==c[1]){aim=c;tone(900,1100,.05,.07,'triangle');hud()}}
addEventListener('keydown',e=>{if(e.target.closest&&e.target.closest('input,button'))return;const k={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key],go=e.key===' '||e.key==='Enter';if(!k&&!go&&e.key!=='n')return;
  if(phase==='place'){e.preventDefault();const s=P[me].ships.find(q=>q.k===sel);if(go)rotate(s);else if(e.key==='n')sel=(sel+1)%KINDS;else{const o={x:s.x,y:s.y};s.x+=k[0];s.y+=k[1];if(!fits(s,P[me].ships)){Object.assign(s,o);bad()}else click()}}
  else if(can()){e.preventDefault();if(go)fire();else if(k){const a=aim||[4,4];aim=[clamp(a[0]+k[0],0,9),clamp(a[1]+k[1],0,9)];hud()}}});
$('fire').onclick=fire;$('ready').onclick=ready;$('rand').onclick=()=>{click();P[me].ships=scatter();audio()};$('rot').onclick=()=>{audio();rotate(P[me].ships.find(q=>q.k===sel))};
$('mini').onclick=()=>{if(phase==='play'&&!A){peek=!peek;click()}};
$('menuB').onclick=()=>{ui();show('menu',$('menu').hidden)};$('back').onclick=()=>show('menu',false);
$('snd').onclick=()=>{cfg.snd=!cfg.snd;save();ui();if(cfg.snd)audio();else if(surf)surf.gain.value=0};$('extra').onclick=()=>{cfg.extra=!cfg.extra;save();ui()};
const quit=()=>{if(net()&&Link.role){Link.send({t:'bye'});setTimeout(Link.leave,150)}toMenu()};$('neu').onclick=$('home').onclick=quit;
$('again').onclick=()=>{audio();if(net()){if(!Link.on)return;if(Link.role==='host')fresh();else{Link.send({t:'again'});$('again').disabled=true;$('again').textContent='רגע…'}return}const l=loser();start();if(!shared())G.start=l??0};
$('start').onclick=()=>{audio();if(!cfg.mine.trim()){$('nst').textContent='כתבו שם, כדי שנדע מי משחק.';$('mine').focus();return}$('nst').textContent='';if(net()){Link.code='';forget();invite();Link.host()}else start()};
function ui(){for(const [i,k] of [['mode','mode'],['hard','hard']])$(i).querySelectorAll('button').forEach(b=>{b.setAttribute('aria-pressed',+b.dataset.v===cfg[k]);b.onclick=()=>{cfg[k]=+b.dataset.v;save();$('nst').textContent='';ui()}});show('hard',AI());show('other',shared());show('nets',net());$('start').textContent=net()?'פתיחת משחק חדש':'יוצאים לים';
  for(const [i,k] of [['mine','mine'],['other','other']]){$(i).value=cfg[k];$(i).oninput=e=>{cfg[k]=e.target.value;save()}}$('mn').value=cfg.mine;$('mn').onchange=e=>rename(e.target.value.trim());show('nmr',phase!=='menu'&&!shared());
  $('snd').setAttribute('aria-pressed',cfg.snd);const on=phase==='menu'||!P.length?cfg.extra:G.extra;$('extra').textContent=(phase==='menu'?cfg.extra:on)?'פגיעה נותנת תור נוסף: כן':'פגיעה נותנת תור נוסף: לא';$('extra').textContent=`פגיעה נותנת תור נוסף: ${cfg.extra?'כן':'לא'}${phase!=='menu'&&cfg.extra!==G.extra?' (מהמשחק הבא)':''}`;$('extra').disabled=net()&&Link.role==='guest'}
const rename=v=>{cfg.mine=v.slice(0,14);save();$('mine').value=$('mn').value=cfg.mine;if(P.length){P[me].name=cfg.mine;if(net())Link.send({t:'name',name:cfg.mine});hud()}};

/* ---- two phones ----
   Each phone keeps its own fleet to itself and answers every shot fired at it. The log of answers is the whole game, and the turn follows from it. */
const int=(v,n)=>Number.isInteger(v)&&v>=0&&v<n,okShip=s=>s&&int(s.k,KINDS)&&int(s.x,10)&&int(s.y,10)&&int(s.d,2)&&inside(s),okE=e=>e&&int(e.x,10)&&int(e.y,10)&&int(e.r,3)&&(e.r<2||okShip(e.s)),okLog=l=>Array.isArray(l)&&l.length<=100&&l.every(okE),str=v=>String(v||'').slice(0,14);
const mem=v=>{try{if(v===undefined)return JSON.parse(sessionStorage.getItem('tzolelot-game')||'null');v?sessionStorage.setItem('tzolelot-game',JSON.stringify(v)):sessionStorage.removeItem('tzolelot-game')}catch(e){return null}},forget=()=>mem(null);
const keep=()=>{if(net()&&G.gid)mem({code:Link.code,me,G,P,phase})};
function restore(code){const s=mem();if(!s||s.code!==code||!s.G||!s.P)return false;({me,G,P}=s);for(const p of P)p.shown=p.log.length;vis=[[],[]];aim=want=A=null;phase=s.phase==='over'?'play':s.phase;look1=0;return true}
function enter(){only();if(phase==='place'&&P[me].ready)phase='wait';if(phase==='place')place();else if(phase==='wait'){hud();layout();tip(`${name(foe())} עוד לא סיים לסדר את הצי`);if(P[foe()].ready)battle()}else if(phase==='play'){hud();layout();pump()}}
const pack=()=>({name:cfg.mine,gid:G.gid,log:P.length?P[me].log:[],ready:!!(P.length&&P[me].ready)});
const state=()=>Link.send({t:'state',start:G.start,extra:G.extra,...pack()});
function fresh(){const l=P.length?loser():undefined,n=P.length?P[1].name:'';me=0;P=[blank(cfg.mine,scatter()),blank(n)];G={gid:Math.random().toString(36).slice(2,10),start:l??(Math.random()*2|0),extra:cfg.extra};place();keep();state();awake()}
function absorb(d){const q=P[foe()];q.name=str(d.name);q.ready=!!d.ready;if(okLog(d.log)&&d.log.length>q.log.length)q.log=d.log;
  if(want){const w=want;if(q.log.some(e=>e.x===w.x&&e.y===w.y))want=null;else Link.send({t:'fire',gid:G.gid,n:q.log.length,x:w.x,y:w.y})}
  hud();if(phase==='wait'&&q.ready)battle();else if(phase==='play'&&!A)pump();keep()}
Link.hello=pack;
Link.onmsg=d=>{const host=Link.role==='host';
  if(d.t==='bye'){Link.leave();return toMenu('השחקן השני יצא מהמשחק.')}
  if(d.t==='name'){if(P.length){P[foe()].name=str(d.name);hud()}return}
  if(host&&d.t==='hi'){cfg.mode=2;if(G.gid&&P.length){P[1].name=str(d.name);if(d.gid===G.gid){state();absorb(d)}else if(phase==='play'||phase==='over')fresh();else{P[1].ready=false;state();hud()}}else{fresh();P[1].name=str(d.name);hud()}return}
  if(host&&d.t==='again'){if(phase==='over')fresh();return}
  if(!host&&d.t==='state'){if(typeof d.gid!=='string'||!int(d.start,2))return;cfg.mode=2;if(d.gid!==G.gid||!P.length){me=1;G={gid:d.gid,start:d.start,extra:!!d.extra};P=[blank(str(d.name)),blank(cfg.mine,scatter())];place();awake()}else if($('inv').hidden===false)enter();absorb(d);return}
  if(d.gid!==G.gid||!P.length)return;const q=P[foe()];
  if(d.t==='ready'){q.ready=true;keep();if(phase==='wait')battle();else if(phase==='place')tip(`${name(foe())} כבר מוכן ומחכה לך`)}
  else if(d.t==='fire'){const L=P[me].log;if(!int(d.x,10)||!int(d.y,10)||!Number.isInteger(d.n))return;if(d.n<L.length){Link.send({t:'res',gid:G.gid,n:d.n,e:L[d.n]});return}if(d.n!==L.length||!P[me].ready||turn(true)!==foe()||L.some(e=>e.x===d.x&&e.y===d.y))return;const e=strike(P[me].ships,L,d.x,d.y);L.push(e);keep();Link.send({t:'res',gid:G.gid,n:d.n,e});if(phase==='play')pump()}
  else if(d.t==='res'){if(okE(d.e)&&d.n===q.log.length)q.log.push(d.e);want=null;keep();if(!A)pump()}
  else if(d.t==='reveal'&&Array.isArray(d.ships)&&d.ships.length===KINDS&&d.ships.every(okShip)){q.ships=d.ships;if(phase==='over'){mini()}}};
const STAT={offline:'אין חיבור לאינטרנט, ובלעדיו אי אפשר לחבר שני טלפונים.',opening:'מכינים את הקישור…',ready:'מחכים לטלפון השני… שלחתם קישור? חזרו לכאן והשאירו את המסך הזה פתוח.',joining:'מצטרפים למשחק…',waiting:'המשחק עוד לא עונה. בקשו ממי שפתח אותו לחזור למסך המשחק, ובדקו שהקוד נכון. ממשיכים לנסות…',on:'מחוברים!',lost:'הקשר נותק. מתחברים מחדש…',nocode:'לא נמצא משחק עם הקוד הזה. בדקו את הקוד, או בקשו מהחבר לפתוח משחק חדש.',full:'במשחק הזה כבר יש שני שחקנים.',gone:'הקשר עם הטלפון השני אבד.'};
Link.onstat=s=>{$('ist').textContent=(STAT[s]||'')+(s==='waiting'?` (${Link.note()})`:'');if(s==='ready'||s==='opening')qr();if(phase!=='menu'){if(s==='lost'||s==='gone')say('הקשר נותק',s==='gone'?'אפשר לחזור למסך הפתיחה מהתפריט':'מתחברים מחדש…',3);if(s==='on'&&phase==='play')say('','',0);if(phase==='play'&&!A)tip(s==='on'?(turn()===me?'התור שלך: בחרו משבצת במים של היריב':`התור של ${name(turn())}`):STAT[s]||'');hud()}};
function qr(){const u=location.href.split('#')[0]+'#join='+Link.code;$('icode').textContent=Link.code;if($('qr').dataset.u===u||!window.qrcode)return;const q=qrcode(0,'M');q.addData(u);q.make();$('qr').innerHTML=q.createSvgTag({cellSize:8,margin:2,scalable:true});$('qr').dataset.u=u}
function invite(guest){only('inv');for(const i of ['qr','ihow','icode','icopy'])show(i,!guest);show('who',false);$('ih').textContent=guest?'הצטרפות למשחק':'מזמינים יריב'}
function join(c){c=Link.clean(c);if(!c)return;audio();cfg.mode=2;ui();invite(true);history.replaceState(null,'','#join='+c);const go=()=>{show('who',false);Link.code=c;restore(c);Link.join(c)};
  if(cfg.mine.trim())return go();show('who',true);$('ist').textContent='';$('gn').value='';const ok=()=>{const v=$('gn').value.trim();if(!v){$('ist').textContent='כתבו שם, כדי שהיריב יידע מי משחק.';$('gn').focus();return}rename(v);audio();go()};$('gj').onclick=ok;$('gn').onkeydown=e=>{if(e.key==='Enter')ok()}}
$('jb').onclick=()=>join($('jc').value);$('jc').onkeydown=e=>{if(e.key==='Enter')join($('jc').value)};$('ileave').onclick=()=>{Link.leave();toMenu()};
$('icopy').onclick=async()=>{const u=location.href.split('#')[0]+'#join='+Link.code;try{await navigator.clipboard.writeText(u);$('icopy').textContent='הקישור הועתק'}catch(e){$('icopy').textContent=u}setTimeout(()=>$('icopy').textContent='העתקת קישור לשליחה',2500)};
const awake=()=>{try{navigator.wakeLock&&navigator.wakeLock.request('screen').catch(()=>{})}catch(e){}};document.addEventListener('visibilitychange',()=>{if(!document.hidden&&phase!=='menu')awake()});
/* opened from a scanned code, or the hosting phone reloaded the page */
function wake(){const m=/^#join=([A-Za-z0-9]+)/.exec(location.hash),h=Link.wasHost();if(m)join(m[1]);else if(h){cfg.mode=2;ui();Link.code=h;if(restore(h))enter();else invite();Link.host(h)}}
addEventListener('hashchange',()=>{const m=/^#join=([A-Za-z0-9]+)/.exec(location.hash);if(m&&!(Link.role==='guest'&&Link.code===Link.clean(m[1])&&!Link.stop))join(m[1])});

/* ---- loop ---- */
let last=0,scale=1,slowN=0;
function resize(){const k=Math.min(2,devicePixelRatio||1)*scale;cv.width=Math.max(2,innerWidth*k|0);cv.height=Math.max(2,innerHeight*k|0);layout();snap=true}
function frame(n){const raw=(n-last)/1000||.016,dt=Math.min(.05,raw);last=n;T+=dt;if(raw>.034&&raw<.4)slowN++;else if(slowN>0)slowN-=.5;if(slowN>45&&scale>.5){scale*=.84;slowN=0;resize()}
  if(sayT>0&&(sayT-=dt)<=0)$('say').className='';flash=Math.max(0,flash-dt*3.2);shake=Math.max(0,shake-dt*1.5);low=lerp(low,phase==='menu'||phase==='cover'?1:phase==='over'?.55:0,1-Math.exp(-dt*2));rip=rip.filter(r=>T-r[2]<4);
  if(aiT>0&&(aiT-=dt)<=0&&phase==='play'&&!A&&turn()!==me){const [x,y]=think(P[me].log,cfg.hard);P[me].log.push(strike(P[me].ships,P[me].log,x,y));pump()}
  if(endT>0&&(endT-=dt)<=0&&phase==='over')show('end',true);
  shots(dt);camera(dt);flow(dt);paint();render(scene(dt));requestAnimationFrame(frame)}
addEventListener('resize',resize);cv.addEventListener('webglcontextlost',e=>e.preventDefault());cv.addEventListener('webglcontextrestored',()=>location.reload());
function boot(){ui();try{if(!gl)throw Error('no webgl2');shaders();fleet();seaMesh();targets();puffs();resize();$('load').textContent='חמש ספינות, מאה משבצות, ירייה אחת בכל תור. הסתירו את הצי שלכם ומצאו את של היריב.';$('start').disabled=false;requestAnimationFrame(frame);if(document.fonts)document.fonts.load('700 40px "Varela Round"','א').then(labels,()=>{});wake()}
  catch(e){console.error(e);$('load').textContent='הדפדפן הזה לא מצליח להציג את המשחק בתלת ממד. נסו דפדפן אחר או עדכון גרסה.'}}
requestAnimationFrame(()=>setTimeout(boot,30));
}
