"use strict";
// Ekip uyumu: video tarayıcıda işlenir, hiçbir şey saklanmaz ya da gönderilmez. Metinler L(Türkçe, İngilizce).
const EN=document.documentElement.lang==="en",L=(tr,en)=>EN?en:tr;
const $=id=>document.getElementById(id),mk=(w,h)=>{const c=document.createElement("canvas");c.width=w;c.height=h;return c};
const view=$("view"),vx=view.getContext("2d"),lanes=$("lanes"),lx=lanes.getContext("2d");
const COL=["#ffd447","#FF7A33","#6FE0F5","#B9F27C","#FF9BC2","#C7B2FF","#FFFFFF","#F5E1A4"];
let src=null,cur=0,A=0,B=0,zones={},active=null,drag=null,marks=[],result=null,busy=false,playing=false,token=0;
const N=()=>+$("count").value,name=i=>($("n"+i)?.value.trim())||seat(i),seat=i=>EN?"Seat "+num(i):num(i)+" numara",num=i=>N()-i;
let custom="";
const ids=()=>Array.from({length:N()},(_,i)=>i);
function hint(){if(!src)return L("Bir ekip videosu açın veya aracı deneme sahnesiyle tanıyın.","Open a crew video, or try the tool with the sample scene.");if(busy)return L("Ölçülüyor. Bu sekme açık kalsın.","Measuring. Keep this tab open.");
 if(active==="f")return L("Ekibin yandan ve büyük göründüğü bir kareye gelin. Sonra ilk sporcudan son sporcuya kadar bütün ekibi, baştan tekneye, bir kutuyla çevreleyin.","Go to a frame where the crew is large and side-on. Then drag one box around the whole crew, from the first rower to the last and from heads to hull.");
 return marks.length?L("İşaretler hazır. Sonuç aşağıda.","Marks are ready. The result is below."):L("“Otomatik işaretle” düğmesine basın.","Press “Mark automatically”.")}
const say=t=>{custom=t||"";$("msg").textContent=custom||hint()};
const capFps=()=>Math.max(10,Math.min(480,+$("fps").value||60));

/* ---------- Kare kaynakları ---------- */
const once=(el,ev,ms=8000)=>new Promise((ok,no)=>{const t=setTimeout(()=>{end();no(Error("timeout"))},ms),f=()=>{end();ok()},g=()=>{end();no(Error("unreadable"))},end=()=>{clearTimeout(t);el.removeEventListener(ev,f);el.removeEventListener("error",g)};el.addEventListener(ev,f);el.addEventListener("error",g)});
async function videoSource(file){
 const v=document.createElement("video");v.muted=true;v.playsInline=true;v.preload="auto";const url=URL.createObjectURL(file);
 try{const p=once(v,"loadeddata",20000);v.src=url;await p;
  if(!isFinite(v.duration)){const q=once(v,"seeked");v.currentTime=1e7;await q}
  const dur=isFinite(v.duration)?v.duration:v.currentTime;
  let fps=30;
  if(v.requestVideoFrameCallback){const q=once(v,"seeked");v.currentTime=0.001;await q;const t=[];await new Promise(ok=>{const stop=setTimeout(ok,2500);const f=(_,m)=>{t.push([m.mediaTime,m.presentedFrames]);if(t.length<45)v.requestVideoFrameCallback(f);else{clearTimeout(stop);ok()}};v.requestVideoFrameCallback(f);v.play().catch(ok)});v.pause();
   if(t.length>8){const d=t.slice(1).map((a,i)=>(a[0]-t[i][0])/Math.max(1,a[1]-t[i][1])).filter(x=>x>.001).sort((a,b)=>a-b);if(d.length)fps=1/d[d.length>>1]}}
  fps=[24,25,30,48,50,60,100,120,240].find(x=>Math.abs(x-fps)<x*.03)||Math.max(10,Math.round(fps));
  let at=-1;
  return{n:Math.max(1,Math.floor(dur*fps)),fps,w:v.videoWidth,h:v.videoHeight,close(){v.removeAttribute("src");URL.revokeObjectURL(url)},
   async draw(g,f,w,h){const t=Math.min(dur-.0005,(f+.5)/fps);if(at!==f){const q=once(v,"seeked");v.currentTime=t;await q;at=f}g.drawImage(v,0,0,w,h)},
   // Kareleri tek geçişte, yavaş oynatarak sırayla verir. Atlanan kareyi tüketen taraf tamamlar.
   async*walk(g,a,b,w,h){
    await this.draw(g,a,w,h);yield[a,g.getImageData(0,0,w,h).data];let last=a;
    if(v.requestVideoFrameCallback){const q=[];let skip=0,wake=()=>{},live=true,end=false,seen=performance.now();const done=()=>{end=true;wake()};v.addEventListener("ended",done);
     const f=(_,m)=>{if(!live)return;seen=performance.now();const k=Math.round(m.mediaTime*fps);if(k>last&&k<=b){skip=skip*.9+(k-last-1);if(skip>1.2&&v.playbackRate>.12){v.playbackRate=Math.max(.1,v.playbackRate*.7);skip=0}last=k;g.drawImage(v,0,0,w,h);q.push([k,g.getImageData(0,0,w,h).data])}if(k>=b)end=true;else{if(q.length>40)v.pause();v.requestVideoFrameCallback(f)}wake()};
     at=-1;v.playbackRate=Math.max(.0625,Math.min(.6,20/fps));v.requestVideoFrameCallback(f);
     try{await v.play();while(true){if(q.length){yield q.shift();continue}if(end)break;if(v.paused&&!v.ended){seen=performance.now();await v.play()}await new Promise(ok=>{wake=ok;setTimeout(ok,300)});if(!q.length&&performance.now()-seen>3000)break}}
     finally{live=false;v.pause();v.playbackRate=1;v.removeEventListener("ended",done)}}
    for(let k=last+1;k<=b;k++){await this.draw(g,k,w,h);yield[k,g.getImageData(0,0,w,h).data]}}}
 }catch(e){URL.revokeObjectURL(url);throw e}
}
// Gecikmeleri bilinen yapay sahne: ölçümün doğruluğunu sınamak için.
const TRUE_LAG=[0,20,60,-15];
function scene(g,t,W,H,lag=TRUE_LAG,rate=36){
 const s=W/960,hash=i=>{const v=Math.sin(i*91.7)*43758.5;return v-Math.floor(v)};
 g.save();g.scale(s,s);g.fillStyle="#BFD9DD";g.fillRect(0,0,960,190);g.fillStyle="#4F7F62";for(let i=0;i<30;i++){const x=((i*71-t*140)%1300+1300)%1300-120;g.beginPath();g.arc(x,185,30+hash(i)*34,Math.PI,0);g.fill()}
 g.fillStyle="#2E7488";g.fillRect(0,185,960,355);g.fillStyle="#6CA6B5";for(let i=0;i<150;i++){const x=((hash(i)*1100-t*(150+hash(i+9)*60))%1100+1100)%1100-70;g.fillRect(x,205+hash(i+300)*330,14+hash(i+50)*44,2.5)}
 const bx=Math.sin(t*1.1)*16,by=Math.sin(t*2.3)*4;g.translate(bx,by);
 g.fillStyle="#F4F6F2";g.beginPath();g.moveTo(40,352);g.lineTo(920,346);g.lineTo(880,372);g.lineTo(90,374);g.fill();
 g.fillStyle="#C22F2F";g.fillRect(812,350,30,16);g.fillStyle="#08283b";g.fillRect(822,350,8,16);g.fillRect(812,356,30,4);
 for(let a=0;a<lag.length;a++){
  const x=700-a*165,ph=(((t-lag[a]/1000)*rate/60)%1+1)%1,p=ph<.4?.5-.5*Math.cos(ph/.4*Math.PI):.5+.5*Math.cos((ph-.4)/.6*Math.PI),lean=-.48+p*.8;
  const sx=x-Math.sin(lean)*86+p*-10,sy=338-Math.cos(lean)*86,hx=sx+(1-p)*62-4,hy=sy+34;
  g.lineCap="round";g.strokeStyle="#22313A";g.lineWidth=17;g.beginPath();g.moveTo(x,340);g.lineTo(x+48,318-(1-p)*24);g.lineTo(x+88,345);g.stroke();
  g.strokeStyle=["#E9B320","#D9542B","#3FA9C9","#7DB348"][a%4];g.lineWidth=32;g.beginPath();g.moveTo(x-p*10,330);g.lineTo(sx,sy);g.stroke();
  g.strokeStyle="#D9A07A";g.lineWidth=11;g.beginPath();g.moveTo(sx,sy+4);g.lineTo(hx,hy);g.stroke();g.fillStyle="#D9A07A";g.beginPath();g.arc(sx+3,sy-30,15,0,7);g.fill();
  const inn=ph<.4,ox=x+42+(p-.5)*-150*-1;g.strokeStyle="#EDEDE6";g.lineWidth=5;g.beginPath();g.moveTo(hx,hy);g.lineTo(ox,inn?418:392);g.stroke();g.fillStyle="#FFF";g.fillRect(ox-9,(inn?418:392)-6,18,12);
 }g.restore()}
