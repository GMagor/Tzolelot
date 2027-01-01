/* The link between two phones. Speaks like PeerJS (on, connect, send, close, destroy) and looks after the connection itself:
   first a direct link, and when the phones cannot reach each other (different networks, mobile data) a way around,
   through free public servers (Nostr relays, or MQTT servers). There everything is encrypted with a key made from the game code.
   The same file serves several games. */
const Wire=(()=>{
  const KIND=24917,URLS=['wss://relay.damus.io','wss://relay.primal.net','wss://nos.lol','wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt'];
  const able=!!(window.WebSocket&&window.crypto&&crypto.subtle),te=new TextEncoder(),td=new TextDecoder();
  const rid=()=>[...crypto.getRandomValues(new Uint8Array(8))].map(b=>b.toString(16).padStart(2,'0')).join('');
  async function keys(name){
    const raw=await crypto.subtle.importKey('raw',te.encode(name),'PBKDF2',false,['deriveBits']);
    const b=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:te.encode('gmagor-games'),iterations:100000},raw,384));
    return{room:'gmagor/'+[...b.slice(32)].map(x=>x.toString(16).padStart(2,'0')).join(''),key:await crypto.subtle.importKey('raw',b.slice(0,32),'AES-GCM',false,['encrypt','decrypt'])}}

  /* ---------- the few parts of MQTT 3.1.1 that are needed ---------- */
  const str=s=>{const b=te.encode(s);return[b.length>>8,b.length&255,...b]};
  const pack=(h,body)=>{const l=[];let n=body.length;do{let d=n%128;n=n>>7;if(n)d|=128;l.push(d)}while(n);const u=new Uint8Array(1+l.length+body.length);u[0]=h;u.set(l,1);u.set(body,1+l.length);return u};
  const b64=u=>{let t='';for(const c of u)t+=String.fromCharCode(c);return btoa(t)},un64=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
  /* how each kind of server is spoken to: hello, ask for a topic, publish, check that it is alive, read */
  const mqtt=(topic,say,ready,msg,bad)=>{let buf=new Uint8Array(0);return{
    open(){say(pack(0x10,[...str('MQTT'),4,2,0,60,...str('jh'+rid())]))},beat(){say(pack(0xC0,[]))},
    pub(to,bytes){const a=str(to),b=new Uint8Array(a.length+bytes.length);b.set(a);b.set(bytes,a.length);say(pack(0x30,b))},
    read(data){const a=new Uint8Array(data),b=new Uint8Array(buf.length+a.length);b.set(buf);b.set(a,buf.length);buf=b;
      for(;;){let n=0,i=1,m=1,d=128;while(d&128){if(i>=buf.length)return;if(i>4)return bad();d=buf[i++];n+=(d&127)*m;m*=128}if(buf.length<i+n)return;
        const h=buf[0]>>4,p=buf.slice(i,i+n);buf=buf.slice(i+n);
        if(h===2){if(p[1])return bad();say(pack(0x82,[0,1,...str(topic),0]))}
        else if(h===9){if(p[2]===128)return bad();ready()}
        else if(h===3)msg(p.slice(2+(p[0]<<8|p[1])))}}}};
  const nostr=(topic,say,ready,msg,bad)=>{const sent=new Map(),seen=new Set(),sub='j'+rid(),ask=()=>say(JSON.stringify(['REQ',sub,{kinds:[KIND],'#x':[topic],limit:1}]));return{
    open:ask,beat:ask,
    async pub(to,bytes){const e=await Sign.event(KIND,[['x',to]],b64(bytes));sent.set(e.id,{e,n:0});if(sent.size>40)sent.delete(sent.keys().next().value);say(JSON.stringify(['EVENT',e]))},
    read(data){let m;try{m=JSON.parse(data)}catch(e){return}if(!Array.isArray(m))return;
      if(m[0]==='EOSE')ready();
      else if(m[0]==='EVENT'&&m[2]&&!seen.has(m[2].id)){seen.add(m[2].id);if(seen.size>300)seen.delete(seen.values().next().value);if(Math.abs(Date.now()/1000-m[2].created_at)<300)try{msg(un64(m[2].content))}catch(e){}}
      else if(m[0]==='CLOSED')bad();
      else if(m[0]==='OK'){const x=sent.get(m[1]);if(!x)return;if(m[2]||++x.n>4)sent.delete(m[1]);else setTimeout(()=>say(JSON.stringify(['EVENT',x.e])),700*x.n)}}}};

  function line(url,topic,up,msg){ /* one server, reconnecting by itself until stopped */
    const talk=url.startsWith('wss://broker')?mqtt:nostr;
    let ws=null,way=null,dead=false,t=0,wait=1000,pong=0;
    const again=()=>{if(dead||t)return;t=setTimeout(()=>{t=0;open()},wait);wait=Math.min(wait*2,15000)};
    const cut=()=>{const w=ws;ws=way=null;me.up=false;if(w){w.onopen=w.onmessage=w.onclose=w.onerror=null;try{w.close()}catch(e){}}};
    function open(){if(dead)return;cut();let w;try{w=ws=talk===mqtt?new WebSocket(url,'mqtt'):new WebSocket(url)}catch(e){return again()}w.binaryType='arraybuffer';pong=Date.now();
      const say=u=>{try{if(w.readyState===1)w.send(u)}catch(e){}};
      way=talk(topic,say,()=>{if(ws!==w||me.up)return;me.up=true;wait=1000;up(me)},b=>msg(b,me),()=>w.close());
      w.onopen=()=>way.open();w.onmessage=e=>{pong=Date.now();way.read(e.data)};
      w.onclose=()=>{if(ws===w){cut();again()}}}
    const beat=setInterval(()=>{if(!ws)return;if(Date.now()-pong>45000||(!me.up&&Date.now()-pong>12000)){cut();again()}else if(me.up)way.beat()},15000);
    const me={url,up:false,pub(to,bytes){return way&&way.pub(to,bytes)},
      fresh(){clearTimeout(t);t=0;wait=1000;open()},stop(){dead=true;clearTimeout(t);clearInterval(beat);cut()}};
    open();return me}

  const queue=()=>{let q=Promise.resolve();return f=>q=q.then(f).catch(()=>{})};
  const seal=async(k,o)=>{const iv=crypto.getRandomValues(new Uint8Array(12)),c=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},k,te.encode(JSON.stringify(o)))),u=new Uint8Array(12+c.length);u.set(iv);u.set(c,12);return u};
  const unseal=async(k,u)=>JSON.parse(td.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:u.slice(0,12)},k,u.slice(12))));
  const events=()=>{const h={};return{on(n,f){(h[n]=h[n]||[]).push(f)},emit(n,x){(h[n]||[]).slice().forEach(f=>f(x))}}};

  /* A public server may lose, repeat or reorder messages. So each one is numbered, confirmed, and sent again until confirmed.
     put(packet) hands a packet over; take(packet) is called with what arrives. */
  function steady(put,ended){const e=events();let n=0,got=0,heard=Date.now(),said=Date.now(),ack=0,aim=null,aimT=0,dead=false;const wait=new Map(),early=new Map();
    const out=p=>{said=Date.now();clearTimeout(ack);ack=0;put({...p,k:got})};
    const post=d=>{const p={a:'msg',n:++n,d};wait.set(n,{p,at:Date.now()});out(p)};
    const end=tell=>{if(dead)return;dead=true;clearInterval(t);clearTimeout(ack);clearTimeout(aimT);if(tell)put({a:'fin'});ended()};
    const t=setInterval(()=>{const now=Date.now();
      if(now-heard>25000){end(true);e.emit('close');return}
      for(const x of wait.values())if(now-x.at>3000){x.at=now;out(x.p)}
      if(now-said>6000)out({a:'here'});
      e.emit('data',{t:'ping'})},2500); /* the games check every few seconds that the other side is there. Answered here, to spare the servers */
    return{on:e.on,emit:e.emit,relay:true,close(){end(true)},
      send(d){if(dead||d.t==='ping')return;
        if(d.t==='aim'){aim=d;if(!aimT)aimT=setTimeout(()=>{aimT=0;if(aim&&!dead)out({a:'aim',d:aim});aim=null},1200);return} /* only the newest aim matters */
        aim=null;post(d)},
      take(p){if(dead)return;heard=Date.now();
        if(p.a==='fin'){end(false);return e.emit('close')}
        for(const k of wait.keys())if(k<=p.k)wait.delete(k);
        if(p.a==='aim')return e.emit('data',p.d);
        if(p.a!=='msg')return;
        if(!ack)ack=setTimeout(()=>{ack=0;if(!dead)out({a:'here'})},500);
        if(p.n>got&&early.size<200)early.set(p.n,p.d);
        while(early.has(got+1)){const d=early.get(++got);early.delete(got);e.emit('data',d);if(dead)return}}}}

  function relayHost(name,onconn,onup){const links=new Map(),out=queue(),inn=queue();let dead=false,lines=[];
    if(able)keys(name).then(({room,key})=>{if(dead)return;
      const tell=(l,id,o)=>out(async()=>{const u=await seal(key,o);await l.pub(room+'/g/'+id,u)});
      lines=URLS.map(u=>line(u,room+'/h',()=>onup(),(b,l)=>inn(async()=>{const m=await unseal(key,b);if(dead||!m||typeof m.f!=='string'||!/^[0-9a-f]{16}$/.test(m.f))return;
        const id=m.f;let c=links.get(id);
        if(m.a==='syn'){if(!c){if(links.size>20)return;c=steady(p=>tell(l,id,p),()=>links.delete(id));c.line=l;links.set(id,c);onconn(c)}return tell(c.line,id,{a:'ack'})}
        if(c)c.take(m);else if(m.a!=='fin')tell(l,id,{a:'fin'})})))}).catch(()=>{});
    return{up:()=>lines.some(l=>l.up),fresh(){lines.forEach(l=>l.fresh())},stop(){dead=true;const all=lines;lines=[];[...links.values()].forEach(c=>c.close());setTimeout(()=>all.forEach(l=>l.stop()),300)}}}

  /* asks on every server and stays with the first that answers */
  function relayJoin(name,onopen){const id=rid(),out=queue(),inn=queue();let dead=false,lines=[],mine=null,c=null,t=0;
    const end=()=>{if(dead)return;dead=true;clearInterval(t);const all=lines;lines=[];setTimeout(()=>all.forEach(l=>l.stop()),300)};
    if(able)keys(name).then(({room,key})=>{if(dead)return;
      const tell=(l,o)=>out(async()=>{const u=await seal(key,{f:id,...o});await l.pub(room+'/h',u)});
      t=setInterval(()=>{if(!mine)lines.forEach(l=>{if(l.up)tell(l,{a:'syn'})})},2000);
      lines=URLS.map(u=>line(u,room+'/g/'+id,l=>{if(!mine)tell(l,{a:'syn'})},(b,l)=>inn(async()=>{const m=await unseal(key,b);if(dead)return;
        if(m.a==='ack'&&!mine){mine=l;clearInterval(t);lines.forEach(x=>{if(x!==l)x.stop()});lines=[l];c=steady(p=>tell(l,p),end);onopen(c)}
        else if(l===mine&&m.a!=='ack')c.take(m)})))}).catch(()=>{});
    return{up:()=>lines.filter(l=>l.up).length,stop(){if(c)c.close();else end()}}}

  const shut=x=>{try{x.close()}catch(e){}};
  /* a fixed token lets this phone take its own game back at once after a break */
  const token=(()=>{let v='';try{v=localStorage.getItem('wire-token')||'';if(!v){v='t'+rid();localStorage.setItem('wire-token',v)}}catch(e){}return v||'t'+Math.random().toString(36).slice(2)})();
  let around=false; /* whether the way around was the one that worked last */

  return class Wire{
    static get able(){return able||!!window.Peer}
    constructor(name){this.ev=events();this.destroyed=false;this.open=false;this.peer=null;this.relay=null;this.t=new Set();
      if(name)this.host(name);else this.later(()=>{this.open=true;this.ev.emit('open')},0)}
    on(n,f){this.ev.on(n,f)}
    later(f,ms){const t=setTimeout(()=>{this.t.delete(t);if(!this.destroyed)f()},ms);this.t.add(t);return t}
    host(name){const up=()=>{if(!this.open&&!this.destroyed){this.open=true;this.ev.emit('open')}},got=c=>{if(!this.destroyed)this.ev.emit('connection',c)};
      this.relay=relayHost(name,got,up);
      const meet=()=>{if(!window.Peer)return;const p=this.peer=new Peer(name,{token}),mine=()=>this.peer===p&&!this.destroyed;let gone=false;
        p.on('open',()=>{if(mine())up()});p.on('connection',c=>{if(mine())got(c)});
        p.on('disconnected',()=>this.later(()=>{try{if(mine()&&p.disconnected&&!p.destroyed)p.reconnect()}catch(e){}},1500));
        /* links that are already open live on. Only a peer that was closed for good is replaced */
        p.on('error',e=>{if(!mine()||gone||e.type==='peer-unavailable')return;gone=true;this.later(()=>{gone=false;if(mine()&&(p.destroyed||(p.disconnected&&!p.open)))meet()},4500)})};
      meet();
      /* phones cut connections of a page that is not on screen. Coming back, renew them at once */
      let hid=0;this.back=()=>{if(document.hidden){hid=Date.now();return}const away=hid?Date.now()-hid:0;hid=0;if(away>5000)this.renew()};
      this.renew=()=>{this.relay.fresh();const p=this.peer;if(p&&!p.destroyed)try{p.disconnected?p.reconnect():p.disconnect()}catch(e){}};
      document.addEventListener('visibilitychange',this.back);addEventListener('online',this.renew)}
    /* the direct way gets a head start, unless the other way is the one that worked before */
    connect(name){const e=events();let real=null,closed=false;
      const use=(c,way)=>{if(real||closed||this.destroyed)return shut(c);real=c;around=way;conn.relay=way;
        c.on('data',d=>{if(!closed)e.emit('data',d)});const end=()=>{if(!closed){closed=true;e.emit('close')}};c.on('close',end);c.on('error',end);
        if(way){const p=this.peer;this.peer=null;if(p)p.destroy()}else if(this.relay){this.relay.stop();this.relay=null}
        e.emit('open')};
      const conn={on:e.on,relay:false,send:d=>{if(real)real.send(d)},close(){if(closed)return;closed=true;if(real)shut(real)}};
      const other=()=>{if(!real&&!this.relay)this.relay=relayJoin(name,c=>use(c,true))};
      if(around||!window.Peer)other();else this.later(other,2000);
      if(window.Peer){const p=this.peer=new Peer();
        p.on('open',()=>{if(this.peer!==p||real)return;const c=p.connect(name,{reliable:true});c.on('open',()=>use(c,false))});
        p.on('error',()=>{if(this.peer===p&&!real)other()})}
      return conn}
    /* short technical note for finding out why a phone cannot get in */
    get note(){return'P'+(this.peer&&this.peer.open?1:0)+' S'+(this.relay?+this.relay.up():0)}
    destroy(){if(this.destroyed)return;this.destroyed=true;this.open=false;this.t.forEach(clearTimeout);
      if(this.back){document.removeEventListener('visibilitychange',this.back);removeEventListener('online',this.renew)}
      if(this.relay)this.relay.stop();if(this.peer)try{this.peer.destroy()}catch(e){}}}})();
