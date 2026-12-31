/* A small WebGL2 renderer: moving sea, sky, sun shadows, reflections, smoke, fire and spray. One unit is one square of the board. */
const cv=document.getElementById('cv'),gl=cv.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
const PI=Math.PI,nrm=v=>{const l=Math.hypot(...v)||1;return v.map(q=>q/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const rnd=(a=1,b)=>b===undefined?Math.random()*a:a+Math.random()*(b-a),clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),lerp=(a,b,t)=>a+(b-a)*t,sst=(a,b,v)=>{v=clamp((v-a)/(b-a),0,1);return v*v*(3-2*v)};
const mul=(a,b)=>{const o=new Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o};
const persp=(f,a,n,r,sx=0,sy=0)=>{const t=1/Math.tan(f/2);return[t/a,0,0,0,0,t,0,0,-sx,-sy,(r+n)/(n-r),-1,0,0,2*r*n/(n-r),0]};
const view=(e,t)=>{const f=nrm([e[0]-t[0],e[1]-t[1],e[2]-t[2]]),r=nrm(cross([0,1,0],f)),u=cross(f,r);return{r,u,f,m:[r[0],u[0],f[0],0,r[1],u[1],f[1],0,r[2],u[2],f[2],0,-dot(r,e),-dot(u,e),-dot(f,e),1]}};
const m3=(a,b)=>{const o=[];for(let i=0;i<3;i++)for(let j=0;j<3;j++)o.push(a[i*3]*b[j]+a[i*3+1]*b[3+j]+a[i*3+2]*b[6+j]);return o};
const RX=a=>[1,0,0,0,Math.cos(a),-Math.sin(a),0,Math.sin(a),Math.cos(a)],RY=a=>[Math.cos(a),0,Math.sin(a),0,1,0,-Math.sin(a),0,Math.cos(a)],RZ=a=>[Math.cos(a),-Math.sin(a),0,Math.sin(a),Math.cos(a),0,0,0,1];

/* ---- the sea: the same waves in script and in the shader, so ships ride what is drawn ---- */
const WV=[[.034,.62,.52,.95],[.022,-.95,.88,1.35],[.012,1.9,-1.35,1.9],[.007,-2.2,-2.9,2.5]];
const sea=(x,z,t)=>{let h=0;for(const [a,k,l,w] of WV)h+=a*Math.sin(x*k+z*l+t*w);return h};
const BZ=9.5; /* the near board sits at +BZ, the far one at -BZ */

/* ---- shaders ---- */
const COM=`uniform vec3 uSun,uSC,uZen,uHor,uEye;uniform float uT,uExp,uFg;uniform sampler2D uN;uniform highp sampler2DShadow uSh;uniform mat4 uLP;uniform vec4 uL[4];
vec3 skyc(vec3 d){float h=max(d.y,0.);vec3 c=mix(uHor,uZen,1.-exp(-h*3.6));float s=max(dot(d,uSun),0.);c+=uSC*(pow(s,5.)*.07+pow(s,40.)*.16+pow(s,400.)*.5);return c;}
float shad(vec3 p,vec3 n){vec4 l=uLP*vec4(p+n*.022,1.);vec3 q=l.xyz*.5+.5;if(q.x<.004||q.x>.996||q.y<.004||q.y>.996||q.z>1.)return 1.;float s=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=texture(uSh,vec3(q.xy+vec2(i,j)*.0006,q.z-.0009));return s/9.;}
vec3 fog(vec3 c,vec3 P){vec3 v=P-uEye;float d=length(v),f=1.-exp(-pow(max(d-uFg,0.)*.0068,1.5));vec3 D=v/d;return mix(c,skyc(vec3(D.x,max(D.y,0.)+.015,D.z)),clamp(f,0.,1.));}
vec4 tone(vec3 c){c*=uExp;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2)))*43758.5)-.5)/255.;return vec4(c,1.);}
vec4 tri(vec3 p,vec3 n){vec3 w=abs(n);w=w*w*w;w/=w.x+w.y+w.z;return texture(uN,p.zy)*w.x+texture(uN,p.xz)*w.y+texture(uN,p.xy)*w.z;}
vec3 fires(vec3 P,vec3 N){vec3 c=vec3(0.);for(int i=0;i<4;i++)if(uL[i].w>0.){vec3 L=uL[i].xyz-P;float q=dot(L,L);c+=vec3(1.,.42,.12)*uL[i].w*max(dot(N,L)/sqrt(q)*.7+.3,0.)/(.25+q);}return c;}`;
const WAVE=`uniform vec4 uWv[4];vec3 wave(vec2 p,float t){vec3 r=vec3(0.);for(int i=0;i<4;i++){float a=p.x*uWv[i].y+p.y*uWv[i].z+t*uWv[i].w;r.x+=uWv[i].x*sin(a);r.yz+=uWv[i].x*uWv[i].yz*cos(a);}return r;}`;
const S={};
function prog(k,v,f){const p=gl.createProgram();for(const [t,s] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const o=gl.createShader(t);gl.shaderSource(o,'#version 300 es\nprecision highp float;precision highp int;\n'+s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS)&&!gl.isContextLost())throw Error(k+': '+gl.getShaderInfoLog(o));gl.attachShader(p,o)}
  ['aP','aN','aC'].forEach((n,i)=>gl.bindAttribLocation(p,i,n));gl.linkProgram(p);const u={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const a=gl.getActiveUniform(p,i).name;u[a.replace('[0]','')]=gl.getUniformLocation(p,a)}S[k]={p,u}}
