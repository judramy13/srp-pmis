/* 서리풀 북측 · 철골 보 설치현황 (srp-pmis.kr/steel) — Vanilla JS + Supabase. PMIS 계정·DB 공용 */
'use strict';
(() => {
const CFG=window.PMIS_CONFIG;
const db=window.supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
const ST=['미시공','시공 완료','승인 완료'], VC=['#5f6d68','#ffb627','#4ade95'], CC=['var(--s0)','var(--s1)','var(--s2)'];
const RN={admin:'관리자',worker:'작업자',viewer:'열람자'}, TOL=1000, RHO=7.85e-3; /* kg/(mm²·m) = 7,850 kg/m³ */
const BUCKET='steel', DXF_PATH='current.dxf';
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let me=null,role=null,filt='all',M=null,state={},log=[],uw={},gap=10,dxfMeta=null,selS=new Set(),boxOn=false,last=null,pend=null,pendFile=null,curFloor='ALL',fF='ALL',zF='ALL',busy=false;
const fmt=t=>{const d=new Date(t);const p=n=>String(n).padStart(2,'0');return `${d.getMonth()+1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`};
const t1=kg=>(kg/1000).toFixed(1);
const EMPTY=()=>({zones:[],members:[],frames:[],ftx:[],bg:[],solids:[],faces:[],R:{},box:{x0:0,x1:1000,y0:0,y1:1000}});
let toastT=0;function toast(msg,bad){const el=$('#toast');el.textContent=msg;el.className='toast show'+(bad?' bad':'');clearTimeout(toastT);toastT=setTimeout(()=>el.className='toast',bad?6000:2600)}
function errMsg(e){const m=e?.message||String(e);if(/row-level security|permission denied|policy/i.test(m))return '권한이 없습니다.';if(/steel_|does not exist|schema cache/i.test(m))return 'DB 설정(steel_setup.sql)이 아직 적용되지 않았습니다.';return m}

/* ---------- DXF 읽기 (LINE, LWPOLYLINE, TEXT, CIRCLE, ARC만) ---------- */
function decode(buf){try{return new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch(e){return new TextDecoder('euc-kr').decode(buf)}}
function entities(txt){
  const L=txt.split(/\r\n|\r|\n/),out=[];let sec=null,cur=null;
  for(let i=0;i+1<L.length;i+=2){
    const c=parseInt(L[i],10),v=L[i+1];
    if(c===0){const t=v.trim();
      if(t==='SECTION'){sec=(L[i+3]||'').trim();i+=2;cur=null;continue}
      if(t==='ENDSEC'){sec=null;cur=null;continue}
      cur=sec==='ENTITIES'?{t,p:[]}:null;if(cur)out.push(cur);continue}
    if(cur)cur.p.push([c,v]);
  }
  return out;
}
const gv=(e,c)=>{const f=e.p.find(q=>q[0]===c);return f?f[1].trim():undefined};
const gn=(e,c)=>{const v=gv(e,c);return v===undefined?0:parseFloat(v)};
const uni=s=>s.replace(/\\U\+([0-9A-Fa-f]{4})/g,(_,h)=>String.fromCharCode(parseInt(h,16)));
/* 문자 정리: %%U(밑줄) 등 CAD 제어코드 제거, MTEXT 서식 제거 */
const clean=s=>uni(s).replace(/%%[uUoOkK]/g,'').replace(/%%[cC]/g,'Ø').replace(/%%[dD]/g,'°').replace(/%%[pP]/g,'±')
  .replace(/\\P/g,' ').replace(/\\[A-Za-z][^;\\{}]*;/g,'').replace(/\\[LlOoKk~]/g,'').replace(/[{}]/g,'').replace(/\s+/g,' ').trim();
function polyLen(P){let s=0;for(let i=1;i<P.length;i++)s+=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);return s}
function polyMid(P,len){let h=len/2;for(let i=1;i<P.length;i++){const d=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);if(h<=d){const r=d?h/d:0;return[P[i-1][0]+(P[i][0]-P[i-1][0])*r,P[i-1][1]+(P[i][1]-P[i-1][1])*r]}h-=d}return P[0]}
function segD(x,y,P){let b=Infinity;for(let k=1;k<P.length;k++){const[a,c]=[P[k-1],P[k]],dx=c[0]-a[0],dy=c[1]-a[1],L2=dx*dx+dy*dy||1,t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/L2));b=Math.min(b,Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy))}return b}
const flOrd=n=>{let m;if(m=/^B(\d+)/i.exec(n))return-+m[1];if(m=/^(\d+)F/i.exec(n))return+m[1];if(/^(RF|PH)/i.test(n))return 999;return 500};