function demoSource(){return{n:600,fps:60,w:960,h:540,demo:true,close(){},async draw(g,f,w,h){scene(g,f/60,w,h)}}}

/* ---------- Ölçüm ---------- */
const mean=a=>a.reduce((s,x)=>s+x,0)/(a.length||1),sd=a=>{const m=mean(a);return Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/Math.max(1,a.length-1))};
const smooth=(a,r)=>a.map((_,i)=>mean(a.slice(Math.max(0,i-r),i+r+1)));
function corr(a,b,lag,i0=0,i1=a.length){let n=0,sa=0,sb=0,aa=0,bb=0,ab=0;for(let i=i0;i<i1;i++){const j=i+lag;if(j<0||j>=b.length)continue;const x=a[i],y=b[j];n++;sa+=x;sb+=y;aa+=x*x;bb+=y*y;ab+=x*y}if(n<8)return-1;const d=Math.sqrt((aa-sa*sa/n)*(bb-sb*sb/n));return d>1e-9?(ab-sa*sb/n)/d:0}
function peak(a,b,max,i0,i1){let best=-2,k=0;for(let l=-max;l<=max;l++){const c=corr(a,b,l,i0,i1);if(c>best){best=c;k=l}}
 const y0=corr(a,b,k-1,i0,i1),y2=corr(a,b,k+1,i0,i1),d=y0-2*best+y2;return{lag:k+(Math.abs(k)<max&&d<-1e-9?Math.max(-.5,Math.min(.5,(y0-y2)/(2*d))):0),c:best,edge:Math.abs(k)>=max}}
function period(a,fps){const lo=Math.max(4,Math.round(fps*60/150)),hi=Math.min(Math.floor(a.length/2),Math.round(fps*60/14));const c=[];for(let l=lo;l<=hi;l++)c.push(corr(a,a,l));
 const top=Math.max(...c);for(let i=1;i<c.length-1;i++)if(c[i]>=top*.88&&c[i]>=c[i-1]&&c[i]>=c[i+1])return{p:lo+i,c:c[i]};return{p:0,c:0}}