function shaders(){
/* ships and shells. aC.a holds the material: 1 painted steel, 2 bare metal, 3 planked deck, 4 flight deck, 5 glass, 6 rubber-black hull, 7 lamp */
prog('solid',`in vec3 aP,aN;in vec4 aC;uniform mat4 uVP;uniform vec4 uM[3];uniform float uMir;out vec3 vP,vN,vL;out vec4 vC;flat out int vM;void main(){vec4 w=vec4(aP,1.);vP=vec3(dot(uM[0],w),dot(uM[1],w),dot(uM[2],w));vN=vec3(dot(uM[0].xyz,aN),dot(uM[1].xyz,aN),dot(uM[2].xyz,aN));vL=aP;vC=aC;vM=int(aC.a*16.+.5);gl_Position=uVP*vec4(vP.x,vP.y*uMir,vP.z,1.);}`,
COM+`in vec3 vP,vN,vL;in vec4 vC;flat in int vM;uniform float uMir;uniform vec4 uTint,uBurn;out vec4 o;void main(){if(uMir<0.&&vP.y<-.02)discard;vec3 N=normalize(vN),V=normalize(uEye-vec3(vP.x,vP.y*uMir,vP.z)),a=vC.rgb;if(uMir<0.)V=normalize(uEye-vP);if(dot(N,V)<0.&&uMir>0.)N=-N;float ro=.55,me=0.,ao=1.;
 vec4 t=tri(vL*.9,N),t2=tri(vL*3.3,N);
 if(vM==1){vec2 q=abs(N.y)>.7?vL.xz:vec2(vL.x+vL.z,vL.y);vec2 g=abs(fract(q*vec2(3.2,9.))-.5);float px=fwidth(q.x)*3.2+fwidth(q.y)*9.;float ln=smoothstep(.5,.46-px,max(g.x,g.y));a*=mix(.86,1.,mix(ln,1.,smoothstep(.2,.6,px)));a*=.84+.32*t.g;float ru=smoothstep(.62,.8,t.b+.25*(t2.r-.5))*smoothstep(.35,.0,vL.y);a=mix(a,vec3(.30,.13,.06),ru*.6);a*=.92+.16*t2.g;ro=.42+.25*t.r;}
 else if(vM==2){me=.9;ro=.3+.3*t.g;}
 else if(vM==3){float k=abs(fract(vL.z*22.)-.5),px=fwidth(vL.z*22.);a*=(.78+.4*texture(uN,vec2(vL.x*.6,floor(vL.z*22.)*.13)).g)*mix(.55,1.,mix(smoothstep(.5,.36,k),1.,smoothstep(.3,.9,px)));ro=.7;}
 else if(vM==4){a*=.8+.4*t2.g;a=mix(a,a*.55,smoothstep(.55,.75,t.r)*.6);ro=.85;}
 else if(vM==5){a=vec3(.015,.03,.045);ro=.08;}
 else if(vM==6){a*=.75+.5*t.g;ro=.22+.2*t2.r;}
 else if(vM==7){o=tone(a*3.);return;}
 a*=uTint.rgb;float wet=smoothstep(.16,.02,vP.y);a*=1.-.35*wet;ro=mix(ro,.16,wet*.8);
 float bu=uBurn.x;if(bu>0.){float k=smoothstep(1.-bu*1.05,1.15-bu,t.r*.6+t2.g*.4);a=mix(a,vec3(.022,.018,.016),k*.94);ro=mix(ro,.9,k);me*=1.-k;}
 ao=mix(.6,1.,smoothstep(-.02,.3,vP.y));vec3 H=normalize(V+uSun);float nl=max(dot(N,uSun),0.),sh=nl>0.?shad(vP,N):0.,nh=max(dot(N,H),0.),nv=max(dot(N,V),.04),al=ro*ro,dd=nh*nh*(al*al-1.)+1.,D=al*al/(3.14*dd*dd);vec3 f0=mix(vec3(.04),a,me),fr=f0+(1.-f0)*pow(1.-max(dot(V,H),0.),5.);
 vec3 bounce=vec3(.02,.13,.17)*2.2,amb=mix(bounce,mix(uHor,uZen,.45)*1.15,N.y*.5+.5)*ao;vec3 c=a*(1.-me)*(uSC*nl*sh+amb)+uSC*sh*nl*fr*min(D*.25/(nv+.2),8.);
 vec3 r=reflect(-V,N);vec3 en=r.y>0.?skyc(r):mix(uHor*.4,vec3(.01,.08,.11),clamp(-r.y*3.,0.,1.));c+=en*(f0+(1.-f0)*pow(1.-nv,5.)*.7)*(1.-ro*.8)*ao;c+=a*fires(vP,N)*(1.-me);
 c+=uTint.a*vec3(1.,.08,.04)*(.35+.65*pow(1.-nv,2.));o=tone(fog(c,vP));}`);
prog('depth',`in vec3 aP;uniform mat4 uLP;uniform vec4 uM[3];void main(){vec4 w=vec4(aP,1.);gl_Position=uLP*vec4(dot(uM[0],w),dot(uM[1],w),dot(uM[2],w),1.);}`,'void main(){}');
prog('sea',WAVE+`in vec3 aP;uniform mat4 uVP;uniform float uT;out vec3 vP;out float vH;void main(){float f=1.-smoothstep(25.,90.,length(aP.xz));vec3 w=wave(aP.xz,uT);vH=w.x;vP=vec3(aP.x,w.x*f,aP.z);gl_Position=uVP*vec4(vP,1.);}`,
WAVE+COM+`in vec3 vP;in float vH;out vec4 o;uniform sampler2D uRf,uC0,uC1,uLb;uniform vec2 uRes;uniform vec4 uShip[12],uRp[8];uniform float uGrid;uniform vec2 uSideA;
 void main(){vec2 p=vP.xz;float D=distance(uEye,vP);vec3 w=wave(p,uT);float near=smoothstep(70.,6.,D);
 vec2 s1=texture(uN,p*.055+vec2(.011,.017)*uT).rg-.5,s2=texture(uN,p*.17-vec2(.021,.012)*uT).gr-.5,s3=texture(uN,p*.47+vec2(-.03,.045)*uT).rg-.5,s4=texture(uN,p*.013+vec2(.003,-.002)*uT).rg-.5;
 vec2 sl=w.yz+(s1*.34+s2*.26+s3*.15*near+s4*.28);float foam=0.;
 for(int i=0;i<8;i++)if(uRp[i].w>0.){vec2 q=p-uRp[i].xy;float d=length(q),a=uRp[i].z,r=a*1.7,e=exp(-abs(d-r)*2.6)*exp(-a*.95)*uRp[i].w;sl+=q/max(d,.05)*sin((d-r)*11.)*e*.9;foam+=smoothstep(.22,.0,abs(d-r*.62))*exp(-a*1.5)*.8*uRp[i].w+smoothstep(.75,.0,d)*exp(-a*.55)*.95*uRp[i].w;}
 vec3 N=normalize(vec3(-sl.x,1.,-sl.y)),V=normalize(uEye-vP),r=reflect(-V,N);r.y=abs(r.y);float F=.022+.978*pow(1.-max(dot(N,V),0.),5.);
 float far=smoothstep(4.,-4.,p.y);float pt=texture(uN,p*.021+.3).r*.65+texture(uN,p*.06).g*.35;
 vec3 deep=mix(vec3(.0,.115,.165),vec3(.001,.022,.075),far),shal=mix(vec3(.02,.44,.44),vec3(.004,.115,.25),far);float sm=smoothstep(.36,.74,pt)*smoothstep(26.,9.,length(p*vec2(1.,.75)));vec3 body=mix(deep,shal,sm*.85);
 float ca=0.;{vec2 q=p*.62;float a=texture(uN,q*.5+uT*.013+sl*.05).g,b=texture(uN,q*.43-uT*.016+.4).r;ca=pow(1.-abs(a-b)*2.6,5.);ca=max(ca,0.);}body+=shal*ca*.28*sm*near*(1.-far*.6);
 body+=mix(vec3(.03,.32,.30),vec3(.01,.10,.18),far)*clamp(vH*7.+.12,0.,1.)*.42;
 float sh=shad(vP,vec3(0.,1.,0.));body*=(uSC*.34+uZen*.5+.12)*mix(.42,1.,sh);
 float sf=0.;for(int i=0;i<12;i++)if(uShip[i].z>0.){vec2 q=p-uShip[i].xy;float c=cos(uShip[i].w),s=sin(uShip[i].w);q=vec2(c*q.x-s*q.y,s*q.x+c*q.y);float hl=uShip[i].z,tp=mix(1.,.45,smoothstep(hl*.35,hl,abs(q.x)));float d=length(vec2(max(abs(q.x)-hl+.16,0.),max(abs(q.y)-.22*tp,0.)));sf=max(sf,smoothstep(.22,.04,d));}
 float fn=texture(uN,p*1.1+vec2(.05,-.03)*uT).g*.6+texture(uN,p*2.7-vec2(.04,.05)*uT).r*.4;foam=max(foam*smoothstep(.25,.62,fn+foam*.25),sf*smoothstep(.40,.78,fn+sf*.16)*.7);
 foam=max(foam,smoothstep(.74,1.0,fn+vH*1.6+(pt-.5)*.5)*.30*near);
 vec2 uv=gl_FragCoord.xy/uRes+N.xz*.045;vec4 rf=texture(uRf,uv);vec3 sky=skyc(r);sky=mix(sky,rf.rgb*rf.rgb*1.15,rf.a);vec3 c=mix(body,sky,F*.95+.012);
 vec3 H=normalize(V+uSun);float nh=max(dot(N,H),0.);c+=uSC*sh*(pow(nh,900.)*9.+pow(nh,160.)*.35)*(1.-rf.a*.5);
 c+=body*fires(vP,N)*2.5+fires(vP,N)*.05;c=mix(c,vec3(.86,.93,.95)*(uSC*.33*mix(.5,1.,sh)+uZen*.45+.16),clamp(foam,0.,.95));
 if(uGrid>0.)for(int b=0;b<2;b++){vec2 q=p-vec2(0.,b==0?${BZ.toFixed(1)}:-${BZ.toFixed(1)});float vis=uGrid*(b==0?uSideA.x:uSideA.y);if(max(abs(q.x),abs(q.y))>6.||vis<=0.)continue;vec2 g=q+5.,fw=fwidth(g);
  vec2 d=min(fract(g),1.-fract(g));vec2 l=1.-smoothstep(fw*.55,fw*1.6+.004,d);float in1=step(max(abs(q.x),abs(q.y)),5.+fw.x);float ln=max(l.x,l.y)*in1;float ed=abs(max(abs(q.x),abs(q.y))-5.);float fr=1.-smoothstep(.02,.035+fw.x,ed);
  if(max(abs(q.x),abs(q.y))<5.){vec4 k=b==0?texture(uC0,g/10.):texture(uC1,g/10.);float a=floor(k.a*255.+.5),rg=step(128.,a);a=(a-rg*128.)/127.;vec2 f=fract(g)-.5;float rr=length(f),m=mix(smoothstep(.5,.42,max(abs(f.x),abs(f.y)))*.55+smoothstep(.38,.49,max(abs(f.x),abs(f.y)))*.45,smoothstep(.055,.02,abs(rr-.27))+smoothstep(.1,.05,rr)*.9,rg);c=mix(c,k.rgb*k.rgb*1.3,clamp(a*m,0.,1.)*vis);}
  c=mix(c,vec3(.75,.95,1.),(ln*.30+fr*.75)*vis);vec4 L=texture(uLb,vec2(q.x,q.y)/12.+.5);c=mix(c,vec3(1.),L.a*.92*vis);}
 o=tone(fog(c,vP));}`);
prog('sky','out vec2 q;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);q=p;gl_Position=vec4(p,.99999,1.);}',
COM+`in vec2 q;out vec4 o;uniform vec3 uR,uU,uF;uniform vec2 uA,uSf;void main(){vec3 d=normalize(uR*(q.x-uSf.x)*uA.x+uU*(q.y-uSf.y)*uA.y-uF);vec3 c=skyc(d);float s=max(dot(d,uSun),0.);c+=uSC*smoothstep(.9994,.9998,s)*9.;
 if(d.y>0.){vec2 p=d.xz/(d.y+.12)*.06+uT*vec2(.0013,.0004);float n=texture(uN,p).r*.58+texture(uN,p*2.7+.3).r*.27+texture(uN,p*7.1).g*.15,n2=texture(uN,p+uSun.xz*.02).r*.58+texture(uN,p*2.7+.3+uSun.xz*.035).r*.27+.075;float k=smoothstep(.50,.76,n),l=clamp(.55+(n-n2)*4.4,0.,1.);vec3 cc=mix(uZen*.5+uHor*.42,uHor*.6+uSC*.30,l);cc+=uSC*pow(s,10.)*.35*(1.-k);c=mix(c,cc,k*smoothstep(.0,.16,d.y)*.92);}
 o=tone(c);}`);
prog('puff',`layout(location=0) in vec4 a;layout(location=1) in vec4 b;layout(location=2) in vec4 c;uniform mat4 uVP;uniform vec3 uR,uU;out vec2 q;out vec4 vB,vC;out vec3 vP;void main(){q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;float s=sin(b.y),k=cos(b.y);vec2 r=vec2(q.x*k-q.y*s,q.x*s+q.y*k)*a.w;vP=a.xyz+uR*r.x+uU*r.y;vB=b;vC=c;gl_Position=uVP*vec4(vP,1.);}`,
`uniform vec3 uR,uU;`+COM+`in vec2 q;in vec4 vB,vC;in vec3 vP;out vec4 o;void main(){float r=length(q);if(r>1.)discard;float n=texture(uN,q*.22+vB.z).r*.65+texture(uN,q*.6+vB.z*3.).g*.35;
 if(vB.x>1.5){float a=vC.a*smoothstep(1.,.2,r);o=vec4(tone(vC.rgb*(uSC*.4+uZen*.5+.2)).rgb*a,a);return;}
 if(vB.x>.5){float f=smoothstep(1.,.0,r+(n-.5)*.9);vec3 c=vC.rgb*f*vC.a;o=vec4(pow(min(c,1.),vec3(.45)),0.)*f;return;}
 float al=vC.a*smoothstep(1.,.15,r+(n-.5)*1.1);vec3 N=normalize(uR*q.x+uU*q.y+cross(uR,uU)*(1.2-r));vec3 c=vC.rgb*(uSC*.42*(.5+.5*dot(N,uSun))+mix(uHor,uZen,.4)*.9+fires(vP,N)*.35);o=vec4(tone(c*(.7+.5*n)).rgb*al,al);}`);
}