/* 사이즈 해석: H×B×tw×tf 또는 H×B×tw/tf (BH 등 접두어 허용) */
function parseSize(s){
  const t=s.toUpperCase().replace(/\s+/g,'').replace(/[×*]/g,'X').replace(/X\//g,'/').replace(/\/X/g,'/');
  const m=/^([A-Z]*)-?(\d+(?:\.\d+)?)X(\d+(?:\.\d+)?)X(\d+(?:\.\d+)?)[X\/](\d+(?:\.\d+)?)$/.exec(t);
  if(!m)return null;
  const p=m[1]||'H',[H,B,tw,tf]=m.slice(2).map(Number);
  if(!(H>2*tf&&B>tw&&tw>0&&tf>0))return null;
  const A=2*B*tf+(H-2*tf)*tw; /* mm², 필렛 미반영 */
  return{label:`${p} ${m[2]}×${m[3]}×${m[4]}×${m[5]}`,pre:p,H,B,tw,tf,A,calc:A*RHO};
}
const unitW=m=>m.sz?(uw[m.sz.label]>0?uw[m.sz.label]:m.sz.calc):0;
/* 순길이 = 도면 선 길이 + 단부 보정. 보 단부: 지지 보 중심선까지 연장/절단 후 (지지 보 웹두께/2 + 틈새) 공제. 기둥 단부: 기둥면까지 */
const endD=e=>e.k==='beam'?e.ext-(e.tw/2+gap):e.k==='col'?-e.t:0;
const netLen=m=>m.len+(m.ends?endD(m.ends[0])+endD(m.ends[1]):0);
const wOf=m=>unitW(m)*netLen(m)/1000;

/* 텍스트 → 가장 가까운 보(1:1, 평행한 보 우선) */
function assign(texts,mem){
  const cand=[];
  texts.forEach((t,ti)=>{const tl=TOL+(t.h||0); /* 글자 크기만큼 허용거리 늘림(글자 중심이 보에서 떨어져 있음) */ mem.forEach((m,mi)=>{const d=segD(t.x,t.y,m.P);if(d>tl)return;
    const diff=Math.abs((((t.r-m.ang)%180)+180)%180),par=diff<12||diff>168;cand.push([d+(par?0:tl),ti,mi])})});
  cand.sort((a,b)=>a[0]-b[0]);const tU=new Set(),mU=new Map();
  for(const[,ti,mi]of cand){if(tU.has(ti)||mU.has(mi))continue;tU.add(ti);mU.set(mi,ti)}
  return{tU,mU};
}

function rayT(E,u,A,B){const d=[B[0]-A[0],B[1]-A[1]],cr=u[0]*d[1]-u[1]*d[0];if(Math.abs(cr)<1e-9)return null;
  const w=[A[0]-E[0],A[1]-E[1]],t=(w[0]*d[1]-w[1]*d[0])/cr,s=(w[0]*u[1]-w[1]*u[0])/cr;return{t,s}}
function inPoly(x,y,P){let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const[a,b]=[P[i],P[j]];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c}
const JT=300,FJ=700; /* FJ: 기둥·벽 면 앞에서 멈춘 보를 면까지 늘려주는 최대 거리(mm) */
const JT_=JT; /* 단부가 다른 보 중심선에서 이 거리(mm) 안이면 그 보에 접합된 것으로 봄 */
function ends(members,cols,faces,R){
  members.forEach(m=>{const P=m.P,n=P.length;
    m.ends=[[P[0],P[1]],[P[n-1],P[n-2]]].map(([E,Q])=>{const L=Math.hypot(E[0]-Q[0],E[1]-Q[1])||1,u=[(E[0]-Q[0])/L,(E[1]-Q[1])/L];
      /* 끝점이 기둥·벽 안에 있으면 그 면까지 자름 */
      /* 면까지 거리가 1.5 m를 넘으면(건물 외곽처럼 큰 도형) 기둥·벽 속으로 보지 않음 */
      let ct=Infinity,cw=null;
      cols.forEach(Cc=>{if(!inPoly(E[0],E[1],Cc.P))return;const C=Cc.P;let t=Infinity;
        for(let i=0;i<C.length;i++){const r=rayT(E,[-u[0],-u[1]],C[i],C[(i+1)%C.length]);if(r&&r.t>0&&r.s>=0&&r.s<=1)t=Math.min(t,r.t)}
        if(t<=1500&&t<ct){ct=t;cw=Cc.k}});
      if(cw)return{k:'col',w:cw,t:ct};
      let best=null,bd=JT;
      members.forEach(s=>{if(s===m)return;const d=segD(E[0],E[1],s.P);if(d>bd)return;
        let k=1,kd=Infinity;for(let i=1;i<s.P.length;i++){const dd=segD(E[0],E[1],[s.P[i-1],s.P[i]]);if(dd<kd){kd=dd;k=i}}
        const A=s.P[k-1],B=s.P[k],sl=Math.hypot(B[0]-A[0],B[1]-A[1])||1,cos=Math.abs((u[0]*(B[0]-A[0])+u[1]*(B[1]-A[1]))/sl);
        if(cos>0.87)return; /* 30° 이내로 나란하면 이어지는 보로 보고 제외 */
        const r=rayT(E,u,A,B);if(!r)return;bd=d;best={s,t:r.t}});
      if(best){const tw=best.s.sz?best.s.sz.tw:0;if(!best.s.sz)R.noTw.push(`${m.name} → ${best.s.name}`);return{k:'beam',ref:best.s.name,refMark:best.s.mark,ext:best.t,tw}}
      /* 끝점이 기둥·벽 면 바로 앞에서 멈춘 경우(300 mm 이내): 면까지 늘림 */
      let ft=Infinity,fw=null;cols.forEach(C=>{for(let i=0;i<C.P.length;i++){const r=rayT(E,u,C.P[i],C.P[(i+1)%C.P.length]);if(r&&r.t>=0&&r.t<=FJ&&r.s>=0&&r.s<=1&&r.t<ft){ft=r.t;fw=C.k}}});
      if(fw)return{k:'col',w:fw,t:-ft};
      /* 닫히지 않은 벽·기둥 선: 끝점 앞뒤로 면이 있으면(벽 속) 뒤쪽 면까지 자르고, 앞 300 mm 안에 면이 있으면 늘림 */
      let fwd=Infinity,bwd=Infinity,fk=null,bk=null;
      faces.forEach(Fc=>{for(let i=1;i<Fc.P.length;i++){const r=rayT(E,u,Fc.P[i-1],Fc.P[i]);if(!r||r.s<0||r.s>1)continue;
        if(r.t>=0&&r.t<fwd){fwd=r.t;fk=Fc.k}if(r.t<0&&-r.t<bwd){bwd=-r.t;bk=Fc.k}}});
      if(bk&&bwd<=1000&&fwd<=1500)return{k:'col',w:bk,t:bwd};
      if(fk&&fwd<=FJ)return{k:'col',w:fk,t:-fwd};
      R.free.push(`${m.name} (${Math.round(E[0])}, ${Math.round(E[1])})`);return{k:'free'}});
  });
  /* 서로 관통하는 선: 두 선이 모두 중간에서 교차 → 선을 지지점마다 끊어야 함 */
  for(let i=0;i<members.length;i++)for(let j=i+1;j<members.length;j++){const a=members[i],b=members[j];if(a.type==='temp'||b.type==='temp')continue; /* 가설 브레이스는 다른 레벨로 교차 가능 */
    for(let p=1;p<a.P.length;p++)for(let q=1;q<b.P.length;q++){const A=a.P[p-1],B=a.P[p],la=Math.hypot(B[0]-A[0],B[1]-A[1]);if(!la)continue;
      const r=rayT(A,[(B[0]-A[0])/la,(B[1]-A[1])/la],b.P[q-1],b.P[q]);
      if(r&&r.t>JT&&r.t<la-JT&&r.s>0.05&&r.s<0.95)R.cross.push(`${a.name} × ${b.name}`)}}
}
/* 구형 폴리선(POLYLINE + VERTEX … SEQEND, DXF R12 저장 등)을 LWPOLYLINE과 같은 형태로 변환 */
function flatten(raw){const out=[];
  for(let i=0;i<raw.length;i++){const e=raw[i];
    if(e.t!=='POLYLINE'){if(e.t!=='VERTEX'&&e.t!=='SEQEND')out.push(e);continue}
    const fl=e.p.find(q=>q[0]===70),p=[[8,(e.p.find(q=>q[0]===8)||[8,''])[1]],[70,fl?fl[1]:'0']];
    for(i++;i<raw.length&&raw[i].t==='VERTEX';i++){const v=raw[i],vf=+(v.p.find(q=>q[0]===70)||[0,0])[1];if(vf&16||vf&128)continue;
      const x=v.p.find(q=>q[0]===10),y=v.p.find(q=>q[0]===20);if(x&&y)p.push([10,x[1]],[20,y[1]])}
    if(i<raw.length&&raw[i].t!=='SEQEND')i--;
    out.push({t:'LWPOLYLINE',p})}
  return out}
/* 분해된 선(LINE·ARC·열린 폴리선)을 끝점끼리 이어 닫힌 도형을 복원. 이어지지 않는 선은 rest로 */
function loops(segs){
  const K=p=>Math.round(p[0])+','+Math.round(p[1]),adj=new Map();
  segs.forEach((s,i)=>{for(const k of[K(s[0]),K(s[s.length-1])]){if(!adj.has(k))adj.set(k,[]);adj.get(k).push(i)}});
  const used=new Set(),polys=[],rest=[];
  segs.forEach((s,i)=>{if(used.has(i))return;used.add(i);
    if(K(s[0])===K(s[s.length-1])&&s.length>3){polys.push(s.slice(0,-1));return}
    const P=[...s],chain=[i],startK=K(s[0]);let endK=K(s[s.length-1]),ok=false;
    for(let g=0;g<20000;g++){if(endK===startK){ok=true;break}
      const at=adj.get(endK)||[],nx=at.filter(j=>!used.has(j));if(at.length!==2||nx.length!==1)break;
      const j=nx[0],t=segs[j];used.add(j);chain.push(j);
      const q=K(t[0])===endK?t:[...t].reverse();P.push(...q.slice(1));endK=K(q[q.length-1])}
    if(ok&&P.length>=4)polys.push(P.slice(0,-1));else chain.forEach(j=>rest.push(segs[j]))});
  return{polys,rest};
}
/* 선 묶음을 교차점·T자 접점에서 잘라 만든 '칸'들(닫힌 도형)을 찾음. 칸막이 선으로 나눈 조닝·층 영역용 */
function cells(segs){
  const E=[];segs.forEach(P=>{for(let i=1;i<P.length;i++)if(Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1])>1)E.push([P[i-1],P[i]])});
  if(E.length>4000)return[];
  const cut=E.map(()=>[0,1]),TOL=2;
  for(let i=0;i<E.length;i++)for(let j=i+1;j<E.length;j++){const[a,b]=E[i],[c,d]=E[j];
    const r=[b[0]-a[0],b[1]-a[1]],q=[d[0]-c[0],d[1]-c[1]],den=r[0]*q[1]-r[1]*q[0],La=Math.hypot(...r),Lc=Math.hypot(...q);
    if(Math.abs(den)<1e-9)continue;
    const t=((c[0]-a[0])*q[1]-(c[1]-a[1])*q[0])/den,u=((c[0]-a[0])*r[1]-(c[1]-a[1])*r[0])/den;
    if(t>-TOL/La&&t<1+TOL/La&&u>-TOL/Lc&&u<1+TOL/Lc){cut[i].push(Math.min(1,Math.max(0,t)));cut[j].push(Math.min(1,Math.max(0,u)))}}
  const K=p=>Math.round(p[0]/TOL)+','+Math.round(p[1]/TOL),node=new Map(),edges=new Set(),adj=new Map();
  const nodeOf=p=>{const k=K(p);if(!node.has(k))node.set(k,p);return k};
  E.forEach(([a,b],i)=>{const ts=[...new Set(cut[i].map(t=>Math.round(t*1e6)/1e6))].sort((x,y)=>x-y);
    for(let k=1;k<ts.length;k++){const p=[a[0]+(b[0]-a[0])*ts[k-1],a[1]+(b[1]-a[1])*ts[k-1]],q=[a[0]+(b[0]-a[0])*ts[k],a[1]+(b[1]-a[1])*ts[k]];
      const u=nodeOf(p),v=nodeOf(q);if(u===v)continue;const id=u<v?u+'#'+v:v+'#'+u;if(edges.has(id))continue;edges.add(id);
      (adj.get(u)||adj.set(u,[]).get(u)).push(v);(adj.get(v)||adj.set(v,[]).get(v)).push(u)}});
  const ang=(u,v)=>{const a=node.get(u),b=node.get(v);return Math.atan2(b[1]-a[1],b[0]-a[0])};
  adj.forEach((l,u)=>l.sort((x,y)=>ang(u,x)-ang(u,y)));
  const seen=new Set(),out=[];
  adj.forEach((l,u0)=>l.forEach(v0=>{if(seen.has(u0+'>'+v0))return;const P=[];let u=u0,v=v0;
    for(let g=0;g<5000;g++){seen.add(u+'>'+v);P.push(node.get(u));const L=adj.get(v),i=L.indexOf(u),w=L[(i-1+L.length)%L.length];u=v;v=w;if(u===u0&&v===v0)break}
    let A=0;for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length];A+=a[0]*b[1]-b[0]*a[1]}
    if(A/2>1e4&&P.length>=3)out.push(P)}));
  return out;
}
const arcPts=g=>{let a1=g.a1,a2=g.a2;if(a2<a1)a2+=360;const n=Math.max(4,Math.ceil((a2-a1)/10)),P=[];
  for(let i=0;i<=n;i++){const a=(a1+(a2-a1)*i/n)*Math.PI/180;P.push([g.x+g.r*Math.cos(a),g.y+g.r*Math.sin(a)])}return P};