// Bölgedeki ortalama hareket (Lucas-Kanade). Önce tekneye göre sabitlenir.
function flow(p,q,w,h,z,dx,dy,px,py){let xx=0,yy=0,xy=0,xt=0,yt=0;const X0=Math.round(z.x),Y0=Math.round(z.y),X1=Math.round(z.x+z.w),Y1=Math.round(z.y+z.h);
 for(let y=Y0;y<Y1;y++)for(let x=X0;x<X1;x++){const ax=x+px,ay=y+py,bx=x+dx,by=y+dy;if(ax<1||ay<1||ax>=w-1||ay>=h-1||bx<1||by<1||bx>=w-1||by>=h-1)continue;
  const i=ay*w+ax,j=by*w+bx,gx=(p[i+1]-p[i-1]+q[j+1]-q[j-1])/4,gy=(p[i+w]-p[i-w]+q[j+w]-q[j-w])/4,t=q[j]-p[i];xx+=gx*gx;yy+=gy*gy;xy+=gx*gy;xt+=gx*t;yt+=gy*t}
 xx+=50;yy+=50;const d=xx*yy-xy*xy;return[(-xt*yy+yt*xy)/d,(-yt*xx+xt*xy)/d]}
// İki kare arasında bir bölgenin kayması: kaba arama, sonra ince hesap.
function shift(p,q,w,h,z,ix,iy,rx,ry){let best=1e18,bx=ix,by=iy;const st=Math.max(1,Math.floor(Math.sqrt(z.w*z.h/700))),X0=Math.round(z.x),Y0=Math.round(z.y),X1=Math.round(z.x+z.w),Y1=Math.round(z.y+z.h);
 for(let dy=iy-ry;dy<=iy+ry;dy++)for(let dx=ix-rx;dx<=ix+rx;dx++){let s=0,n=0;for(let y=Y0;y<Y1;y+=st)for(let x=X0;x<X1;x+=st){const X=x+dx,Y=y+dy;if(x<0||y<0||x>=w||y>=h||X<0||Y<0||X>=w||Y>=h)continue;s+=Math.abs(p[y*w+x]-q[Y*w+X]);n++}if(n&&s/n<best){best=s/n;bx=dx;by=dy}}
 const u=flow(p,q,w,h,z,bx,by,0,0),c=v=>Math.max(-1.5,Math.min(1.5,v));return[bx+c(u[0]),by+c(u[1])]}
// Ekibi izler; her sporcunun, teknenin ve arka plandaki kıyının yatay hızını çıkarır.
async function watch(s,a,b,box,n,onP){
 const w=Math.min(960,s.w<640?s.w:960),h=Math.round(w*s.h/s.w),cv=mk(w,h),g=cv.getContext("2d",{willReadFrequently:true});
 const read=async f=>{await s.draw(g,f,w,h);const d=g.getImageData(0,0,w,h).data,o=new Float32Array(w*h);for(let i=0;i<o.length;i++)o[i]=d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11;return o};
 const B0={x:box.x*w,y:box.y*h,w:box.w*w,h:box.h*h},st=Math.max(1,Math.floor(Math.sqrt(B0.w*B0.h/900))),tp=[];let p=await read(a),ox=0,oy=0,vb=[0,0],vc=[0,0];
 for(let y=0;y<B0.h*1.15;y+=st)for(let x=0;x<B0.w;x+=st){const X=Math.round(B0.x+x),Y=Math.round(B0.y+y);if(X<w&&Y<h)tp.push([x|0,y|0,p[Y*w+X]])}
 const body=Array.from({length:n},()=>[0]),hull=[0],shore=[0],off=[[0,0]];
 for(let f=a+1;f<=b;f++){const q=await read(f),tm=mean(tp.map(t=>t[2])),ts=Math.max(1,sd(tp.map(t=>t[2])));let best=-2,nx=ox,ny=oy;
  for(let dy=-5;dy<=5;dy++)for(let dx=-12;dx<=12;dx++){const X=Math.round(B0.x+ox+vc[0]+dx),Y=Math.round(B0.y+oy+vc[1]+dy);let sm=0,sq=0,sx=0,c=0;for(const t of tp){const xx=X+t[0],yy=Y+t[1];if(xx<0||yy<0||xx>=w||yy>=h)continue;const v=q[yy*w+xx];sm+=v;sq+=v*v;sx+=v*t[2];c++}if(c<tp.length*.8)continue;const m=sm/c,k=(sx/c-m*tm)/(Math.sqrt(Math.max(1e-6,sq/c-m*m))*ts);if(k>best){best=k;nx=X-B0.x;ny=Y-B0.y}}
  if(best<.55)break;const dx=nx-ox,dy=ny-oy;vc=[.6*vc[0]+.4*dx,.6*vc[1]+.4*dy];
  const x0=B0.x+ox,y0=B0.y+oy,sy=Math.max(2,y0-B0.h*1.6),sx=Math.max(2,x0-B0.w*.15);
  vb=shift(p,q,w,h,{x:sx,y:sy,w:Math.min(w-3-sx,B0.w*1.3),h:Math.max(4,y0-B0.h*.15-sy)},Math.round(vb[0]),Math.round(vb[1]),9,4);shore.push(vb[0]);
  hull.push(shift(p,q,w,h,{x:Math.max(2,x0-B0.w*.1),y:y0+B0.h*.92,w:B0.w*1.2,h:B0.h*.28},Math.round(dx),Math.round(dy),6,2)[0]);
  for(let i=0;i<n;i++)body[i].push(shift(p,q,w,h,{x:x0+i*B0.w/n,y:y0,w:B0.w/n,h:B0.h},Math.round(dx),Math.round(dy),8,2)[0]);
  ox=nx;oy=ny;off.push([ox/w,oy/h]);if(best>.6)for(const t of tp){const xx=Math.round(B0.x+ox)+t[0],yy=Math.round(B0.y+oy)+t[1];if(xx>=0&&yy>=0&&xx<w&&yy<h)t[2]+=.12*(q[yy*w+xx]-t[2])}
  p=q;if((f-a)%5===0){onP&&onP((f-a)/(b-a));await new Promise(r=>setTimeout(r))}}
 return{body,hull,shore,off}}
