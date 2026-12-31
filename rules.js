/* The rules, with no drawing. A ship is {k: index in FLEET, x, y, d}: x and y are its first square, d is 0 for along x and 1 for along y.
   A log holds every shot fired at one board: {x, y, r: 0 miss, 1 hit, 2 sunk, s: the ship, once it is sunk, k: the kind that was hit, used only for its sound}. */
const LEN=[5,4,3,3,2],KINDS=LEN.length;
const cellsOf=s=>Array.from({length:LEN[s.k]},(_,i)=>s.d?[s.x,s.y+i]:[s.x+i,s.y]);
const inside=s=>s.x>=0&&s.y>=0&&(s.d?s.x<10&&s.y+LEN[s.k]<=10:s.y<10&&s.x+LEN[s.k]<=10);
/* ships may not touch, not even at a corner */
const fits=(s,all)=>inside(s)&&all.every(o=>o===s||o.k===s.k||cellsOf(o).every(([a,b])=>cellsOf(s).every(([c,e])=>Math.max(Math.abs(a-c),Math.abs(b-e))>1)));
function scatter(){for(;;){const out=[];for(let k=0;k<KINDS;k++){let s=null;for(let t=0;t<200;t++){const q={k,x:Math.random()*10|0,y:Math.random()*10|0,d:Math.random()*2|0};if(fits(q,out)){s=q;break}}if(!s)break;out.push(s)}if(out.length===KINDS)return out}}
/* what the shooter knows: 0 nothing, 1 miss, 2 hit, 3 sunk, 4 water next to a sunk ship */
function marks(log){const m=new Uint8Array(100);for(const e of log)if(m[e.y*10+e.x]<2)m[e.y*10+e.x]=e.r?2:1;for(const e of log)if(e.r===2&&e.s){const c=cellsOf(e.s);for(const [x,y] of c)m[y*10+x]=3;for(const [x,y] of c)for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const a=x+i,b=y+j;if(a>=0&&b>=0&&a<10&&b<10&&!m[b*10+a])m[b*10+a]=4}}return m}
const sunk=log=>log.filter(e=>e.r===2).map(e=>e.s.k);
function strike(ships,log,x,y){const s=ships.find(s=>cellsOf(s).some(([a,b])=>a===x&&b===y));if(!s)return{x,y,r:0};const left=cellsOf(s).filter(([a,b])=>!(a===x&&b===y)&&!log.some(e=>e.x===a&&e.y===b));return left.length?{x,y,r:1,k:s.k}:{x,y,r:2,s:{k:s.k,x:s.x,y:s.y,d:s.d}}}
/* whose turn it is follows from the two logs alone, so two phones can never disagree about it */
function turnOf(start,extra,logs){let t=start;const i=[0,0];for(;;){const d=1-t;if(i[d]>=logs[d].length)return t;const e=logs[d][i[d]++];if(!e.r||!extra)t=1-t}}
/* the computer. skill 0 to 2 */
function think(log,skill){const m=marks(log),done=sunk(log),W=new Float32Array(100),open=[];for(let i=0;i<100;i++)if(!m[i])open.push(i);const wounded=m.some(v=>v===2);
  for(let k=0;k<KINDS;k++)if(!done.includes(k))for(let d=0;d<2;d++)for(let y=0;y<10;y++)for(let x=0;x<10;x++){const s={k,x,y,d};if(!inside(s))continue;const c=cellsOf(s).map(([a,b])=>b*10+a);if(c.some(i=>m[i]&&m[i]!==2))continue;const h=c.filter(i=>m[i]===2).length;if(wounded&&!h)continue;for(const i of c)if(!m[i])W[i]+=h?h*h*h*20:1}
  if(wounded&&(skill||Math.random()<.75)||skill===2){let b=open[0];for(const i of open)if(W[i]*(1+Math.random()*.02)>W[b])b=i;return[b%10,b/10|0]}
  let p=open;if(skill===1){const q=open.filter(i=>(i%10+(i/10|0))%2===0&&W[i]>0);if(q.length)p=q}const i=p[Math.random()*p.length|0];return[i%10,i/10|0]}