/* ---- meshes ---- */
function geo(b){const v=gl.createVertexArray();gl.bindVertexArray(v);[[b.p,3],[b.n,3],[b.c,4]].forEach(([d,s],i)=>{const q=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,q);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(d),gl.STATIC_DRAW);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,s,gl.FLOAT,false,0,0)});gl.bindVertexArray(null);return{v,n:b.p.length/3}}
let SEA,NV;
function seaMesh(){const N=190,f=u=>21*u+520*u*u*u*u*u,P=new Float32Array((N+1)*(N+1)*3),I=new Uint32Array(N*N*6);for(let j=0,o=0;j<=N;j++)for(let i=0;i<=N;i++,o+=3){P[o]=f(i/N*2-1);P[o+1]=0;P[o+2]=f(j/N*2-1)*1.1}
  for(let j=0,o=0;j<N;j++)for(let i=0;i<N;i++){const a=j*(N+1)+i;I.set([a,a+N+1,a+1,a+1,a+N+1,a+N+2],o);o+=6}
  const v=gl.createVertexArray();gl.bindVertexArray(v);const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,P,gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);const e=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,e);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,I,gl.STATIC_DRAW);gl.bindVertexArray(null);SEA={v,n:I.length};NV=gl.createVertexArray()}

/* ---- textures and targets ---- */
let NT,SHT,SHF,RT,RF,RD,LT,CT=[],rw=0,rh=0;const SM=2048;
function targets(){const N=256,D=new Uint8Array(N*N*4),per=f=>{const G=Array.from({length:f*f},()=>Math.random());return(x,y)=>{const i=Math.floor(x*f),j=Math.floor(y*f),u=x*f-i,v=y*f-j,a=u*u*(3-2*u),b=v*v*(3-2*v),g=(p,q)=>G[(q%f)*f+p%f];return lerp(lerp(g(i,j),g(i+1,j),a),lerp(g(i,j+1),g(i+1,j+1),a),b)}};
  const oc=fs=>{const o=fs.map(per);return(x,y)=>{let s=0,a=.5,t=0;for(const f of o){s+=f(x,y)*a;t+=a;a*=.55}return s/t}},r=oc([4,8,16,32,64]),g=oc([8,16,32,64,128]),b=oc([6,12,48]);
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=i/N,y=j/N,o=(j*N+i)*4,k=v=>clamp((v-.5)*1.7+.5,0,1)*255;D[o]=k(r(x,y));D[o+1]=k(g(x,y));D[o+2]=k(b(x,y));D[o+3]=Math.random()*255}
  NT=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,NT);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,N,N,0,gl.RGBA,gl.UNSIGNED_BYTE,D);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);const an=gl.getExtension('EXT_texture_filter_anisotropic');if(an)gl.texParameterf(gl.TEXTURE_2D,an.TEXTURE_MAX_ANISOTROPY_EXT,4);
  SHT=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,SHT);gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,SM,SM);for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  SHF=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,SHF);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,SHT,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  for(let i=0;i<2;i++){const t=CT[i]=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,10,10,0,gl.RGBA,gl.UNSIGNED_BYTE,null);for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)}
  LT=gl.createTexture();labels()}