// Hız sinyallerinden, her kürekte gövdenin kıça en çok uzandığı anları bulur.
function turns(V,fps,P){const L=V[0].length,r=Math.round(P/2),R=Math.round(P*.4);return V.map(v=>{const l=smooth(smooth(v,r),Math.round(r/2));let a=0;const e=smooth(v.map((x,k)=>x-l[k]),Math.max(1,Math.round(fps/30))).map(x=>a+=x),o=[];
 for(let k=3;k<L-3;k++){let ok=k-R*.5>0&&k+R*.5<L;for(let j=Math.max(0,k-R);ok&&j<=Math.min(L-1,k+R);j++)if(e[j]>e[k])ok=false;if(ok)o.push(k)}return{e,o}})}
function catches(m,fps,side){const rel=m.body.map(b=>b.map((v,k)=>v-m.hull[k])),abs=m.body.map(b=>b.map((v,k)=>v-m.shore[k])),wide=Math.round(fps*1.25),av=rel[0].map((_,k)=>mean(rel.map(r=>r[k]))),l=smooth(av,wide),P=period(smooth(av.map((v,k)=>v-l[k]),Math.max(1,Math.round(fps/30))),fps);
 if(!P.p||P.c<.4)return null;
 // Yön: çekiş, geri dönüşten kısa sürer. Hamlacının tarafı buradan anlaşılır.
 const drive=s=>{const up=turns([av.map(v=>v*s)],fps,P.p)[0].o,dn=turns([av.map(v=>-v*s)],fps,P.p)[0].o,d=up.map(u=>dn.find(x=>x>u)-u).filter(x=>x>0&&x<P.p);return d.length?median(d)/P.p:.5};
 const ratio=drive(1),s=side||(ratio<=.5?1:-1),order=a=>s>0?a.slice().reverse():a,sg=a=>order(a).map(v=>v.map(x=>x*s)),R=turns(sg(rel),fps,P.p),Q=turns(sg(abs),fps,P.p),gap=[];
 // Suya giriş, tekneye göre dönüş ile kıyıya göre dönüşün ortasına düşer. Kayma bütün ekipte aynıdır, sporcular arası farkı değiştirmez.
 R.forEach((r,i)=>r.o.forEach(k=>{const q=Q[i].o.find(x=>x>=k&&x-k<P.p*.35);if(q!==undefined)gap.push(q-k)}));const add=gap.length?Math.round(median(gap)/2):0;
 // Tekne dönünce veya görüntü bozulunca işaretler dağılır: yalnızca bütün ekibin tutarlı olduğu en uzun kürek dizisini tut.
 const ref=R[0].o,near=R.map(r=>ref.map(k=>r.o.reduce((b,v)=>Math.abs(v-k)<Math.abs(b-k)?v:b,1e9)-k)),mid=near.map(a=>{const u=a.filter(v=>Math.abs(v)<P.p*.35);return u.length?median(u):1e9}),good=ref.map((k,j)=>near.every((a,i)=>Math.abs(a[j]-mid[i])<=P.p*.07));let a0=0,a1=0;
 for(let i=0;i<ref.length;i++){if(!good[i])continue;let j=i;while(j+1<ref.length&&good[j+1]&&Math.abs(ref[j+1]-ref[j]-P.p)<P.p*.2)j++;if(j+1-i>a1-a0){a0=i;a1=j+1}i=j}
 return{all:ref.length,at:near.map(a=>ref.slice(a0,a1).map((k,j)=>k+a[a0+j]+add)),P:P.p,c:P.c,side:s,ratio,add}}

/* ---------- Elle işaretler ---------- */
const strokes=(i,kind="in")=>marks.filter(m=>m.i===i&&m.kind===kind).map(m=>m.f).sort((a,b)=>a-b),median=a=>a.slice().sort((x,y)=>x-y)[a.length>>1];
function gapOf(){for(const kind of["in","out"])for(const i of ids()){const s=strokes(i,kind);if(s.length>1)return median(s.slice(1).map((v,k)=>v-s[k]))}return 0}
function manual(kind){const f=capFps(),ref=strokes(0,kind),lim=(ref.length>1?median(ref.slice(1).map((v,k)=>v-ref[k])):gapOf()||f)*.45;
 return ids().map(i=>{if(!i)return null;const o=strokes(i,kind),each=ref.map(r=>{if(!o.length)return null;const k=o.reduce((b,v)=>Math.abs(v-r)<Math.abs(b-r)?v:b);return Math.abs(k-r)<=lim?(k-r)/f*1000:null}),d=each.filter(v=>v!==null);
  return d.length?{ms:mean(d),n:d.length,sd:sd(d),each}:null})}

/* ---------- Ekran ---------- */
const LEVEL=[1,1.5,2,3,4,6];let zi=0,path=[],buf=mk(960,540),rendering=null,kindSel="in";
const Z=()=>LEVEL[zi];
// Görünüm merkezi: kullanıcının sürüklediği kareler arasında ara değer alır.
function centre(f){if(!path.length)return[.5,.5];let b=path.findIndex(p=>p.f>=f);if(b<0)return path[path.length-1].c;if(!b)return path[0].c;const p=path[b-1],q=path[b],t=(f-p.f)/(q.f-p.f);return[p.c[0]+(q.c[0]-p.c[0])*t,p.c[1]+(q.c[1]-p.c[1])*t]}
function corner(){const c=centre(cur),m=1-1/Z();return c.map(v=>Math.max(0,Math.min(m,v-.5/Z())))}
function paint(){if(!src)return;const[o,q]=corner(),z=Z(),W=view.width,H=view.height;vx.imageSmoothingQuality="high";vx.drawImage(buf,o*buf.width,q*buf.height,buf.width/z,buf.height/z,0,0,W,H);if(zones.f){const f=zones.f;vx.strokeStyle="#ffd447";vx.lineWidth=4;vx.strokeRect((f.x-o)*W*z,(f.y-q)*H*z,f.w*W*z,f.h*H*z)}
 const here=marks.filter(m=>m.f===cur);if(here.length){vx.font="600 22px 'Sofia Sans','Segoe UI',sans-serif";vx.textBaseline="top";const t=here.map(m=>name(m.i)+(m.kind==="in"?L(" giriş"," entry"):L(" çıkış"," exit"))).join(", ");vx.fillStyle="#08283b";vx.fillRect(12,12,vx.measureText(t).width+20,34);vx.fillStyle="#ffd447";vx.fillText(t,22,18)}}