function build(txt){
  const ents=flatten(entities(txt)),bg=[],frames=[],ftx=[],mem=[],mk=[],sz=[],cols=[],warn=[],fseg=[],cseg={col:[],wall:[]},ztx=[],zpol=[],zseg=[];
  for(const e of ents){
    const ly=(gv(e,8)||'').toUpperCase();if(!ly.startsWith('SB-'))continue;
    const t=e.t;let g=null;
    if(t==='LINE')g={k:'l',P:[[gn(e,10),gn(e,20)],[gn(e,11),gn(e,21)]],cl:false};
    else if(t==='LWPOLYLINE'){const P=[];for(const[c,v]of e.p){if(c===10)P.push([parseFloat(v),0]);else if(c===20&&P.length)P[P.length-1][1]=parseFloat(v)}
      const n=P.length,shut=n>3&&Math.hypot(P[0][0]-P[n-1][0],P[0][1]-P[n-1][1])<1;g={k:'l',P,cl:(gn(e,70)&1)===1||shut}}
    else if(t==='TEXT'){const al=gn(e,72)||gn(e,73);g={k:'t',x:al?gn(e,11):gn(e,10),y:al?gn(e,21):gn(e,20),h:gn(e,40)||250,r:gn(e,50),s:clean(gv(e,1)||'')}}
    else if(t==='MTEXT'){const raw=e.p.filter(q=>q[0]===3).map(q=>q[1]).join('')+(gv(e,1)||''),dx=gv(e,11)!==undefined?gn(e,11):null;
      g={k:'t',x:gn(e,10),y:gn(e,20),h:gn(e,40)||250,r:dx!==null?Math.atan2(gn(e,21),dx)*180/Math.PI:gn(e,50)*180/Math.PI,s:clean(raw)}}
    else if(t==='CIRCLE')g={k:'c',x:gn(e,10),y:gn(e,20),r:gn(e,40)};
    else if(t==='ARC')g={k:'a',x:gn(e,10),y:gn(e,20),r:gn(e,40),a1:gn(e,50),a2:gn(e,51)};
    else{if(ly!=='SB-BG')warn.push(`${ly} 레이어의 ${t} 객체는 읽지 않습니다${t==='INSERT'?' (블록 분해 필요)':''}`);continue}
    if(ly==='SB-BG')bg.push(g);
    else if(ly==='SB-COL'||ly==='SB-WALL'){const k=ly==='SB-WALL'?'wall':'col';
      if(g.k==='l'&&g.cl&&g.P.length>=3)cols.push({P:g.P,k});
      else if(g.k==='l')cseg[k].push(g.P);else if(g.k==='a')cseg[k].push(arcPts(g));else bg.push(g)}
    else if(ly==='SB-ZONE'){if(g.k==='t')ztx.push(g);else if(g.k==='l'&&g.cl&&g.P.length>=3)zpol.push(g.P);else if(g.k==='l')zseg.push(g.P)}
    else if(ly==='SB-FRAME'){if(g.k==='t')ftx.push(g);else if(g.k==='l'&&g.cl&&g.P.length>=3)frames.push(g);else if(g.k==='l')fseg.push(g.P)}
    else if(ly==='SB-MAIN'||ly==='SB-TEMP'){if(g.k==='l'&&g.P.length>1){const len=polyLen(g.P),m=polyMid(g.P,len),a=g.P[0],b=g.P[g.P.length-1];
      mem.push({P:g.P,len,mx:m[0],my:m[1],ang:Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI,type:ly==='SB-MAIN'?'main':'temp'})}else warn.push(`${ly}에 선이 아닌 객체가 있습니다`)}
    else if(ly==='SB-MARK'||ly==='SB-ID'){if(g.k==='t'&&g.s)mk.push(g)}
    else if(ly==='SB-SIZE'){if(g.k==='t'&&g.s)sz.push(g)}
  }
  if(fseg.length){const fc=cells(fseg);fc.forEach(P=>frames.push({P}));if(!fc.length)warn.push('SB-FRAME 선으로 닫힌 사각형을 만들 수 없습니다(층 영역 인식 안 됨).')}
  /* 닫힌 도형의 평균 두께(2×면적÷둘레)가 1.5 m를 넘으면(건물 외곽선 등) 기둥·벽 덩어리가 아니라 면 선으로만 사용 */
  const thick=P=>{let A=0,L=0;for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length];A+=a[0]*b[1]-b[0]*a[1];L+=Math.hypot(b[0]-a[0],b[1]-a[1])}return L?Math.abs(A)/L:0};
  const faces=[];for(const k of['col','wall']){const lp=loops(cseg[k]);lp.polys.forEach(P=>thick(P)<=1500?cols.push({P,k}):faces.push({P:[...P,P[0]],k}));lp.rest.forEach(P=>faces.push({P,k}))}
  for(let i=cols.length-1;i>=0;i--)if(thick(cols[i].P)>1500){faces.push({P:[...cols[i].P,cols[i].P[0]],k:cols[i].k});cols.splice(i,1)}
  const F=frames.map(f=>{const xs=f.P.map(p=>p[0]),ys=f.P.map(p=>p[1]);return{x0:Math.min(...xs),x1:Math.max(...xs),y0:Math.min(...ys),y1:Math.max(...ys),name:null}});
  const inF=(f,x,y)=>x>=f.x0&&x<=f.x1&&y>=f.y0&&y<=f.y1;let noName=0;
  const fname=s=>s.toUpperCase().replace(/\s+/g,'');
  const usedT=new Set();
  for(const f of F){const i=ftx.findIndex((t,k)=>!usedT.has(k)&&inF(f,t.x,t.y));if(i>=0){f.name=fname(ftx[i].s);usedT.add(i)}}
  /* 사각형 안에 이름이 없으면 바깥 가까운 이름(도면 아래 제목 등)을 씀: 사각형 큰 변의 30% 이내 */
  for(const f of F){if(f.name)continue;let bi=-1,bd=Infinity;
    ftx.forEach((t,k)=>{if(usedT.has(k))return;const dx=Math.max(f.x0-t.x,0,t.x-f.x1),dy=Math.max(f.y0-t.y,0,t.y-f.y1),dd=Math.hypot(dx,dy);if(dd<bd){bd=dd;bi=k}});
    if(bi>=0&&bd<=0.3*Math.max(f.x1-f.x0,f.y1-f.y0)){f.name=fname(ftx[bi].s);usedT.add(bi)}else noName++}
  if(!F.length&&ftx.length)warn.push('SB-FRAME 레이어에 닫힌 폴리선(사각형)이 없습니다. 층 영역은 RECTANG 등 닫힌 폴리선으로 그려야 합니다.');
  const Fn=F.filter(f=>f.name).sort((a,b)=>flOrd(a.name)-flOrd(b.name));
  /* 조닝: SB-ZONE 닫힌 도형(분해된 선도 이어서 복원) + 안에 조닝 이름 TEXT. 층은 도형 중심이 들어있는 층 영역 */
  const zc=cells([...zseg,...zpol.map(P=>[...P,P[0]])]);if((zseg.length||zpol.length)&&!zc.length)warn.push('SB-ZONE 선으로 닫힌 칸을 만들 수 없습니다(조닝 인식 안 됨).');
  const zones=zc.map(P=>{const xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2;
    const t=ztx.find(t=>inPoly(t.x,t.y,P)),f=Fn.find(f=>inF(f,cx,cy));
    return{P,name:t?t.s.toUpperCase().replace(/\s+/g,''):null,floor:f?f.name:'미지정',x0:Math.min(...xs),x1:Math.max(...xs),y0:Math.min(...ys),y1:Math.max(...ys),tx:t}});
  /* 도형 안에 이름이 없으면 바깥 가까운 SB-ZONE 글자(도형 큰 변의 30% 이내)를 씀 */
  {const used=new Set(zones.filter(z=>z.tx).map(z=>z.tx));zones.forEach(z=>{if(z.name)return;let bt=null,bd=Infinity;
    ztx.forEach(t=>{if(used.has(t))return;const dx=Math.max(z.x0-t.x,0,t.x-z.x1),dy=Math.max(z.y0-t.y,0,t.y-z.y1),dd=Math.hypot(dx,dy);if(dd<bd){bd=dd;bt=t}});
    if(bt&&bd<=0.3*Math.max(z.x1-z.x0,z.y1-z.y0)){z.name=bt.s.toUpperCase().replace(/\s+/g,'');z.tx=bt;used.add(bt)}})}
  const zNoName=zones.filter(z=>!z.name).length,Zn=zones.filter(z=>z.name);
  const A=assign(mk,mem),B=assign(sz,mem);
  const R={zoneOut:[],dupLine:[],free:[],noTw:[],cross:[],noMark:[],loneMark:[],loneSize:[],noSize:[],fromMark:[],conflict:[],bad:[],out:[],noName,warn:[...new Set(warn)]};
  mk.forEach((t,i)=>{if(!A.tU.has(i))R.loneMark.push(`${t.s} (${Math.round(t.x)}, ${Math.round(t.y)})`)});
  sz.forEach((t,i)=>{if(!B.tU.has(i))R.loneSize.push(`${t.s} (${Math.round(t.x)}, ${Math.round(t.y)})`)});
  const members=[];
  mem.forEach((m,mi)=>{
    if(!A.mU.has(mi)){R.noMark.push(`${m.type==='main'?'본':'가설'} 부재 중점 (${Math.round(m.mx)}, ${Math.round(m.my)})`);return}
    const mark=mk[A.mU.get(mi)].s,f=Fn.find(f=>inF(f,m.mx,m.my)),floor=f?f.name:'미지정';
    if(!f)R.out.push(`${mark} (${Math.round(m.mx)}, ${Math.round(m.my)})`);
    const raw=B.mU.has(mi)?sz[B.mU.get(mi)].s:null;let szp=raw?parseSize(raw):null;
    if(raw&&!szp)R.bad.push(`${mark}: ${raw}`);
    const zz=Zn.find(z=>z.floor===floor&&inPoly(m.mx,m.my,z.P)),zone=zz?zz.name:(Zn.some(z=>z.floor===floor)?'미지정':'');
    if(zone==='미지정')R.zoneOut.push(`${floor} ${mark} (${Math.round(m.mx)}, ${Math.round(m.my)})`);
    members.push({...m,mark,floor,zone,raw,sz:szp,szFrom:szp?'도면':null,id:`${floor}|${mark}|${Math.round(m.mx/10)*10}|${Math.round(m.my/10)*10}|${Math.round((((m.ang%180)+180)%180))%180}` /* 교차하는 가설 브레이스처럼 중점이 같은 경우 방향으로 구분 */});
  });
  // 같은 부재명의 사이즈를 빈 곳에 적용, 불일치 점검
  /* 같은 층·같은 부재명끼리만 사이즈를 비교·공유 (층이 다르면 같은 부재명이라도 사이즈가 다를 수 있음) */
  /* 겹쳐 그린 중복 선(같은 층·부재명·위치·방향): 첫 번째만 남기고 목록으로 알림 */
  {const seenK=new Set();for(let i=0;i<members.length;i++){const m=members[i];if(seenK.has(m.id)){R.dupLine.push(`${m.floor} ${m.mark} (${Math.round(m.mx)}, ${Math.round(m.my)})`);members.splice(i--,1)}else seenK.add(m.id)}}
  const FK=m=>m.floor+'|'+m.mark,byMark={};members.forEach(m=>{if(m.sz)(byMark[FK(m)]=byMark[FK(m)]||new Set()).add(m.sz.label)});
  for(const[k,v]of Object.entries(byMark))if(v.size>1)R.conflict.push(`${k.replace('|',' ')}: ${[...v].join(' / ')}`);
  members.forEach(m=>{if(m.sz)return;const v=byMark[FK(m)];
    if(v&&v.size===1){const ref=members.find(x=>FK(x)===FK(m)&&x.sz);m.sz=ref.sz;m.szFrom='같은 부재명';R.fromMark.push(`${m.floor} ${m.mark}`)}
    else if(!m.raw)R.noSize.push(`${m.floor} ${m.mark} (${Math.round(m.mx)}, ${Math.round(m.my)})`)});
  R.fromMark=[...new Set(R.fromMark)];
  // 표시용 이름: 층-부재명-순번(위→아래, 왼→오)
  const grp={};members.forEach(m=>(grp[m.floor+'|'+m.mark]=grp[m.floor+'|'+m.mark]||[]).push(m));
  Object.values(grp).forEach(a=>{a.sort((p,q)=>(q.my-p.my)||(p.mx-q.mx));a.forEach((m,i)=>m.name=`${m.floor}-${m.mark}-${String(i+1).padStart(2,'0')}`)});
  ends(members,cols,faces,R);
  const all=[...members.flatMap(m=>m.P),...Fn.flatMap(f=>[[f.x0,f.y0],[f.x1,f.y1]])];
  const box=all.length?{x0:Math.min(...all.map(p=>p[0])),x1:Math.max(...all.map(p=>p[0])),y0:Math.min(...all.map(p=>p[1])),y1:Math.max(...all.map(p=>p[1]))}:{x0:0,x1:1000,y0:0,y1:1000};
  R.zones=Zn.map(z=>`${z.floor} ${z.name}`);R.zNoName=zNoName;
  return{members,frames:Fn,ftx,bg,solids:cols,faces,zones:Zn,R,box};
}
/* 재업로드 시 상태 이어받기: 같은 층·부재명, 중점 100 mm 이내 */
function carry(N){const map={};N.members.forEach(n=>{if(state[n.id])return;
  const o=M.members.find(o=>o.floor===n.floor&&o.mark===n.mark&&state[o.id]&&Math.hypot(o.mx-n.mx,o.my-n.my)<100&&Math.abs(((o.ang-n.ang)%180+270)%180-90)<10);if(o)map[n.id]=o.id});return map}

