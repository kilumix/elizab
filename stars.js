/* ELIZA B. — объёмные 3D-звёзды.
   Силуэт звезды «надувается» в карту высот, затем каждый пиксель освещается как настоящий объём:
   ключевой и заполняющий свет, контровой свет, блики и отражение «студии». Спрайты рисуются один раз
   в <canvas>, дальше двигаются только transform/opacity (легко для телефона).

   Разметка:  <span class="sc" data-star="spark|gem|burst" data-tone="gold|pearl|rose|sage" style="left:..;top:..;--z:размер"></span>
   data-on="dark" — звезда лежит на тёмном фоне (свечение вместо тени).
   Цвета — таблица TONES: свой набор материалов для каждой темы сайта (beige / dark / white). */
(()=>{"use strict";
const N=224,PAD=.07;
/* формы: лепестки-суперэллипсы [полуширина, полувысота, вогнутость, поворот] */
const SHAPES={
 spark:[[.8,1,.62,0]],
 gem:[[.5,1,.9,0]],
 burst:[[.8,1,.54,0],[.56,.56,.54,Math.PI/4]]
};
/* материалы: c1 — цвет на свету, c2 — в тени (градиент по объёму), metal — металличность, gloss — глянец, sh — тень, glow — свечение (тёмная тема) */
const TONES={
 beige:{
  gold:{c1:"#FFE7AE",c2:"#B4741F",metal:.82,gloss:.92,sh:"84,58,20",sa:.38},
  pearl:{c1:"#FFFFFF",c2:"#E2D2B4",metal:.06,gloss:.72,amb:.52,sh:"84,64,32",sa:.34},
  rose:{c1:"#FFD8C5",c2:"#B45C42",metal:.62,gloss:.88,sh:"96,48,30",sa:.34},
  sage:{c1:"#E6EECB",c2:"#5F7440",metal:.56,gloss:.88,sh:"50,64,32",sa:.32}},
 dark:{
  gold:{c1:"#FFE7AE",c2:"#C0812A",metal:.85,gloss:.95,sh:"226,180,104",sa:.32,glow:1},
  pearl:{c1:"#FFFFFF",c2:"#D9CCB4",metal:.1,gloss:.8,amb:.42,sh:"244,234,214",sa:.24,glow:1},
  rose:{c1:"#FFD8C5",c2:"#BF6A50",metal:.68,gloss:.92,sh:"232,150,118",sa:.28,glow:1},
  sage:{c1:"#E6EECB",c2:"#71884D",metal:.62,gloss:.92,sh:"176,196,130",sa:.26,glow:1}},
 white:{
  gold:{c1:"#D2E3A6",c2:"#3E5424",metal:.8,gloss:.94,sh:"36,54,20",sa:.36},
  pearl:{c1:"#FFFFFF",c2:"#D5DDC4",metal:.06,gloss:.78,amb:.52,sh:"40,56,24",sa:.3},
  rose:{c1:"#FFE9B4",c2:"#B08A32",metal:.82,gloss:.92,sh:"80,64,20",sa:.32},
  sage:{c1:"#EAF2D6",c2:"#7B9259",metal:.5,gloss:.88,sh:"40,58,24",sa:.3}}
};
const POSE=[[12,-34,-7],[-8,34,7]]; /* крайние положения покачивания: rotateX, rotateY, rotateZ (как в CSS @keyframes s3) */

const lin=h=>{const n=parseInt(h.slice(1),16);return[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255].map(c=>c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4))};
const sm=(a,b,x)=>{x=(x-a)/(b-a);x=x<0?0:x>1?1:x;return x*x*(3-2*x)};
function blur(a,w,h,r,t,n){
 for(let pass=0;pass<(n||3);pass++){
  for(let y=0;y<h;y++){let s=0;const o=y*w;for(let x=-r;x<=r;x++)s+=a[o+(x<0?0:x)];
   for(let x=0;x<w;x++){t[o+x]=s/(2*r+1);const i=x+r+1,k=x-r;s+=a[o+(i>=w?w-1:i)]-a[o+(k<0?0:k)]}}
  for(let x=0;x<w;x++){let s=0;for(let y=-r;y<=r;y++)s+=t[(y<0?0:y)*w+x];
   for(let y=0;y<h;y++){a[y*w+x]=s/(2*r+1);const i=y+r+1,k=y-r;s+=t[(i>=h?h-1:i)*w+x]-t[(k<0?0:k)*w+x]}}
 }}
/* геометрия: силуэт «надувается» как мембрана (уравнение Пуассона, от грубой сетки к точной) → карта высот → нормали */
const geo={};
function shape(key){
 if(geo[key])return geo[key];
 const L=(SHAPES[key]||SHAPES.spark).map(([a,b,p,r])=>[a,b,p,Math.cos(r),Math.sin(r)]),sc=1/(1-PAD);
 const ins=(u,v)=>{for(const[a,b,p,c,s]of L){const x=u*c+v*s,y=v*c-u*s;if(Math.pow(Math.abs(x)/a,p)+Math.pow(Math.abs(y)/b,p)<1)return 1}return 0};
 const at=(i,j,n)=>ins(((i+.5)/n*2-1)*sc,(1-(j+.5)/n*2)*sc);
 let P=null;
 for(const[n,it]of[[N/4,220],[N/2,40],[N,26]]){
  const Q=new Float32Array(n*n),mk=new Uint8Array(n*n);
  for(let j=1;j<n-1;j++)for(let i=1;i<n-1;i++)mk[j*n+i]=at(i,j,n);
  if(P){const h=n/2;for(let j=0;j<n;j++)for(let i=0;i<n;i++)if(mk[j*n+i])Q[j*n+i]=4*P[(j>>1)*h+(i>>1)]}
  for(let k=0;k<it;k++)for(let j=1;j<n-1;j++)for(let i=1;i<n-1;i++){const o=j*n+i;if(mk[o])Q[o]+=1.6*((Q[o-1]+Q[o+1]+Q[o-n]+Q[o+n]+1)/4-Q[o])}
  P=Q}
 const h=P,t=new Float32Array(N*N),cov=new Float32Array(N*N);let hm=0;
 for(let i=0;i<N*N;i++){h[i]=1.9*Math.sqrt(Math.max(0,h[i]));if(h[i]>hm)hm=h[i]}
 for(let j=0;j<N;j++)for(let i=0;i<N;i++)cov[j*N+i]=at(i,j,N);
 /* сглаживание края: уточняем покрытие только у границы (4×4 пробы) */
 const c0=cov.slice();
 for(let j=1;j<N-1;j++)for(let i=1;i<N-1;i++){const o=j*N+i,c=c0[o];
  if(c0[o-1]!==c||c0[o+1]!==c||c0[o-N]!==c||c0[o+N]!==c||c0[o-N-1]!==c||c0[o+N+1]!==c||c0[o-N+1]!==c||c0[o+N-1]!==c){let s=0;
   for(let b=0;b<4;b++)for(let a=0;a<4;a++)s+=ins(((i+(a+.5)/4)/N*2-1)*sc,(1-(j+(b+.5)/4)/N*2)*sc);cov[o]=s/16}}
 blur(h,N,N,1,t,2);
 const nx=new Float32Array(N*N),ny=new Float32Array(N*N),nz=new Float32Array(N*N),hn=new Float32Array(N*N);
 for(let j=1;j<N-1;j++)for(let i=1;i<N-1;i++){const o=j*N+i,gx=(h[o+1]-h[o-1])/2,gy=(h[o+N]-h[o-N])/2,l=1/Math.sqrt(gx*gx+gy*gy+1);nx[o]=-gx*l;ny[o]=gy*l;nz[o]=l;hn[o]=h[o]/hm}
 return geo[key]={cov,hn,nx,ny,nz};
}
const nrm=(x,y,z)=>{const l=1/Math.hypot(x,y,z);return[x*l,y*l,z*l]};
const L1=nrm(-.5,.72,.6),L2=nrm(.8,-.05,.5),L3=nrm(.55,-.75,-.12),B1=nrm(-.42,.78,.46),B2=nrm(.86,.2,.46),H1=nrm(L1[0],L1[1],L1[2]+1);
/* пиксели лицевой стороны для позы [rx,ry,rz] (градусы) → Uint8ClampedArray RGBA, N×N */
function face(key,m,pose,side){
 const g=shape(key),out=new Uint8ClampedArray(N*N*4),c1=lin(m.c1),c2=lin(m.c2),mt=m.metal,gl=m.gloss,amb=m.amb||.26;
 const D=Math.PI/180,ax=pose[0]*D,ay=pose[1]*D,az=pose[2]*D,cx=Math.cos(ax),sx=Math.sin(ax),cy=Math.cos(ay),sy=Math.sin(ay),cz=Math.cos(az),sz=Math.sin(az);
 const shn=24+gl*gl*170;
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){const o=j*N+i,cv=g.cov[o];if(!cv)continue;
  /* нормаль: в координаты CSS (y вниз), поворот Rx·Ry·Rz, обратно */
  let x=g.nx[o],y=-g.ny[o],z=g.nz[o];if(z===0)z=1;
  let x1=x*cz-y*sz,y1=x*sz+y*cz;x=x1;y=y1;
  x1=x*cy+z*sy;let z1=-x*sy+z*cy;x=x1;z=z1;
  y1=y*cx-z*sx;z1=y*sx+z*cx;y=-y1;z=z1;
  if(z<.05){z=.05;const l=1/Math.hypot(x,y,z);x*=l;y*=l;z*=l}
  const u=(i+.5)/N*2-1,v=1-(j+.5)/N*2;
  const gr=sm(0,1,.5+.5*(-u*.45+v*.8)),wr=Math.pow(Math.max(0,(x*L1[0]+y*L1[1]+z*L1[2])*.5+.5),1.9);
  const ao=.7+.3*sm(0,.55,g.hn[o]);
  const dif=(amb+.95*wr+.2*Math.max(0,x*L2[0]+y*L2[1]+z*L2[2])+.3*Math.max(0,-y))*ao;
  const rx=2*z*x,ry=2*z*y,rz=2*z*z-1;
  const sky=sm(-.35,.6,ry),hz=Math.exp(-Math.pow((ry+.12)/.16,2));
  const E=(.2+.9*sky)*(1-.22*hz)+2.8*sm(.72,.93,rx*B1[0]+ry*B1[1]+rz*B1[2])*gl+1.1*sm(.84,.95,rx*B2[0]+ry*B2[1]+rz*B2[2])*gl+.3*sm(.1,-.7,ry);
  const fr=.05+.95*Math.pow(1-z,5),sp=Math.pow(Math.max(0,x*H1[0]+y*H1[1]+z*H1[2]),shn)*(.35+1.6*gl),rim=Math.pow(Math.max(0,x*L3[0]+y*L3[1]+z*L3[2]),2.2)*.6;
  const p=o*4;
  let q0=0,q1=0,q2=0;
  for(let k=0;k<3;k++){const al=c2[k]+(c1[k]-c2[k])*gr;
   let c=side?al*(.1+.2*al)*(.55+.6*wr):al*dif*(1-mt*.72)+(al*mt+(1-mt)*fr*.9)*E*(.55+.45*ao)+sp*(.55+.45*al)+rim*(.5*al+.25);
   c*=1.25;c=c*(1+c/7)/(1+c);if(k===0)q0=c;else if(k===1)q1=c;else q2=c}
  const lu=.3*q0+.59*q1+.11*q2;
  for(let k=0;k<3;k++){let c=lu+((k===0?q0:k===1?q1:q2)-lu)*1.14;c=c<0?0:c>1?1:c;
   out[p+k]=(c<=.0031308?c*12.92:1.055*Math.pow(c,1/2.4)-.055)*255}
  out[p+3]=cv*255}
 return out;
}
/* мягкая тень/свечение: размытый силуэт, холст в 1.6 раза шире звезды */
const SN=96,SK=1.6;
function shadow(key,m){
 const g=shape(key),a=new Float32Array(SN*SN),t=new Float32Array(SN*SN),out=new Uint8ClampedArray(SN*SN*4),c=m.sh.split(",");
 for(let j=0;j<SN;j++)for(let i=0;i<SN;i++){const u=((i+.5)/SN-.5)*SK+.5,v=((j+.5)/SN-.5)*SK+.5;
  if(u>0&&u<1&&v>0&&v<1)a[j*SN+i]=g.cov[Math.floor(v*N)*N+Math.floor(u*N)]}
 blur(a,SN,SN,m.glow?7:5,t);
 for(let i=0;i<SN*SN;i++){out[i*4]=c[0];out[i*4+1]=c[1];out[i*4+2]=c[2];out[i*4+3]=Math.min(1,a[i]*(m.glow?1.25:1.1))*m.sa*255}
 return out;
}
if(typeof document==="undefined"){globalThis.EBStars={N,SN,SHAPES,TONES,POSE,face,shadow};return}