async function show(f){if(!src)return;cur=Math.max(0,Math.min(src.n-1,Math.round(f)));$("seek").value=cur;$("clock").textContent=L("Kare ","Frame ")+cur+", "+(cur/capFps()).toFixed(2)+L(" sn"," s");drawLanes();if(busy)return paint();
 if(!rendering)rendering=(async()=>{let k;do{k=cur;try{await src.draw(buf.getContext("2d"),k,buf.width,buf.height)}catch{}}while(k!==cur)})().finally(()=>{rendering=null;paint()});return rendering}
function drawLanes(){const n=N(),rh=46,W=960,H=n*rh+30;if(lanes.height!==H)lanes.height=H;lx.fillStyle="#084c5f";lx.fillRect(0,0,W,H);const a=A,b=Math.max(A+1,B),X=f=>120+(f-a)/(b-a)*(W-135);
 lx.font="600 15px 'Sofia Sans','Segoe UI',sans-serif";lx.textBaseline="middle";
 for(let i=0;i<n;i++){const y=i*rh+rh/2+4;lx.fillStyle="#fff";let t=name(i);while(lx.measureText(t).width>102)t=t.slice(0,-1);lx.fillText(t,10,y);
  if(i){for(let k=0;k<64;k++){lx.fillStyle=k%8===0?"#ffd447":"#7FB0BC";lx.beginPath();lx.arc(120+k*13,i*rh+4,k%8===0?2.6:1.6,0,7);lx.fill()}}
  for(const m of marks)if(m.i===i&&m.f>=a&&m.f<=b){const x=X(m.f);lx.strokeStyle="#fff";lx.lineWidth=3;lx.beginPath();lx.moveTo(x,y-18);lx.lineTo(x,y+18);lx.stroke();lx.fillStyle="#fff";lx.beginPath();if(m.kind==="in"){lx.moveTo(x-6,y+10);lx.lineTo(x+6,y+10);lx.lineTo(x,y+19)}else{lx.moveTo(x-6,y-10);lx.lineTo(x+6,y-10);lx.lineTo(x,y-19)}lx.fill()}}
 lx.fillStyle="#fff";lx.fillText(((b-a)/capFps()).toFixed(1)+L(" sn"," s"),W-60,H-12);if(cur>=a&&cur<=b){lx.fillStyle="#FF7A33";lx.fillRect(X(cur)-1,0,2,H)}}
const fmt=ms=>Math.abs(ms)<.5?L("aynı anda","together"):Math.round(Math.abs(ms))+" ms "+(ms>0?L("geç","late"):L("erken","early"));
const line=(tb,cells,tag="td")=>{const tr=document.createElement("tr");for(const[t,c]of cells){const d=document.createElement(tag);d.textContent=t;if(c)d.className=c;tr.append(d)}tb.append(tr)};
function report(){const mi=manual("in"),mo=manual("out"),any=mi.some(Boolean)||mo.some(Boolean),au=marks.some(m=>m.auto);$("report").hidden=!any;if(!any)return;
 const fr=1000/capFps(),floor=au?Math.max(70,2*fr):fr,found=[];$("rows").textContent="";
 for(const i of ids()){const h=mi[i];
  if(!i)line($("rows"),[[name(0)],[L("Referans","Reference")],[""],[L("Referans","Reference")]]);
  else line($("rows"),[[name(i)],[h?fmt(h.ms)+" ("+h.n+L(" kürek)"," strokes)"):L("İşaretlenmedi","Not marked")],[h&&h.n>2?"± "+Math.round(h.sd)+" ms":""],[mo[i]?fmt(mo[i].ms)+" ("+mo[i].n+L(" kürek)"," strokes)"):L("İşaretlenmedi","Not marked")]]);
  if(h&&h.n>=3)found.push({i,v:h.ms,sure:Math.abs(h.ms)>=floor&&Math.abs(h.ms)>2*h.sd/Math.sqrt(h.n)})}
 const worst=found.filter(f=>f.sure).sort((a,b)=>Math.abs(b.v)-Math.abs(a.v))[0];
 $("lead").textContent=!found.length?L("Sonuç için en az 3 kürek gerekiyor.","At least 3 strokes are needed for a result."):worst?L("En büyük fark: "+name(worst.i)+", "+name(0)+" ile karşılaştırıldığında ortalama "+fmt(worst.v)+".","Largest difference: "+name(worst.i)+" is on average "+fmt(worst.v)+" compared with "+name(0)+"."):L("Belirgin bir zamanlama farkı bulunamadı.","No clear timing difference was found.")+(au?L(" Otomatik işaretleme "+Math.round(floor)+" ms altındaki farkları güvenle ayıramaz."," Automatic marking cannot reliably separate differences below "+Math.round(floor)+" ms."):"");
 const ref=strokes(0),show2=ref.length&&mi.some(Boolean);$("detail").hidden=!show2;$("dHead").textContent="";$("dRows").textContent="";
 if(show2){line($("dHead"),[[L("Kürek","Stroke")],...ids().slice(1).map(i=>[name(i)])],"th");ref.forEach((f,k)=>line($("dRows"),[[(k+1)+" ("+(f/capFps()).toFixed(2)+L(" sn)"," s)")],...ids().slice(1).map(i=>[mi[i]&&mi[i].each[k]!==null?fmt(mi[i].each[k]):L("İşaret yok","No mark")])]))}
 const g=ref.length>1?median(ref.slice(1).map((v,k)=>v-ref[k])):0;
 $("method").textContent=(g?L(name(0)+" için işaretlenen suya girişler dakikada "+Math.round(60*capFps()/g)+" tempoya karşılık geliyor. ","The entries marked for "+name(0)+" correspond to "+Math.round(60*capFps()/g)+" strokes per minute. "):"")+(au?L("Kürekleri araç işaretledi: gövdenin öne uzanıp geri dönmeye başladığı andan suya giriş tahmin edildi. Pala doğrudan ölçülmedi; önemli bir farkı videoda gözle doğrulayın.","The strokes were marked by the tool: blade entry is estimated from the moment the body reaches forward and starts to swing back. The blade itself is not measured, so confirm any important difference by eye."):L("Kürekler elle işaretlendi.","The strokes were marked by hand."))+L(" Bir kare "," One frame is ")+fr.toFixed(1)+" ms."+(src&&src.demo?L(" Bu yapay bir sahnedir; sahneye konan gerçek gecikmeler: "," This is an artificial scene; the true delays built into it are: ")+TRUE_LAG.slice(1).map((v,i)=>seat(i+1)+" "+fmt(v)).join(", ")+".":"")}