/* ---------- 요약 ---------- */
const sOf=id=>(state[id]&&state[id].s)||0;
const typeOk=m=>filt==='all'||m.type===filt;
const vis=m=>typeOk(m)&&(fF==='ALL'||m.floor===fF)&&(zF==='ALL'||m.zone===zF);
const hasZones=()=>M.members.some(m=>m.zone);
const scopeTxt=()=>[fF!=='ALL'?fF:'',zF!=='ALL'?`${zF} 조닝`:''].filter(Boolean).join(' · ');
function summary(){
  const L=M.members.filter(vis),n=L.length,c=[0,0,0],w=[0,0,0];L.forEach(m=>{const s=sOf(m.id);c[s]++;w[s]+=wOf(m)});
  const W=w[0]+w[1]+w[2],nw=L.filter(m=>!m.sz).length;
  const pc=v=>n?(v/n*100):0,P=v=>pc(v).toFixed(1)+'%',PW=v=>W?(v/W*100).toFixed(1)+'%':'—';
  $('#find').textContent=(scopeTxt()?scopeTxt()+' · ':'')+(n?`승인 완료 ${P(c[2])} (중량 ${PW(w[2])}) · 남은 ${c[0]}본 ${t1(w[0])} t`:'표시할 부재가 없습니다');
  $('#tbar').innerHTML=`<i style="width:${pc(c[2])}%;background:#4ade95"></i><i style="width:${pc(c[1])}%;background:#ffb627"></i>`;
  const K=[['총 부재',n,`${t1(W)} t`,null],['승인 완료',c[2],`${P(c[2])} · ${t1(w[2])} t`,'#4ade95'],['시공 완료',c[1],`${P(c[1])} · ${t1(w[1])} t`,'#ffb627'],['잔여(미시공)',c[0],`${P(c[0])} · ${t1(w[0])} t`,'#9aa8a3']];
  $('#kpis').innerHTML=K.map(([l,v,p,col])=>`<div class="kpi"><div class="l">${col?`<i class="dot" style="background:${col}"></i>`:''}${l}</div><div class="num">${v}</div><div class="p">${p}</div></div>`).join('');
  matrix(nw);
  $('#log').innerHTML=log.length?log.slice(0,8).map(l=>`<li><span><b>${esc(l.id)}</b> ${l.txt?esc(l.txt):`${esc(ST[l.from]||'여러 상태')} → ${esc(ST[l.to])}`} · ${esc(l.by)}</span><time>${fmt(l.at)}</time></li>`).join(''):'<li class="small">아직 변경 기록이 없습니다.</li>';
  qtable(L);
}
/* 층·조닝별 상세표 (본·가설 필터만 적용, 층·조닝 필터와 무관하게 전체를 보여줌) */
function agg(A){const a=[0,0,0],w=[0,0,0];A.forEach(m=>{const s=sOf(m.id),x=wOf(m);a[s]++;w[s]+=x});return{n:A.length,a,w,W:w[0]+w[1]+w[2]}}
function matRows(){const L=M.members.filter(typeOk),fl=[...M.frames.map(f=>f.name)];if(L.some(m=>m.floor==='미지정'))fl.push('미지정');
  const rows=[];fl.forEach(f=>{const A=L.filter(m=>m.floor===f);if(!A.length)return;rows.push({f,z:'',lvl:0,...agg(A)});
    const zs=[...new Set(A.map(m=>m.zone).filter(Boolean))].sort((x,y)=>(x==='미지정')-(y==='미지정')||x.localeCompare(y,'ko',{numeric:true}));
    zs.forEach(z=>rows.push({f,z,lvl:1,...agg(A.filter(m=>m.zone===z))}))});
  return{rows,tot:agg(L)}}
function matrix(nw){const{rows,tot}=matRows(),pw=(r,k)=>r.W?r.w[k]/r.W*100:0;
  const tr=r=>{const on=fF===r.f&&(r.z?zF===r.z:zF==='ALL');return `<tr class="${r.lvl?'zr':'fr2'}${on?' on':''}" data-fl="${esc(r.f)}" data-zn="${esc(r.z)}" tabindex="0">
    <td>${r.lvl?'└ ':''}${esc(r.z||r.f)}</td><td>${r.n}</td><td>${t1(r.W)}</td>
    <td><span class="bar"><i style="width:${pw(r,2)}%;background:${CC[2]}"></i><i style="width:${pw(r,1)}%;background:${CC[1]}"></i></span><span class="src">승인 ${pw(r,2).toFixed(1)}% · 시공 ${pw(r,1).toFixed(1)}%</span></td></tr>`};
  $('#fl').innerHTML=`<div class="drop" style="margin:0 0 10px"><button id="csv">CSV 내려받기</button><button id="scopeAll">필터 해제</button></div>
  <div class="scroll"><table class="qt mt"><thead><tr><th>층 · 조닝</th><th>본</th><th>중량 t</th><th>진행(중량 기준)</th></tr></thead><tbody>${rows.map(tr).join('')}</tbody>
  <tfoot><tr><td>합계</td><td>${tot.n}</td><td>${t1(tot.W)}</td><td><span class="src">승인 ${pw(tot,2).toFixed(1)}% · 시공 ${pw(tot,1).toFixed(1)}%</span></td></tr></tfoot></table></div>
  <p class="small">행을 누르면 그 층·조닝만 보이도록 도면과 수치가 바뀝니다. 진행률은 중량 기준(승인 / 시공 완료).${nw?` 사이즈 미확인 ${nw}본은 중량에서 빠짐.`:''}${hasZones()?'':' 조닝은 DXF의 SB-ZONE 레이어로 나눌 수 있습니다.'}</p>`}