/* letters across the top from the right, numbers down both sides */
function labels(){const c=document.createElement('canvas'),n=1024,u=n/12;c.width=c.height=n;const g=c.getContext('2d');g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.font=`700 ${u*.50}px "Varela Round",Arial,sans-serif`;for(let i=0;i<10;i++){g.fillText('אבגדהוזחטי'[9-i],(1.5+i)*u,.62*u);g.fillText(i+1,(11.42)*u,(1.5+i)*u);g.fillText(i+1,.58*u,(1.5+i)*u)}
  gl.bindTexture(gl.TEXTURE_2D,LT);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)}
const cells=(i,d)=>{gl.bindTexture(gl.TEXTURE_2D,CT[i]);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,10,10,gl.RGBA,gl.UNSIGNED_BYTE,d)};
function mirror(){const w=Math.max(2,cv.width>>1),h=Math.max(2,cv.height>>1);if(w===rw&&h===rh)return;rw=w;rh=h;if(RT){gl.deleteTexture(RT);gl.deleteRenderbuffer(RD);gl.deleteFramebuffer(RF)}RT=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,RT);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
  RD=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,RD);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h);RF=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,RF);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,RT,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,RD);gl.bindFramebuffer(gl.FRAMEBUFFER,null)}

/* ---- smoke, fire, spray. kind: 0 smoke or mist, 1 fire, 2 drops ---- */
let PF=[],PA=new Float32Array(1500*12),PV,PB;
function puffs(){PV=gl.createVertexArray();PB=gl.createBuffer();gl.bindVertexArray(PV);gl.bindBuffer(gl.ARRAY_BUFFER,PB);gl.bufferData(gl.ARRAY_BUFFER,PA.byteLength,gl.DYNAMIC_DRAW);for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,48,i*16);gl.vertexAttribDivisor(i,1)}gl.bindVertexArray(null)}
const puff=(x,y,z,vx,vy,vz,r,gr,life,c,a,o={})=>{if(PF.length<1480)PF.push({x,y,z,vx,vy,vz,r,gr,life,l:0,c,a,k:o.k||0,g:o.g||0,dr:o.dr??1.6,dl:o.dl||0,rot:rnd(7),vr:rnd(-.6,.6),s:Math.random()})};
function flow(dt){for(const p of PF){if(p.dl>0){p.dl-=dt;continue}p.l+=dt;const k=Math.exp(-p.dr*dt);p.vx=lerp(p.k?0:.16,p.vx,k);p.vy=p.vy*k-p.g*dt;p.vz=lerp(p.k?0:-.1,p.vz,k);p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.r+=p.gr*dt;p.gr*=1-dt*.9;p.rot+=p.vr*dt;if(p.k===2&&p.y<-.03&&p.vy<0)p.l=p.life}PF=PF.filter(p=>p.l<p.life)}