const FIELDS=["team","date","by","coach","drill"];
function refresh(){say(custom);show(cur);report();$("range").textContent=src?L("İncelenen bölüm: "+((B-A)/capFps()).toFixed(1)+" sn, kare "+A+" ile "+B+" arası.","Section analysed: "+((B-A)/capFps()).toFixed(1)+" s, frames "+A+" to "+B+"."):"";$("autoBtn").disabled=!src||busy;$("autoBtn").textContent=marks.length?L("Yeniden otomatik işaretle","Mark automatically again"):L("Otomatik işaretle","Mark automatically");$("undo").disabled=!marks.length||busy;$("count2").textContent=marks.length?L("Kayıtlı işaret: ","Marks: ")+ids().map(i=>name(i)+" "+(strokes(i).length+strokes(i,"out").length)).join(", "):L("Henüz işaret yok.","No marks yet.");$("prevS").disabled=$("nextS").disabled=!src||!gapOf();$("zOut").disabled=!src||!zi;$("zIn").disabled=!src||zi===LEVEL.length-1;$("zoomTxt").textContent=Z()+L(" kat","×");$("view").className=zi&&active===null?"pan":""}
function build(){const n=N(),old=Array.from({length:8},(_,i)=>$("n"+i)?.value);$("seatNote").textContent=L(n+" numara hamlacıdır: ritmi veren, kıça en yakın oturan sporcu. 1 numara pruvadadır.","Seat "+n+" is stroke: the rower closest to the stern who sets the rhythm. Seat 1 is bow.");$("names").textContent="";$("marks").textContent="";
 for(let i=0;i<n;i++){const e=document.createElement("input");e.id="n"+i;e.maxLength=20;e.placeholder=seat(i)+(i?i===n-1?L(" (pruva)"," (bow)"):"":L(" (hamlacı, referans)"," (stroke, reference)"));e.setAttribute("aria-label",L(num(i)+" numaralı sporcunun adı","Name of the rower in seat "+num(i)));e.value=old[i]||"";e.oninput=()=>{drawLanes();report()};$("names").append(e);
  const m=document.createElement("button");m.type="button";m.textContent=num(i);m.setAttribute("aria-label",L(num(i)+" numarayı işaretle","Mark seat "+num(i)));m.onclick=()=>mark(i,kindSel);$("marks").append(m)}
 refresh()}
function mark(i,kind){if(!src||busy||i<0||i>=N())return;custom="";const G=gapOf()*.3;const j=marks.findIndex(m=>m.i===i&&m.kind===kind&&m.f===cur);if(j>=0)marks.splice(j,1);else{marks=marks.filter(m=>m.i!==i||m.kind!==kind||Math.abs(m.f-cur)>=G);marks.push({i,kind,f:cur})}refresh()}
const setKind=k=>{kindSel=k;$("kIn").setAttribute("aria-pressed",String(k==="in"));$("kOut").setAttribute("aria-pressed",String(k==="out"))};$("kIn").onclick=()=>setKind("in");$("kOut").onclick=()=>setKind("out");
$("undo").onclick=()=>{marks.pop();refresh()};
const raw=e=>{const r=view.getBoundingClientRect();return[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]},at=e=>{const c=corner();return raw(e).map((v,i)=>Math.max(0,Math.min(1,c[i]+v/Z())))};
view.onpointerdown=e=>{if(!src||busy)return;try{view.setPointerCapture(e.pointerId)}catch{}
 if(active==="f")drag={p:at(e)};else if(zi){stop();drag={pan:raw(e),c:corner().map(v=>v+.5/Z())}}};
view.onpointermove=e=>{if(!drag)return;if(drag.pan){const p=raw(e),c=drag.c.map((v,i)=>Math.max(.5/Z(),Math.min(1-.5/Z(),v-(p[i]-drag.pan[i])/Z())));path=path.filter(k=>k.f!==cur);path.push({f:cur,c});path.sort((a,b)=>a.f-b.f);paint();return}
 const p=at(e),o=drag.p;zones[active]={x:Math.min(p[0],o[0]),y:Math.min(p[1],o[1]),w:Math.abs(p[0]-o[0]),h:Math.abs(p[1]-o[1])};result=null;paint()};