function csv(){const{rows,tot}=matRows(),f=v=>(v/1000).toFixed(2),pct=(r,k)=>r.W?(r.w[k]/r.W*100).toFixed(1):'0.0';
  const H=['층','조닝','부재수','중량(t)','미시공(본)','미시공(t)','시공완료(본)','시공완료(t)','승인완료(본)','승인완료(t)','승인률(중량%)','시공+승인률(중량%)'];
  const line=(r,fl,zn)=>[fl,zn,r.n,f(r.W),r.a[0],f(r.w[0]),r.a[1],f(r.w[1]),r.a[2],f(r.w[2]),pct(r,2),(+pct(r,1)+ +pct(r,2)).toFixed(1)];
  const out=[H,...rows.map(r=>line(r,r.f,r.z||'(층 합계)')),line(tot,'합계','')].map(a=>a.map(v=>{const t=String(v);return /[",\n]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t}).join(',')).join('\r\n');
  const d=new Date(),p=n=>String(n).padStart(2,'0'),name=`철골_층조닝현황_${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}${filt==='main'?'_본부재':filt==='temp'?'_가설':''}.csv`;
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+out],{type:'text/csv;charset=utf-8'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
/* 범위(층·조닝) 지정: 필터 + 도면 맞춤 */
function setScope(f,z){fF=f||'ALL';zF=z||'ALL';curFloor=fF;
  selS=new Set([...selS].filter(i=>vis(M.members[i])));
  const Z=M.zones.filter(q=>(zF==='ALL'||q.name===zF)&&(fF==='ALL'||q.floor===fF));
  const fr=M.frames.find(q=>q.name===fF);
  const box=zF!=='ALL'&&Z.length?{x0:Math.min(...Z.map(q=>q.x0)),x1:Math.max(...Z.map(q=>q.x1)),y0:Math.min(...Z.map(q=>q.y0)),y1:Math.max(...Z.map(q=>q.y1))}:fr||M.box;
  fit(box);floorsUI();zonesUI();paint();summary();sheet()}
function zonesUI(){const el=$('#zsel');if(!el)return;const names=[...new Set(M.members.filter(m=>fF==='ALL'||m.floor===fF).map(m=>m.zone).filter(Boolean))].sort((x,y)=>(x==='미지정')-(y==='미지정')||x.localeCompare(y,'ko',{numeric:true}));
  el.hidden=!hasZones();el.innerHTML=`<option value="ALL">조닝 전체</option>`+names.map(n=>`<option value="${esc(n)}"${n===zF?' selected':''}>${esc(n)}</option>`).join('');if(!names.includes(zF))el.value='ALL'}
function qtable(L){
  const g={};L.forEach(m=>{const k=m.sz?m.sz.label:'사이즈 미확인';(g[k]=g[k]||{sz:m.sz,n:0,len:0,w:0}).n++;g[k].len+=netLen(m);g[k].w+=wOf(m)});
  const rows=Object.entries(g).sort((a,b)=>(!a[1].sz)-(!b[1].sz)||b[1].w-a[1].w);let N=0,LL=0,WW=0;
  const body=rows.map(([k,v])=>{N+=v.n;LL+=v.len;WW+=v.w;const s=v.sz,ov=s&&uw[k]>0;
    const uwc=!s?'—':role==='admin'?`<input type="number" step="0.1" min="0" inputmode="decimal" data-uw="${esc(k)}" value="${ov?uw[k]:''}" placeholder="${s.calc.toFixed(1)}" aria-label="${esc(k)} 단위중량"><span class="src">${ov?'입력값':'계산값'}</span>`:`${(ov?uw[k]:s.calc).toFixed(1)}<span class="src">${ov?'입력값':'계산값'}</span>`;
    return `<tr><td>${esc(k)}</td><td>${v.n}</td><td>${(v.len/1000).toFixed(1)}</td><td>${uwc}</td><td>${s?t1(v.w):'—'}</td></tr>`}).join('');
  $('#gapw').innerHTML=role==='admin'?`<label for="gap">보-보 접합 틈새(한쪽 끝)</label><input id="gap" type="number" min="0" step="1" inputmode="numeric" value="${gap}" style="width:84px;min-height:44px;border:1px solid var(--line);border-radius:8px;padding:0 8px;text-align:right;background:var(--bg);color:var(--ink)"> mm`:`<span class="small">보-보 접합 틈새 ${gap} mm(한쪽 끝)</span>`;
  $('#qt').innerHTML=`<thead><tr><th>사이즈</th><th>수량</th><th>순길이 m</th><th>kg/m</th><th>중량 t</th></tr></thead><tbody>${body}</tbody><tfoot><tr><td>합계</td><td>${N}</td><td>${(LL/1000).toFixed(1)}</td><td></td><td>${t1(WW)}</td></tr></tfoot>`;
}

/* ---------- 도면 ---------- */
const svg=$('#svg');let vb={x:0,y:0,w:1,h:1};
const d=P=>P.map((p,i)=>(i?'L':'M')+p[0].toFixed(0)+' '+(-p[1]).toFixed(0)).join('');
function txt(t,col,cls=''){return `<text class="${cls}" x="${t.x.toFixed(0)}" y="${(-t.y).toFixed(0)}" font-size="${t.h}" fill="${col}" text-anchor="middle" dominant-baseline="central" transform="rotate(${-t.r} ${t.x.toFixed(0)} ${(-t.y).toFixed(0)})">${esc(t.s)}</text>`}
function draw(){
  let bgP='',o='';
  for(const g of M.bg){if(g.k==='l')bgP+=d(g.P)+(g.cl?'Z':'');else if(g.k==='c')o+=`<circle cx="${g.x}" cy="${-g.y}" r="${g.r}"/>`;
    else if(g.k==='a'){const a1=g.a1*Math.PI/180,a2=g.a2*Math.PI/180,sw=((g.a2-g.a1)%360+360)%360;bgP+=`M${g.x+g.r*Math.cos(a1)} ${-(g.y+g.r*Math.sin(a1))}A${g.r} ${g.r} 0 ${sw>180?1:0} 0 ${g.x+g.r*Math.cos(a2)} ${-(g.y+g.r*Math.sin(a2))}`}}
  const bgT=M.bg.filter(g=>g.k==='t').map(t=>txt(t,'#55645f')).join('');
  const fr=M.frames.map(f=>`<rect x="${f.x0}" y="${-f.y1}" width="${f.x1-f.x0}" height="${f.y1-f.y0}"/>`).join('');
  const frT=M.ftx.map(t=>txt(t,'#9fb3ab')).join('');
  const mm=M.members.map((m,i)=>`<path data-i="${i}" d="${d(m.P)}"${m.type==='temp'?' stroke-dasharray="6 4"':''}/>`).join('');
  const lb=M.members.map(m=>txt({x:m.mx,y:m.my,h:260,r:0,s:m.name},'#e4eee9','lbl')).join('');
  const fcs=(M.faces||[]).map(c=>`<path d="${d(c.P)}" fill="none" stroke="${c.k==='wall'?'#5d7690':'#5f716a'}" vector-effect="non-scaling-stroke"/>`).join('');
  const zn=(M.zones||[]).map(z=>`<path d="${d(z.P)}Z" fill="none" stroke="#9b8cff" stroke-dasharray="10 6" vector-effect="non-scaling-stroke"/>`+(z.tx?txt({...z.tx,s:z.name},'#b9aeff'):'')).join('');
  const sol=(M.solids||[]).map(c=>`<path d="${d(c.P)}Z" fill="${c.k==='wall'?'#2b3a4a':'#33413c'}" stroke="${c.k==='wall'?'#5d7690':'#5f716a'}" vector-effect="non-scaling-stroke"/>`).join('');
  svg.innerHTML=`<g stroke-width="1">${sol}${fcs}</g><g stroke-width="1.2">${zn}</g><g fill="none" stroke="#2f3d39" stroke-width="1" vector-effect="non-scaling-stroke"><path d="${bgP}" vector-effect="non-scaling-stroke"/>${o}</g>${bgT}<g fill="none" stroke="#3f5a52" stroke-dasharray="8 6">${fr.replace(/<rect /g,'<rect vector-effect="non-scaling-stroke" ')}</g>${frT}<rect id="box" fill="rgba(230,245,200,.12)" stroke="#e6f5c8" vector-effect="non-scaling-stroke" display="none"/><g id="mg" fill="none" stroke-linecap="round">${mm.replace(/<path /g,'<path vector-effect="non-scaling-stroke" ')}</g><g style="paint-order:stroke" stroke="#0e1714" stroke-width="60">${lb}</g>`;
  paint();
}
function paint(){
  svg.querySelectorAll('#mg path').forEach(p=>{const m=M.members[+p.dataset.i],s=sOf(m.id),on=vis(m);
    p.setAttribute('stroke',VC[s]);p.setAttribute('stroke-width',selS.has(+p.dataset.i)?7:on?(m.type==='temp'?2:2.6):1);p.style.opacity=on?1:.12});
}
function setVB(){const r=svg.getBoundingClientRect();svg.setAttribute('viewBox',`${vb.x} ${vb.y} ${vb.w} ${vb.h}`);svg.classList.toggle('zin',260*r.width/vb.w>=7)}
function fit(b){const r=svg.getBoundingClientRect(),W=r.width||600,H=r.height||400,bw=(b.x1-b.x0)*1.06,bh=(b.y1-b.y0)*1.06,s=Math.min(W/bw,H/bh);
  vb.w=W/s;vb.h=H/s;vb.x=(b.x0+b.x1)/2-vb.w/2;vb.y=-(b.y0+b.y1)/2-vb.h/2;setVB()}
function zoom(f,cx,cy){const r=svg.getBoundingClientRect();if(cx===undefined){cx=r.left+r.width/2;cy=r.top+r.height/2}
  const wx=vb.x+(cx-r.left)/r.width*vb.w,wy=vb.y+(cy-r.top)/r.height*vb.h;vb.w/=f;vb.h/=f;vb.x=wx-(cx-r.left)/r.width*vb.w;vb.y=wy-(cy-r.top)/r.height*vb.h;setVB()}
function goFloor(name){setScope(name,name===fF?zF:'ALL')}
function floorsUI(){$('#floors').innerHTML=[['ALL','전체'],...M.frames.map(f=>[f.name,f.name])].map(([k,l])=>`<button data-go="${esc(k)}" aria-pressed="${k===curFloor}">${esc(l)}</button>`).join('')}
const pts=new Map();let down=null,pinch=null,boxS=null;
const toW=(cx,cy)=>{const r=svg.getBoundingClientRect();return[vb.x+(cx-r.left)/r.width*vb.w,vb.y+(cy-r.top)/r.height*vb.h]};
function boxShow(a,b){const R=$('#box');if(!R)return;if(!a){R.setAttribute('display','none');return}
  R.setAttribute('x',Math.min(a[0],b[0]));R.setAttribute('y',Math.min(a[1],b[1]));R.setAttribute('width',Math.abs(a[0]-b[0]));R.setAttribute('height',Math.abs(a[1]-b[1]));R.setAttribute('display','inline')}
function selIn(x0,y0,x1,y1){M.members.forEach((m,i)=>{if(vis(m)&&m.mx>=x0&&m.mx<=x1&&-m.my>=y0&&-m.my<=y1)selS.add(i)});paint();sheet()}
/* 마우스: 왼쪽 끌기 = 범위 선택, 가운데·오른쪽 끌기 = 이동(CAD 방식) / 터치: 한 손가락 이동, '범위 끌어 선택'을 켜면 범위 선택 */
svg.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button===1)e.preventDefault();
  svg.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);pinch=null;
  const mouse=e.pointerType==='mouse',boxStart=mouse?e.button===0:boxOn;
  if(pts.size===1){down=[e.clientX,e.clientY,0];boxS=boxStart?toW(e.clientX,e.clientY):null}else{down=null;boxS=null;boxShow(null)}});
svg.addEventListener('contextmenu',e=>e.preventDefault());
svg.addEventListener('auxclick',e=>e.preventDefault());
svg.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId))return;const pr=pts.get(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);const r=svg.getBoundingClientRect();
  if(pts.size===1&&boxS){if(down)down[2]+=Math.abs(e.clientX-pr[0])+Math.abs(e.clientY-pr[1]);boxShow(boxS,toW(e.clientX,e.clientY));return}
  if(pts.size===1){const dx=e.clientX-pr[0],dy=e.clientY-pr[1];vb.x-=dx*vb.w/r.width;vb.y-=dy*vb.h/r.height;setVB();if(down)down[2]+=Math.abs(dx)+Math.abs(dy)}
  else if(pts.size===2){const[a,b]=[...pts.values()],dist=Math.hypot(a[0]-b[0],a[1]-b[1]),c=[(a[0]+b[0])/2,(a[1]+b[1])/2];if(pinch){zoom(dist/pinch.d,c[0],c[1]);vb.x-=(c[0]-pinch.c[0])*vb.w/r.width;vb.y-=(c[1]-pinch.c[1])*vb.h/r.height;setVB()}pinch={d:dist,c}}});