/* ---------- страница ---------- */
const root=document.documentElement,els=[...document.querySelectorAll("[data-star]")];
if(!els.length)return;
const LN=N/2,theme=()=>TONES[root.dataset.theme]?root.dataset.theme:"beige";
const mk=(n,cls,k)=>{const c=document.createElement("canvas");c.width=c.height=n;c.className=cls;if(k!==undefined)c.style.setProperty("--k",k);return c};
const put=(c,px,n)=>c.getContext("2d").putImageData(new ImageData(px,n,n),0,0);
const idle=()=>new Promise(r=>setTimeout(r,12));
const cache=new Map();
/* спрайты одной звезды: две освещённые позы (между ними плавный переход — свет «перетекает» при повороте), торец и тень */
function sprite(key,tone,th){
 const id=th+"|"+key+"|"+tone;if(cache.has(id))return cache.get(id);
 const m=TONES[th][tone]||TONES[th].gold,p=(async()=>{
  const a=face(key,m,POSE[0]);await idle();
  const b=face(key,m,POSE[1]);await idle();
  const s=mk(N,"");put(s,face(key,m,[0,0,0],1),N);
  return{a,b,s,h:shadow(key,m),glow:!!m.glow}})();
 cache.set(id,p);return p;
}
els.forEach(el=>{
 el.setAttribute("aria-hidden","true");
 const w=el.getBoundingClientRect().width||80,n=Math.max(3,Math.min(8,Math.round(w*.11/1.5))),s3=document.createElement("span"),fl=document.createElement("span");
 el.style.setProperty("--n",n);el.textContent="";
 s3.className="s3";fl.className="s-fl";
 for(let k=0;k<n;k++)s3.append(mk(LN,"s-l",k));
 s3.append(mk(N,"s-a"),mk(N,"s-b"));fl.append(s3);el.append(mk(SN,"s-sh"),fl);
});
let job=0;
async function paint(){
 const th=theme(),my=++job;
 for(const el of els){
  if(!el.offsetWidth)continue; /* скрытые на телефоне звёзды не рисуем */
  const s=await sprite(el.dataset.star||"spark",el.dataset.tone||"gold",el.dataset.on||th);if(my!==job)return;
  put(el.querySelector(".s-a"),s.a,N);put(el.querySelector(".s-b"),s.b,N);put(el.querySelector(".s-sh"),s.h,SN);
  el.querySelectorAll(".s-l").forEach(c=>{const x=c.getContext("2d");x.clearRect(0,0,LN,LN);x.drawImage(s.s,0,0,LN,LN)});
  el.classList.toggle("glow",s.glow);el.classList.add("on");
 }
}
paint();
new MutationObserver(paint).observe(root,{attributes:true,attributeFilter:["data-theme"]});
let rz=0;addEventListener("resize",()=>{clearTimeout(rz);rz=setTimeout(()=>{if(els.some(el=>el.offsetWidth&&!el.classList.contains("on")))paint()},250)});
/* звёзды вне экрана не анимируются */
if("IntersectionObserver"in window){const io=new IntersectionObserver(es=>es.forEach(e=>e.target.classList.toggle("off",!e.isIntersecting)),{rootMargin:"120px"});els.forEach(el=>io.observe(el))}
})();