view.onpointerup=view.onpointercancel=()=>{if(!drag)return;const pan=drag.pan;drag=null;if(pan)return;if(active==="f")run()};
// Tek adım: ekibi izle, kürekleri bul, işaretle.
async function run(){const z=zones.f;zones={};if(!z||z.w<.06||z.h<.03){say(L("Kutu çok küçük. Bütün ekibi, ilk sporcudan son sporcuya kadar çevreleyin.","The box is too small. Drag it around the whole crew, from the first rower to the last."));paint();return}
 active=null;stop();if(rendering)await rendering;const from=cur,lim=B>from?B:src.n-1,to=Math.min(lim,from+Math.round(src.fps*20));busy=true;custom="";$("prog").hidden=false;$("prog").value=0;refresh();
 try{const m=await watch(src,from,to,z,N(),p=>{$("prog").value=p;say(L("Kürekler işaretleniyor: %"+Math.round(p*100),"Marking strokes: "+Math.round(p*100)+"%"))}),end=from+m.off.length-1,c=m.off.length>src.fps*4?catches(m,src.fps,+$("stern").value):null;
  if(!c||c.at.filter(a=>a.length>=3).length<N())custom=L("Bu bölümde her sporcu için 3 düzenli kürek bulunamadı ("+((end-from)/src.fps).toFixed(1)+" saniye izlendi). Ekibin en az 10 saniye yandan ve büyük göründüğü bir yere gelip yeniden deneyin.","Three regular strokes per rower could not be found here ("+((end-from)/src.fps).toFixed(1)+" seconds tracked). Go to a part where the crew stays large and side-on for at least 10 seconds and try again.");
  else{marks=marks.filter(k=>k.kind!=="in"||k.f<from||k.f>end);c.at.forEach((a,i)=>a.forEach(k=>marks.push({i,kind:"in",f:from+k,auto:true})));A=from;B=Math.min(end,from+Math.max(...c.at.flat())+Math.round(src.fps/2));
   path=[];m.off.forEach((o,k)=>{if(k%3===0||k===m.off.length-1)path.push({f:from+k,c:[z.x+z.w/2+o[0],z.y+z.h/2+o[1]]})});zi=Math.max(0,LEVEL.findLastIndex(v=>v<=.8/Math.max(z.w,z.h)));result=c;cur=strokes(0)[0];
   custom=c.at.reduce((s,a)=>s+a.length,0)+L(" işaret kondu: "," marks placed: ")+c.at[0].length+L(" kürek, "," strokes, ")+N()+L(" sporcu."," rowers.")+(c.all>c.at[0].length?L(" Görüntünün uygun olmadığı "+(c.all-c.at[0].length)+" kürek dışarıda bırakıldı."," Strokes left out because the view was unsuitable: "+(c.all-c.at[0].length)+"."):"")+L(" Hamlacı "+(c.side>0?"sağda":"solda")+" kabul edildi. Sonuç aşağıda."," Stroke seat taken as "+(c.side>0?"right":"left")+". The result is below.")}}
 catch(e){custom=/timeout|unreadable/.test(e.message)?L("Video karesi okunamadı. Videoyu MP4 (H.264) olarak kaydedip yeniden deneyin.","A video frame could not be read. Save the video as MP4 (H.264) and try again."):e.message}
 busy=false;$("prog").hidden=true;build()}
$("autoBtn").onclick=()=>{if(!src||busy)return;stop();zi=0;path=[];zones={};active="f";custom="";if(B-cur<src.fps*4)B=src.n-1;refresh()};
const zoom=d=>{if(!src)return;zi=Math.max(0,Math.min(LEVEL.length-1,zi+d));refresh()};$("zIn").onclick=()=>zoom(1);$("zOut").onclick=()=>zoom(-1);
function stop(){playing=false;$("playBtn").textContent=L("Oynat","Play")}
$("playBtn").onclick=async()=>{if(playing)return stop();if(!src||busy)return;playing=true;$("playBtn").textContent=L("Durdur","Pause");while(playing){const t=performance.now();await show(cur>=B?A:cur+1);await new Promise(r=>setTimeout(r,Math.max(0,1000/src.fps/+$("speed").value-(performance.now()-t))))}};
const step=d=>{stop();show(cur+d)},hop=d=>{const g=gapOf();if(g)step(d*g)};
$("back").onclick=()=>step(-1);$("next").onclick=()=>step(1);$("prevS").onclick=()=>hop(-1);$("nextS").onclick=()=>hop(1);$("seek").oninput=e=>{stop();show(+e.target.value)};
$("setA").onclick=()=>{if(!src||busy)return;if(cur>=B)B=src.n-1;A=cur;result=null;build()};
$("setB").onclick=()=>{if(!src||busy)return;if(cur<=A)return say(L("Bitiş, başlangıçtan sonra olmalı.","The end must come after the start."));B=cur;result=null;refresh()};
$("count").onchange=()=>{result=null;build()};$("fps").onchange=()=>{result=null;refresh()};$("print").onclick=()=>print();
addEventListener("keydown",e=>{if(!$("cam").hidden||e.target.matches?.("input:not([type=range]):not([type=checkbox]),textarea,select")||!src||busy)return;const d=/^(?:Digit|Numpad)([1-8])$/.exec(e.code),k={ArrowRight:()=>step(1),ArrowLeft:()=>step(-1),PageDown:()=>hop(1),PageUp:()=>hop(-1)}[e.code];if(d&&!e.ctrlKey&&!e.altKey){e.preventDefault();mark(N()-d[1],e.shiftKey?"out":kindSel)}else if(k){e.preventDefault();k()}});
async function load(s){stop();if(rendering)await rendering;if(src)src.close();src=s;cur=0;A=0;B=s.n-1;zones={};marks=[];result=null;path=[];zi=0;custom="";active="f";shot=null;$("saveVid").hidden=true;FIELDS.forEach(k=>$(k).value="");for(let i=0;i<N();i++)$("n"+i).value="";view.width=960;view.height=Math.round(960*s.h/s.w);const q=Math.min(1,1920/s.w);buf=mk(Math.round(s.w*q),Math.round(s.h*q));$("seek").max=s.n-1;$("fps").value=s.fps;$("fpsNote").textContent=L("Dosya "+s.fps+" kare/sn oynuyor. Ağır çekimse telefonun çekim hızını yazın, örneğin 120.","The file plays at "+s.fps+" frames/s. For slow motion, enter the phone’s recording rate, for example 120.");
 build();await show(0)}