const up=e=>{pts.delete(e.pointerId);
  if(boxS&&down&&down[2]>=8&&e.type==='pointerup'){const b=toW(e.clientX,e.clientY);selIn(Math.min(boxS[0],b[0]),Math.min(boxS[1],b[1]),Math.max(boxS[0],b[0]),Math.max(boxS[1],b[1]))}
  else if(down&&down[2]<8&&e.type==='pointerup')pick(e.clientX,e.clientY);
  boxS=null;boxShow(null);down=null;if(pts.size<2)pinch=null};
svg.addEventListener('pointerup',up);svg.addEventListener('pointercancel',up);
svg.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY<0?1.2:1/1.2,e.clientX,e.clientY)},{passive:false});
function pick(cx,cy){const r=svg.getBoundingClientRect(),wx=vb.x+(cx-r.left)/r.width*vb.w,wy=-(vb.y+(cy-r.top)/r.height*vb.h),tol=16*vb.w/r.width;
  let best=-1,bd=tol;M.members.forEach((m,i)=>{if(!vis(m))return;for(let k=1;k<m.P.length;k++){const[a,b]=[m.P[k-1],m.P[k]],dx=b[0]-a[0],dy=b[1]-a[1],L2=dx*dx+dy*dy||1,t=Math.max(0,Math.min(1,((wx-a[0])*dx+(wy-a[1])*dy)/L2)),dd=Math.hypot(wx-a[0]-t*dx,wy-a[1]-t*dy);if(dd<bd){bd=dd;best=i}}});
  if(best>=0){if(selS.has(best))selS.delete(best);else selS.add(best)}
  paint();sheet()}

/* ---------- 상태 변경 패널 ---------- */
const can=(to,cur)=>role==='admin'?to!==cur:role==='worker'?(cur!==2&&to!==2&&to!==cur):false;
function sheet(){const el=$('#sheet'),n=selS.size;
  const und=last?`<button id="undo">방금 바꾼 ${last.length}개 되돌리기</button>`:'';
  if(!n){el.classList.remove('open');el.innerHTML=`<p class="empty">부재를 탭해 선택하세요. 여러 개를 계속 탭하거나 범위를 끌어 한 번에 고를 수 있습니다.</p>${und?`<div class="drop">${und}</div>`:''}`;return}
  el.classList.add('open');
  const note=role==='viewer'?'열람자는 상태를 바꿀 수 없습니다.':role==='worker'?'승인 완료는 관리자만 지정·변경할 수 있습니다.':'';
  if(n===1){const m=M.members[[...selS][0]],st=state[m.id],s=sOf(m.id),z=m.sz,u=unitW(m);
    const szTxt=z?`${esc(z.label)}<br><span class="small">웹 ${z.tw} · 플랜지 ${z.tf} mm${m.szFrom==='같은 부재명'?' · 같은 부재명에서 가져옴':''}</span>`:m.raw?`${esc(m.raw)} <span class="small">(해석 불가)</span>`:'—';
    el.innerHTML=`<button class="x" id="cls" aria-label="닫기">✕</button><div class="id num">${esc(m.name)}</div>
    <dl><dt>층 · 구분</dt><dd>${esc(m.floor)} · ${m.type==='main'?'본 부재':'가설 부재'}</dd><dt>사이즈</dt><dd>${szTxt}</dd>
    <dt>순길이</dt><dd><b>${(netLen(m)/1000).toFixed(3)} m</b> <span class="small">(도면 선 ${(m.len/1000).toFixed(3)} m)</span></dd>
    <dt>시점</dt><dd>${endTxt(m.ends[0])}</dd><dt>종점</dt><dd>${endTxt(m.ends[1])}</dd>
    <dt>단위중량</dt><dd>${z?`${u.toFixed(1)} kg/m (${uw[z.label]>0?'입력값':'계산값'})`:'—'}</dd>
    <dt>중량</dt><dd>${z?`<b>${wOf(m).toFixed(0)} kg</b>`:'—'}</dd>
    <dt>최근 변경</dt><dd>${st?esc(st.by)+' · '+fmt(st.at):'—'}</dd></dl>
    <div class="acts">${ST.map((l,k)=>`<button data-s="${k}" aria-current="${k===s}" ${can(k,s)?'':'disabled'}><i class="dot" style="background:${CC[k]}"></i>${l}${k===s?' (현재)':''}</button>`).join('')}</div>
    ${note?`<p class="small">${note}</p>`:''}${und?`<div class="drop">${und}</div>`:''}`;return}
  const L=[...selS].map(i=>M.members[i]),c=[0,0,0];let tw=0;L.forEach(m=>{c[sOf(m.id)]++;tw+=wOf(m)});
  const fl=[...new Set(L.map(m=>m.floor))].join(', ');
  el.innerHTML=`<button class="x" id="cls" aria-label="선택 해제">✕</button><div class="id num">${n}개 선택 · ${t1(tw)} t</div>
  <p class="small">${esc(fl)} · 미시공 ${c[0]} · 시공 완료 ${c[1]} · 승인 완료 ${c[2]}</p>
  <div class="acts row">${ST.map((l,k)=>{const q=L.filter(m=>can(k,sOf(m.id))).length;return `<button data-s="${k}" ${q?'':'disabled'}><span><i class="dot" style="background:${CC[k]}"></i> ${l}</span><span class="k">${q}개 변경</span></button>`}).join('')}</div>
  <p class="small">버튼에 적힌 개수만 바뀝니다. 나머지는 이미 같은 상태이거나 권한 밖이라 제외됩니다.${note?' '+note:''}</p>
  <div class="drop"><button id="clr">선택 해제</button>${und}</div>`}
