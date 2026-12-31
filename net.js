/* Two phones. The phone that opens the game hosts it; the other joins by a short code over a direct link (PeerJS).
   This file only moves messages. What they mean is in main.js. */
const Link=(()=>{
  const AB='ABCDEFGHJKMNPQRSTUVWXYZ23456789',PID=c=>'tzolelot-'+c,id=()=>Math.random().toString(36).slice(2,10);
  const mem=(k,v)=>{try{if(v===undefined)return sessionStorage.getItem('tzolelot-'+k)||'';v?sessionStorage.setItem('tzolelot-'+k,v):sessionStorage.removeItem('tzolelot-'+k)}catch(e){return''}};
  const me=mem('pid')||id();mem('pid',me);
  const L={role:null,code:'',heard:0,on:false,seen:false,peer:null,conn:null,tries:0,stop:false,timer:0,pid:'',onmsg(){},onstat(){}};
  const stat=s=>{L.state=s;L.onstat(s)};
  const drop=()=>{clearTimeout(L.timer);L.timer=0;const c=L.conn,p=L.peer;L.conn=L.peer=null;L.on=false;if(c)try{c.close()}catch(e){}if(p)try{p.destroy()}catch(e){}};
  L.clean=c=>String(c).toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8);
  L.send=d=>{if(L.conn&&L.on)try{L.conn.send(d)}catch(e){}};
  L.leave=()=>{L.stop=true;drop();L.role=null;L.seen=false;mem('host','');if(/^#join=/.test(location.hash))history.replaceState(null,'',location.pathname+location.search)};
  L.wasHost=()=>mem('host');
  L.host=code=>{drop();L.role='host';L.stop=false;L.code=code||L.code||Array.from({length:5},()=>AB[Math.random()*AB.length|0]).join('');mem('host',L.code);
    if(!window.Peer)return stat('offline');
    const p=L.peer=new Peer(PID(L.code));stat('opening');
    p.on('open',()=>{if(L.peer===p){L.tries=0;stat(L.on?'on':'ready')}});
    p.on('connection',c=>{
      c.on('data',d=>{if(L.peer!==p||!d||typeof d!=='object')return;if(L.conn===c||d.t==='hi')L.heard=Date.now();if(d.t==='ping')return;
        if(d.t==='hi'){const pid=typeof d.pid==='string'?d.pid.slice(0,20):'';
          if(L.on&&L.conn!==c&&L.pid&&pid!==L.pid){try{c.send({t:'full'})}catch(e){}setTimeout(()=>{try{c.close()}catch(e){}},800);return}
          const old=L.conn;L.conn=c;L.on=true;L.seen=true;L.pid=pid;if(old&&old!==c)try{old.close()}catch(e){}stat('on');L.onmsg(d);return}
        if(L.conn===c)L.onmsg(d)});
      const gone=()=>{if(L.conn===c){L.conn=null;L.on=false;stat('lost')}};c.on('close',gone);c.on('error',gone)});
    p.on('disconnected',()=>{if(L.peer===p&&!p.destroyed)setTimeout(()=>{try{if(L.peer===p&&!p.destroyed)p.reconnect()}catch(e){}},2000)});
    p.on('error',e=>{if(L.peer!==p||e.type==='peer-unavailable')return;
      if(L.on&&e.type!=='unavailable-id')return; /* the direct link lives on without the meeting server */
      drop();if(e.type==='unavailable-id'&&++L.tries>12){L.code='';L.tries=0}stat('opening');
      L.timer=setTimeout(()=>{if(L.role==='host'&&!L.stop)L.host(L.code)},4500)})};
  L.join=code=>{code=L.clean(code);if(!code)return;drop();L.role='guest';L.code=code;L.tries=0;L.stop=false;L.seen=false;mem('host','');connect()};
  function connect(){if(L.role!=='guest')return;if(!window.Peer)return stat('offline');drop();stat(L.seen?'lost':'joining');
    const p=L.peer=new Peer();
    p.on('open',()=>{if(L.peer!==p)return;const c=L.conn=p.connect(PID(L.code),{reliable:true});
      const slow=setTimeout(()=>{if(L.conn===c&&!L.on)lost()},12000);
      c.on('open',()=>{if(L.conn!==c)return;clearTimeout(slow);L.on=true;L.seen=true;L.tries=0;L.heard=Date.now();L.send({t:'hi',pid:me,...L.hello()});stat('on')});
      c.on('data',d=>{if(L.conn!==c||!d||typeof d!=='object')return;L.heard=Date.now();if(d.t==='ping')return;if(d.t==='full'){L.stop=true;drop();return stat('full')}L.onmsg(d)});
      const gone=()=>{clearTimeout(slow);if(L.conn===c)lost()};c.on('close',gone);c.on('error',gone)});
    p.on('error',e=>{if(L.peer!==p)return;if(e.type==='peer-unavailable'&&!L.seen){L.stop=true;drop();return stat('nocode')}if(L.on)return;lost()})}
  function lost(){if(L.role!=='guest'||L.stop||L.timer)return;L.on=false;if(++L.tries>30){L.stop=true;drop();return stat('gone')}stat(L.seen?'lost':'joining');L.timer=setTimeout(()=>{L.timer=0;connect()},2500)}
  /* a phone that was locked or closed does not always say goodbye, so both sides check in every few seconds */
  setInterval(()=>{if(!L.on||!L.conn)return;L.send({t:'ping'});if(Date.now()-L.heard<10000)return;
    if(L.role==='guest')lost();else{const c=L.conn;L.conn=null;L.on=false;try{c.close()}catch(e){}stat('lost')}},2500);
  L.hello=()=>({});
  return L})();