let shot=null;
async function openVideo(f,taken){if(!f||busy)return;stop();say(L("Video hazırlanıyor.","Preparing the video."));try{await load(await videoSource(f));shot=taken?f:null}catch{shot=taken?f:shot;say(taken?L("Çekim açılamadı. “Çekimi kaydet” ile dosyayı alıp “Video aç” ile yeniden deneyin.","The recording could not be opened. Use “Save recording”, then “Open video” to try again."):L("Bu video açılamadı. MP4 (H.264) olarak kaydedip yeniden deneyin.","This video could not be opened. Save it as MP4 (H.264) and try again."))}$("saveVid").hidden=!shot}
for(const k of["file","native"])$(k).onchange=e=>{const f=e.target.files[0];e.target.value="";openVideo(f,k==="native")};

/* ---------- Canlı çekim ---------- */
let stream=null,recd=null,tick=0,lock=null;
const camOff=()=>{clearInterval(tick);stream?.getTracks().forEach(t=>t.stop());stream=null;recd=null;$("camV").srcObject=null;$("cam").hidden=true;$("cam").classList.remove("on");lock?.release().catch(()=>{});lock=null;$("live").focus()};
const camHint=()=>{if(!recd)$("camMsg").textContent=innerHeight>innerWidth?L("Telefonu yan çevirin. Tekneyi tam yandan alın.","Turn the phone sideways. Film the boat exactly side-on."):L("Bütün ekibi sarı çerçevede tutun. 20-30 saniye yeterli.","Keep the whole crew inside the yellow frame. 20–30 seconds is enough.")};
$("live").onclick=async()=>{if(busy)return;stop();
 const no=t=>{$("nativeBox").hidden=false;say(t+L(" “Telefon kamerasını aç” düğmesiyle çekebilirsiniz; video çekim bitince buraya gelir."," Use “Open phone camera” instead; the video comes here when you finish."))};
 if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)return no(L("Sayfa içinden çekim burada kullanılamıyor.","Recording inside the page is not available here."));
 try{stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:60}}})}
 catch(e){return no(e.name==="NotFoundError"?L("Bu cihazda kamera bulunamadı.","No camera was found on this device."):L("Kameraya izin verilmedi.","Camera permission was not given."))}
 $("camV").srcObject=stream;$("cam").hidden=false;$("rec").textContent=L("Kaydı başlat","Start recording");camHint();$("rec").focus();stream.getVideoTracks()[0].onended=()=>{if(recd)recd.stop();else if(stream)camOff()};
 try{lock=await navigator.wakeLock?.request("screen")}catch{}};
$("rec").onclick=()=>{if(recd){if(recd.state!=="inactive")recd.stop();return}if(!stream)return;
 const type=["video/mp4;codecs=avc1.640028","video/mp4","video/webm;codecs=vp8","video/webm"].find(t=>MediaRecorder.isTypeSupported(t))||"",parts=[];
 try{recd=new MediaRecorder(stream,{...(type&&{mimeType:type}),videoBitsPerSecond:1.2e7})}catch{recd=new MediaRecorder(stream)}
 const R=recd,t0=Date.now();R.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
 R.onstop=()=>{const keep=R===recd;if(!keep)return;const mime=(R.mimeType||"video/webm").split(";")[0],d=new Date(),p=v=>String(v).padStart(2,"0"),f=new File(parts,L("kurek-","rowing-")+d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+"-"+p(d.getHours())+p(d.getMinutes())+p(d.getSeconds())+(mime.includes("mp4")?".mp4":".webm"),{type:mime});camOff();if(f.size)openVideo(f,true);else say(L("Kayıt boş geldi. Yeniden çekin.","The recording was empty. Record again."))};
 R.start(1000);$("cam").classList.add("on");$("rec").textContent=L("Kaydı bitir","Stop recording");
 const show=()=>{const s=Math.floor((Date.now()-t0)/1000);$("camMsg").textContent=L("Kayıtta: "+s+" sn"+(s<12?". En az 12 saniye çekin.":". Yeterli, bitirebilirsiniz."),"Recording: "+s+" s"+(s<12?". Record at least 12 seconds.":". That is enough, you can stop."));if(s>=60&&R.state==="recording")R.stop()};show();tick=setInterval(show,500)};
$("camCancel").onclick=()=>{const R=recd;recd=null;if(R&&R.state!=="inactive")R.stop();camOff();say("")};
addEventListener("resize",()=>{if(stream)camHint()});addEventListener("keydown",e=>{if(e.key==="Escape"&&stream)$("camCancel").click()});
$("saveVid").onclick=async()=>{if(!shot)return;try{{const a=document.createElement("a");a.href=URL.createObjectURL(shot);a.download=shot.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)}}catch{say(L("Çekim kaydedilemedi. İzin penceresini onaylayıp yeniden deneyin.","The recording could not be saved. Try again."))}};
$("demo").onclick=async()=>{if(busy)return;$("count").value=4;build();await load(demoSource());active=null;zones={f:{x:.15,y:.36,w:.72,h:.29}};await run();custom=L("Bu yapay bir sahnedir, gerçek ekip görüntüsü değildir. ","This is an artificial scene, not a real crew. ")+custom;refresh()};
vx.fillStyle="#08283b";vx.fillRect(0,0,960,540);vx.fillStyle="#fff";vx.font="600 26px 'Sofia Sans','Segoe UI',sans-serif";vx.textAlign="center";vx.fillText(L("Yandan çekilmiş bir ekip videosu açın","Open a crew video filmed from the side"),480,260);vx.font="18px 'Sofia Sans','Segoe UI',sans-serif";vx.fillText(L("Video bu cihazda işlenir, hiçbir yere gönderilmez.","The video is processed on this device and sent nowhere."),480,296);vx.textAlign="left";build();drawLanes();