const endTxt=e=>e.k==='col'?`${e.w==='wall'?'벽면':'기둥면'}까지 ${e.t>=0?'−':'+'}${Math.abs(e.t).toFixed(0)} mm`:e.k==='beam'?`${esc(e.ref)}에 접합 · 웹 ${e.tw}/2 + 틈새 ${gap} → ${endD(e)>=0?'+':''}${endD(e).toFixed(1)} mm`:e.k==='col'?`기둥면까지 −${e.t.toFixed(0)} mm`:'<span style="color:var(--coral)">접합부 못 찾음 (보정 없음)</span>';
const nm=L=>L.length>1?`${L[0].name} 외 ${L.length-1}개`:L[0].name;
const chunk=(a,n)=>{const o=[];for(let i=0;i<a.length;i+=n)o.push(a.slice(i,i+n));return o};
/* 상태 쓰기: 1·2는 upsert, 0(미시공)은 행 삭제 */
async function writeStatus(keys,to){keys=[...new Set(keys)]; /* 같은 키가 두 번 들어가면 서버가 거부하므로 중복 제거 */
  if(to===0){for(const c of chunk(keys,150)){const{error}=await db.from('steel_status').delete().in('member_key',c);if(error)throw error}}
  else{for(const c of chunk(keys,500)){const{error}=await db.from('steel_status').upsert(c.map(k=>({member_key:k,status:to})),{onConflict:'member_key'});if(error)throw error}}
}
async function addLog(row){const r={user_name:me.name,...row};const{error}=await db.from('steel_log').insert(r);
  if(!error){log.unshift({id:r.label,txt:r.note||'',from:r.from_status,to:r.to_status,by:r.user_name,at:Date.now()});log=log.slice(0,30)}}
async function setMany(to){if(busy)return;const L=[...selS].map(i=>M.members[i]).filter(m=>can(to,sOf(m.id)));if(!L.length)return;
  busy=true;const keys=L.map(m=>m.id),prev=L.map(m=>({id:m.id,name:m.name,prev:state[m.id]?{...state[m.id]}:null})),froms=new Set(L.map(m=>sOf(m.id)));
  try{await writeStatus(keys,to);
    const at=Date.now();L.forEach(m=>{if(to===0)delete state[m.id];else state[m.id]={s:to,by:me.name,at}});last=prev;
    await addLog({label:nm(L),from_status:froms.size===1?[...froms][0]:-1,to_status:to,cnt:L.length,keys:keys.slice(0,3000)});
    toast(`${L.length}개를 ‘${ST[to]}’(으)로 바꿨습니다.`)}
  catch(e){toast('저장하지 못했습니다: '+errMsg(e),true);await loadStatus()}
  finally{busy=false;paint();summary();sheet()}}
async function undo(){if(!last||busy)return;busy=true;
  try{const groups={0:[],1:[],2:[]};last.forEach(x=>groups[x.prev?x.prev.s:0].push(x.id));
    for(const k of [0,1,2])if(groups[k].length)await writeStatus(groups[k],k);
    last.forEach(x=>{if(x.prev)state[x.id]={...x.prev,by:me.name,at:Date.now()};else delete state[x.id]});
    await addLog({label:nm(last),note:'되돌림',cnt:last.length,keys:last.map(x=>x.id).slice(0,3000)});last=null;toast('되돌렸습니다.')}
  catch(e){toast('되돌리지 못했습니다: '+errMsg(e),true);await loadStatus()}
  finally{busy=false;paint();summary();sheet()}}

/* ---------- 업로드 · 검사 (관리자) ---------- */
function upUI(){
  const meta=dxfMeta?`<p class="small">현재 도면: <b>${esc(dxfMeta.name)}</b> · ${fmt(dxfMeta.uploaded_at)} · ${esc(dxfMeta.by||'')}</p>`:'<p class="small">아직 올린 도면이 없습니다.</p>';
  $('#upwrap').innerHTML=role==='admin'?`${meta}<div class="drop"><label><input type="file" id="file" accept=".dxf" style="max-width:100%"></label></div><p class="small">파일을 고르면 먼저 검사 결과를 보여주고, ‘반영’을 눌러야 서버에 저장되어 모두에게 보입니다. 이전 도면 파일은 새 파일로 바뀝니다.</p>`:`${meta}<p class="small">도면 업로드는 관리자만 할 수 있습니다.</p>`;
  if(role!=='admin')$('#rep').innerHTML='';
}
function report(N,name){const R=N.R,mp=carry(N),ids=new Set(N.members.map(m=>m.id)),used=new Set(Object.values(mp));
  const gone=M.members.filter(m=>!ids.has(m.id)&&!used.has(m.id)).map(m=>m.name),keep=N.members.filter(m=>state[m.id]||mp[m.id]).length;
  N.map=mp;
  const row=(l,a,bad,cnt)=>`<div class="rrow ${bad?(cnt?'bad':'ok'):''}"><span>${l}</span><span class="num">${cnt}</span></div>${cnt&&a?`<details><summary>${l} 목록</summary><ul>${a.slice(0,40).map(x=>`<li>${esc(x)}</li>`).join('')}${a.length>40?`<li>외 ${a.length-40}건</li>`:''}</ul></details>`:''}`;
  $('#rep').innerHTML=`<div class="small">${esc(name)} · 층 프레임 ${N.frames.length}개(${N.frames.map(f=>esc(f.name)).join(', ')||'없음'})</div>`+
  row('연결된 부재',null,false,N.members.length)+row('겹쳐 그린 중복 선 (1개만 사용)',R.dupLine,true,R.dupLine.length)+row('조닝',R.zones,false,R.zones.length)+row('조닝 밖 부재 (조닝 미지정)',R.zoneOut,true,R.zoneOut.length)+row('이름 없는 조닝',null,true,R.zNoName)+row('부재명 없는 선 (제외됨)',R.noMark,true,R.noMark.length)+row('보에 연결 안 된 부재명',R.loneMark,true,R.loneMark.length)+
  row('사이즈 없는 부재',R.noSize,true,R.noSize.length)+row('해석 못한 사이즈',R.bad,true,R.bad.length)+row('같은 층·같은 부재명인데 사이즈가 다름',R.conflict,true,R.conflict.length)+
  row('보에 연결 안 된 사이즈',R.loneSize,true,R.loneSize.length)+row('접합부를 못 찾은 단부 (길이 보정 없음)',R.free,true,R.free.length)+row('지지 보 사이즈가 없어 웹 공제 못한 단부',R.noTw,true,R.noTw.length)+row('서로 관통하는 선 (지지점마다 끊어야 함)',R.cross,true,R.cross.length)+
  row('같은 부재명에서 사이즈를 가져온 부재명',R.fromMark,false,R.fromMark.length)+
  row('층 프레임 밖 부재 (미지정)',R.out,true,R.out.length)+row('이름 없는 층 프레임',null,true,R.noName)+row('읽지 않은 객체 경고',R.warn,true,R.warn.length)+
  row('상태가 이어지는 부재',null,false,keep)+row('현재 도면에서 빠지는 부재 (상태 기록은 서버에 보관)',gone,true,gone.length)+
  `<div class="drop"><button class="prim" id="apply" ${N.members.length?'':'disabled'}>반영 (서버에 저장)</button><button id="cancel">취소</button></div>`}
async function onFile(f){try{const N=build(decode(await f.arrayBuffer()));pend=N;pendFile=f;report(N,f.name)}catch(err){$('#rep').innerHTML=`<div class="rrow bad">DXF를 읽지 못했습니다. ASCII DXF로 저장했는지 확인하세요.</div>`}}
async function applyPend(){if(!pend||busy)return;busy=true;const btn=$('#apply');if(btn){btn.disabled=true;btn.textContent='저장 중…'}
  try{
    const up=await db.storage.from(BUCKET).upload(DXF_PATH,pendFile,{upsert:true,contentType:'application/dxf',cacheControl:'0'});if(up.error)throw up.error;
    /* 위치가 조금 바뀐 부재는 이전 상태를 새 키로 복사 */
    const byS={1:[],2:[]};for(const[n,o]of Object.entries(pend.map||{}))if(state[o])byS[state[o].s].push(n);
    for(const k of [1,2])if(byS[k].length)await writeStatus(byS[k],k);
    for(const[n,o]of Object.entries(pend.map||{}))if(state[o])state[n]={...state[o]};
    dxfMeta={name:pendFile.name,size:pendFile.size,uploaded_at:new Date().toISOString(),by:me.name};
    const s=await db.from('steel_settings').upsert({key:'dxf',value:dxfMeta});if(s.error)throw s.error;
    await addLog({label:`도면 반영: ${pendFile.name}`,note:`부재 ${pend.members.length}개`,cnt:pend.members.length});
    M=pend;pend=null;pendFile=null;selS=new Set();last=null;
    $('#rep').innerHTML='<div class="rrow ok">새 도면을 저장했습니다. 이제 모두에게 이 도면이 보입니다.</div>';
    draw();setScope('ALL','ALL');summary();sheet();upUI();$('#nodxf').hidden=true;
  }catch(e){toast('반영하지 못했습니다: '+errMsg(e),true);if(btn){btn.disabled=false;btn.textContent='반영 (서버에 저장)'}}
  finally{busy=false}}
