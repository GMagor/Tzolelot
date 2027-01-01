/* Signing for Nostr relays: they pass along only messages that carry a valid signature (BIP340 over secp256k1).
   The key is random, lives only while the page is open, and identifies nobody. */
const Sign=(()=>{
  const P=2n**256n-2n**32n-977n,N=0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
  const G=[0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n,0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n];
  const mod=(a,m=P)=>{const r=a%m;return r<0n?r+m:r};
  const inv=a=>{let r=1n,b=mod(a),e=P-2n;while(e){if(e&1n)r=r*b%P;b=b*b%P;e>>=1n}return r};
  const dbl=([x,y])=>{const l=mod(3n*x*x*inv(2n*y)),a=mod(l*l-2n*x);return[a,mod(l*(x-a)-y)]};
  let T=null;const table=()=>{if(!T){T=[G];for(let i=1;i<256;i++)T.push(dbl(T[i-1]))}return T};
  /* k*G: adds up ready-made doublings, with one division at the end */
  const mul=k=>{let X=0n,Y=0n,Z=0n;const t=table();
    for(let i=0;k;i++,k>>=1n)if(k&1n){const[x,y]=t[i];if(!Z){X=x;Y=y;Z=1n;continue}
      const z2=Z*Z%P,h=mod(x*z2-X),r=mod(y*z2%P*Z-Y),h2=h*h%P,h3=h2*h%P,v=X*h2%P,nx=mod(r*r-h3-2n*v);Y=mod(r*(v-nx)-Y*h3);X=nx;Z=Z*h%P}
    const zi=inv(Z),z2=zi*zi%P;return[X*z2%P,Y*z2%P*zi%P]};
  const hex=b=>[...b].map(x=>x.toString(16).padStart(2,'0')).join(''),un=h=>new Uint8Array(h.match(/../g).map(x=>parseInt(x,16)));
  const big=b=>BigInt('0x'+hex(b)),b32=n=>un(n.toString(16).padStart(64,'0'));
  const join=(...a)=>{const u=new Uint8Array(a.reduce((n,x)=>n+x.length,0));let i=0;for(const x of a){u.set(x,i);i+=x.length}return u};
  const sha=async b=>new Uint8Array(await crypto.subtle.digest('SHA-256',b));
  const tag=async(n,...a)=>{const t=await sha(new TextEncoder().encode(n));return sha(join(t,t,...a))};
  const pub=sk=>{const p=mul(sk);return{x:b32(p[0]),d:p[1]&1n?N-sk:sk}};
  async function sign(key,msg,aux=crypto.getRandomValues(new Uint8Array(32))){
    const t=b32(key.d^big(await tag('BIP0340/aux',aux))),k0=mod(big(await tag('BIP0340/nonce',t,key.x,msg)),N),R=mul(k0),k=R[1]&1n?N-k0:k0,r=b32(R[0]);
    const e=mod(big(await tag('BIP0340/challenge',r,key.x,msg)),N);return join(r,b32(mod(k+e*key.d,N)))}
  let me=null;
  async function event(kind,tags,content){me=me||pub(mod(big(crypto.getRandomValues(new Uint8Array(32))),N-1n)+1n);
    const pubkey=hex(me.x),created_at=Date.now()/1000|0,id=await sha(new TextEncoder().encode(JSON.stringify([0,pubkey,created_at,kind,tags,content])));
    return{id:hex(id),pubkey,created_at,kind,tags,content,sig:hex(await sign(me,id))}}
  return{event,sign,pub,hex,un}})();
if(typeof module!=='undefined')module.exports=Sign;