/* ---- frame ---- */
const SKY={sun:nrm([-.52,.62,.42]),sc:[3.15,2.62,1.95],zen:[.085,.23,.50],hor:[.72,.74,.76]};
const LOW={sun:nrm([-.62,.21,-.75]),sc:[4.0,2.15,1.0],zen:[.11,.19,.40],hor:[.98,.66,.44]};
const mixSky=t=>({sun:nrm(SKY.sun.map((v,i)=>lerp(v,LOW.sun[i],t))),sc:SKY.sc.map((v,i)=>lerp(v,LOW.sc[i],t)),zen:SKY.zen.map((v,i)=>lerp(v,LOW.zen[i],t)),hor:SKY.hor.map((v,i)=>lerp(v,LOW.hor[i],t))});
/* scene: {t, cam:{e,t,f,sx,sy}, focus:[x,z], R, low, grid, side:[a,b], items:[{g,m,tint,glow,burn}], foam:[[x,z,halfLength,angle]], rip:[[x,z,age,power]], lamps:[[x,y,z,power]]} */
function render(s){const K=mixSky(s.low||0),c=s.cam,A=cv.width/cv.height,th=Math.tan(c.f/2),V=view(c.e,c.t),VP=mul(persp(c.f,A,.12,900,c.sx,c.sy),V.m);mirror();
  const sd=K.sun,D=30,ce=[s.focus[0],0,s.focus[1]],lv=view(sd.map((v,i)=>v*D+ce[i]),ce),R=s.R||8;const LP=mul([1/R,0,0,0,0,1/R,0,0,0,0,-1/D,0,0,0,-1,1],lv.m);
  const wv=new Float32Array(WV.flat()),lp=new Float32Array(16),sh=new Float32Array(48),rp=new Float32Array(32);s.lamps.slice(0,4).forEach((l,i)=>lp.set(l,i*4));s.foam.slice(0,12).forEach((l,i)=>sh.set(l,i*4));s.rip.slice(-8).forEach((l,i)=>rp.set(l,i*4));
  const use=k=>{const {p,u}=S[k];gl.useProgram(p);const F=(n,...a)=>u[n]&&gl['uniform'+a.length+'f'](u[n],...a);F('uSun',...K.sun);F('uSC',...K.sc);F('uZen',...K.zen);F('uHor',...K.hor);F('uEye',...c.e);F('uT',s.t);F('uFg',(1-(s.low||0))*42);F('uExp',.62+(s.flash||0)*.25);if(u.uL)gl.uniform4fv(u.uL,lp);if(u.uWv)gl.uniform4fv(u.uWv,wv);if(u.uVP)gl.uniformMatrix4fv(u.uVP,false,VP);if(u.uLP)gl.uniformMatrix4fv(u.uLP,false,LP);['uN','uSh','uRf','uC0','uC1','uLb'].forEach((n,i)=>u[n]&&gl.uniform1i(u[n],i));F('uR',...V.r);F('uU',...V.u);F('uF',...V.f);return u};
  const draw=(u,full)=>{for(const q of s.items){gl.uniform4fv(u.uM,q.m);if(full){gl.uniform4f(u.uTint,...(q.tint||[1,1,1]),q.glow||0);gl.uniform4f(u.uBurn,q.burn||0,0,0,0)}gl.bindVertexArray(q.g.v);gl.drawArrays(gl.TRIANGLES,0,q.g.n)}};
  gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,NT);
  gl.bindFramebuffer(gl.FRAMEBUFFER,SHF);gl.viewport(0,0,SM,SM);gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.5,2);draw(use('depth'));gl.disable(gl.POLYGON_OFFSET_FILL);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,SHT);
  gl.bindFramebuffer(gl.FRAMEBUFFER,RF);gl.viewport(0,0,rw,rh);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);let u=use('solid');gl.uniform1f(u.uMir,-1);draw(u,true);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,cv.width,cv.height);gl.clear(gl.DEPTH_BUFFER_BIT);gl.uniform1f(u.uMir,1);draw(u,true);
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,RT);gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,CT[0]);gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,CT[1]);gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,LT);gl.activeTexture(gl.TEXTURE0);
  u=use('sea');gl.uniform2f(u.uRes,cv.width,cv.height);gl.uniform4fv(u.uShip,sh);gl.uniform4fv(u.uRp,rp);gl.uniform1f(u.uGrid,s.grid||0);gl.uniform2f(u.uSideA,...(s.side||[1,1]));gl.bindVertexArray(SEA.v);gl.drawElements(gl.TRIANGLES,SEA.n,gl.UNSIGNED_INT,0);
  u=use('sky');gl.uniform2f(u.uA,th*A,th);gl.uniform2f(u.uSf,c.sx,c.sy);gl.bindVertexArray(NV);gl.drawArrays(gl.TRIANGLES,0,3);
  if(PF.length){gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);const f=V.f,e=c.e;PF.forEach(p=>p.d=(p.x-e[0])*f[0]+(p.y-e[1])*f[1]+(p.z-e[2])*f[2]);PF.sort((a,b)=>a.d-b.d);let n=0;for(const p of PF){if(p.dl>0)continue;const k=p.l/p.life,a=p.a*Math.min(1,p.l*(p.k?16:7))*(1-k)*(p.k?1:1-k*.3);PA.set([p.x,p.y,p.z,p.r,p.k,p.rot,p.s,0,...p.c,a],n++*12)}
    use('puff');gl.bindVertexArray(PV);gl.bindBuffer(gl.ARRAY_BUFFER,PB);gl.bufferSubData(gl.ARRAY_BUFFER,0,PA,0,n*12);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n);gl.depthMask(true);gl.disable(gl.BLEND)}
  gl.bindVertexArray(null)}