async function saveSetting(key,value){const{error}=await db.from('steel_settings').upsert({key,value});if(error)toast('설정을 저장하지 못했습니다: '+errMsg(error),true)}

/* ---------- 권한 관리 (관리자) ---------- */
async function rolesUI(){const box=$('#roles');if(role!=='admin'){$('#rolesec').hidden=true;return}
  $('#rolesec').hidden=false;box.innerHTML='<p class="small">불러오는 중…</p>';
  const{data,error}=await db.rpc('steel_user_list');if(error){box.innerHTML=`<p class="small">${esc(errMsg(error))}</p>`;return}
  const q=($('#rq')?.value||'').trim().toLowerCase();
  const list=(data||[]).filter(u=>!q||`${u.name} ${u.company_name} ${u.email}`.toLowerCase().includes(q));
  box.innerHTML=`<table class="qt rt"><thead><tr><th>이름</th><th>회사</th><th>철골 권한</th></tr></thead><tbody>${list.map(u=>`<tr><td>${esc(u.name)}<span class="src">${esc(u.email)}</span></td><td>${esc(u.company_name)}</td><td>${u.pmis_role==='super'?'관리자 <span class="src">PMIS 최고관리자</span>':`<select data-ru="${esc(u.id)}" aria-label="${esc(u.name)} 권한"><option value="">권한 없음</option>${['viewer','worker','admin'].map(r=>`<option value="${r}" ${u.steel_role===r?'selected':''}>${RN[r]}</option>`).join('')}</select>`}</td></tr>`).join('')}</tbody></table>`;
}

/* ---------- 서버에서 읽기 ---------- */
async function loadStatus(){const out={};let from=0;
  for(;;){const{data,error}=await db.from('steel_status').select('member_key,status,updated_by_name,updated_at').range(from,from+999);if(error)throw error;
    data.forEach(r=>out[r.member_key]={s:r.status,by:r.updated_by_name||'',at:Date.parse(r.updated_at)});if(data.length<1000)break;from+=1000}
  state=out}
async function loadLog(){const{data}=await db.from('steel_log').select('*').order('at',{ascending:false}).limit(30);
  log=(data||[]).map(r=>({id:r.label,txt:r.note||'',from:r.from_status,to:r.to_status,by:r.user_name,at:Date.parse(r.at)}));
  log.forEach(l=>{if(l.to===null||l.to===undefined)l.txt=l.txt||'기록'})}
async function loadAll(){
  $('#find').textContent='불러오는 중…';
  const set=await db.from('steel_settings').select('key,value');if(set.error)throw set.error;
  const S=Object.fromEntries((set.data||[]).map(r=>[r.key,r.value]));uw=S.uw||{};gap=typeof S.gap==='number'?S.gap:10;dxfMeta=S.dxf||null;
  await Promise.all([loadStatus(),loadLog()]);
  M=EMPTY();
  if(dxfMeta){const{data,error}=await db.storage.from(BUCKET).download(DXF_PATH);if(error)throw error;M=build(decode(await data.arrayBuffer()))}
  draw();setScope('ALL','ALL');summary();sheet();upUI();rolesUI();
  $('#nodxf').hidden=!!dxfMeta;
}
let rtT=0;function subscribe(){try{db.channel('steel_status').on('postgres_changes',{event:'*',schema:'public',table:'steel_status'},p=>{
  if(p.eventType==='DELETE'){if(p.old?.member_key)delete state[p.old.member_key]}
  else if(p.new?.member_key)state[p.new.member_key]={s:p.new.status,by:p.new.updated_by_name||'',at:Date.parse(p.new.updated_at)};
  clearTimeout(rtT);rtT=setTimeout(()=>{paint();summary();if(!busy)sheet();loadLog().then(summary)},400)}).subscribe()}catch(e){}}

/* ---------- 로그인 · 시작 ---------- */
function gate(mode,msg){$('#gate').hidden=mode==='app';$('#app').hidden=mode!=='app';
  $('#loginForm').hidden=mode!=='login';$('#gmsg').hidden=!(mode==='noacc'||mode==='loading');$('#glogout').hidden=mode!=='noacc';
  if(mode==='loading')$('#gmsg').textContent='불러오는 중…';if(mode==='noacc')$('#gmsg').innerHTML=msg||'철골 보 설치현황 권한이 없습니다.<br>현장 관리자에게 권한을 요청하세요.'}
let booted=false;
async function boot(){if(booted)return;gate('loading');
  const p=await db.rpc('my_profile');me=p.data&&p.data[0];
  if(p.error||!me||!me.is_active)return gate('noacc','PMIS에 등록되지 않았거나 비활성화된 계정입니다.<br>관리자에게 문의하세요.');
  const r=await db.rpc('steel_my_role');if(r.error)return gate('noacc',esc(errMsg(r.error)));
  role=r.data;if(!role)return gate('noacc');
  booted=true;gate('app');
  $('#who').textContent=`${me.name} · ${RN[role]}`;
  try{await Promise.race([loadAll(),new Promise((_,rej)=>setTimeout(()=>rej(new Error('서버 응답이 20초 넘게 없습니다. 새로고침해 보세요.')),20000))]);subscribe()}catch(e){toast('불러오지 못했습니다: '+errMsg(e),true);$('#find').textContent='불러오지 못했습니다. 새로고침해 보세요.'}
}
$('#loginForm').addEventListener('submit',async e=>{e.preventDefault();const b=$('#lbtn');b.disabled=true;
  const{error}=await db.auth.signInWithPassword({email:$('#lemail').value.trim(),password:$('#lpw').value});b.disabled=false;
  if(error)return toast(/Invalid login/i.test(error.message)?'이메일 또는 비밀번호가 올바르지 않습니다.':error.message,true);boot()});
const logout=async()=>{await db.auth.signOut();location.reload()};

/* ---------- 이벤트 ---------- */
document.addEventListener('click',e=>{const tr=e.target.closest('tr[data-fl]');if(tr){setScope(tr.dataset.fl,tr.dataset.zn||'ALL');return}
  const b=e.target.closest('button');if(!b)return;
  if(b.id==='csv'){csv();return}if(b.id==='scopeAll'){setScope('ALL','ALL');return}
  if(b.dataset.f){filt=b.dataset.f;document.querySelectorAll('.chip').forEach(c=>c.setAttribute('aria-pressed',c===b));selS=new Set([...selS].filter(i=>vis(M.members[i])));paint();summary();sheet()}
  else if(b.dataset.go)goFloor(b.dataset.go);
  else if(b.dataset.s!==undefined)setMany(+b.dataset.s);
  else if(b.id==='cls'||b.id==='clr'){selS=new Set();paint();sheet()}
  else if(b.id==='boxb'){boxOn=!boxOn;b.setAttribute('aria-pressed',boxOn)}
  else if(b.id==='allv'){selIn(vb.x,vb.y,vb.x+vb.w,vb.y+vb.h)}
  else if(b.id==='undo')undo();
  else if(b.id==='zi')zoom(1.4);else if(b.id==='zo')zoom(1/1.4);else if(b.id==='zf')goFloor(curFloor);
  else if(b.id==='apply')applyPend();
  else if(b.id==='cancel'){pend=null;pendFile=null;$('#rep').innerHTML=''}
  else if(b.id==='logout'||b.id==='glogout')logout();
  else if(b.id==='reload'){loadAll().catch(err=>toast('불러오지 못했습니다: '+errMsg(err),true))}});
document.addEventListener('change',async e=>{const t=e.target;
  if(t.id==='zsel'){setScope(fF,t.value);return}
  if(t.id==='file'&&t.files[0])onFile(t.files[0]);
  if(t.id==='gap'&&role==='admin'){const v=parseFloat(t.value);gap=v>=0?v:10;await saveSetting('gap',gap);summary();sheet()}
  if(t.dataset.uw!==undefined&&role==='admin'){const v=parseFloat(t.value);if(v>0)uw[t.dataset.uw]=v;else delete uw[t.dataset.uw];await saveSetting('uw',uw);summary();sheet()}
  if(t.dataset.ru!==undefined){const{error}=await db.rpc('steel_set_role',{p_user:t.dataset.ru,p_role:t.value||null});
    if(error){toast('권한을 바꾸지 못했습니다: '+errMsg(error),true);rolesUI()}else toast('권한을 바꿨습니다.')}});
document.addEventListener('input',e=>{if(e.target.id==='rq'){clearTimeout(rtT);rtT=setTimeout(rolesUI,250)}});
new ResizeObserver(()=>{if(M)setVB()}).observe(svg);

M=EMPTY();
db.auth.getSession().then(({data:{session}})=>session?boot():gate('login'));
db.auth.onAuthStateChange((ev,session)=>{if(ev==='SIGNED_OUT')gate('login')});
})();
