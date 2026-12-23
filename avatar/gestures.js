const clamp=(n,a,b)=>Math.max(a,Math.min(n,b))
const lids=[{},{}]
let since=null, lastSample=-Infinity, squeezed=false, crossed=false
export function resetEyes(){since=null;squeezed=crossed=false;for(const e of lids){e.closed=false;e.count=0;e.wink=0;e.turn=e.lean=null;e.base=.265}}
resetEyes()
export function eyes(p,b,ratio,now=performance.now()){
 const dist=(a,z)=>Math.hypot(p[a].x-p[z].x,(p[a].y-p[z].y)*ratio)
 const span=dist(33,263)||1
 const turn=Math.abs((p[33].z-p[263].z)/span)||0
 const lean=Math.abs(p[33].y-p[263].y)*ratio/span
 // Camera frames are unmirrored. The student's left eye appears at the right of the frame.
 const widths=[dist(362,263),dist(33,133)]
 const heights=[(dist(385,380)+dist(386,374)+dist(387,373))/3,
                (dist(160,144)+dist(159,145)+dist(158,153))/3]
 const scores=[b.eyeBlinkLeft,b.eyeBlinkRight]
 const ratios=widths.map((w,i)=>heights[i]/Math.max(.001,w))
 const closure={}
 const states=lids.map((e,i)=>{
   const score=scores[i],r=ratios[i],width=widths[i]/span
   const oblique=turn>.38||lean>.38||width<.205
   if(!oblique&&score<.30&&r>.155&&r<.45)e.base+=(r>e.base?.1:.035)*(r-e.base)
   const opening=r/e.base
   const other=ratios[1-i]/lids[1-i].base
   const obscured=width<.145||turn>1.12
   const paired=other<.44&&scores[1-i]>.55
   const evidence=score>(oblique&&!paired?.76:.57)&&opening<(oblique&&!paired?.35:.44)
   if(obscured||opening>.56||score<.32){e.count=0;e.closed=false}
   else if(!e.closed){
     e.count=evidence?e.count+1:0
     e.closed=e.count>=(paired||(!oblique&&score>.84&&opening<.4)?1:2)
   }
   // Compare both lids before accepting a one-sided closure. During a
   // turn, ignore a foreshortened eye unless the gap also closes.
   const isolated=other>.68&&scores[1-i]<.42
   const contrast=score-scores[1-i]
   const candidate=isolated&&opening<.53&&contrast>.24&&score>.45
   const moving=Math.abs(turn-(e.turn??turn))>.09||Math.abs(lean-(e.lean??lean))>.09
   e.turn=turn;e.lean=lean
   if(!candidate||obscured||now-lastSample>180)e.wink=0
   if(candidate&&!obscured)e.wink=Math.min(3,e.wink+1)
   const clear=opening<.32&&score>.66&&contrast>.38
   const confirmed=e.wink>0&&(!oblique||(!moving&&clear)||e.wink>=(moving?3:2))
   const gap=clamp((.91-opening)/.68,0,1)
   const confidence=clamp((score-.09)/.32,0,1)
   let close=gap*confidence
   if(oblique&&!paired){
     const strength=clamp((score-.45)/.30,0,1)
     close*=strength*clamp((.75-opening)/.36,0,1)
     if(isolated&&!confirmed)close=0
   }
   if(confirmed){
     const amount=clamp((.53-opening)/.16,0,1)
     close=Math.max(close,gap+(1-gap)*amount)
   }
   closure[i===0?-1:1]=obscured?0:close
   return e.closed
 })
 // Require continuous bilateral effort. A blink can briefly spike every score.
 const squint=Math.min(b.eyeSquintLeft,b.eyeSquintRight)
 const brow=Math.min(b.browDownLeft,b.browDownRight)
 const nose=Math.min(b.noseSneerLeft,b.noseSneerRight)
 const both=states.every(Boolean)
 // Require sustained bilateral tension, never duration alone for a blink.
 const effort=(squint>.28&&(brow>.17||nose>.13))||squint>.54||brow>.38||nose>.32
 if(!both||now-lastSample>220){
   since=null;squeezed=crossed=false
 }
 if(both&&!squeezed){
   if(effort)since??=now
   else since=null
   if(since!==null&&now-since>=215)squeezed=true
 }
 if(squeezed&&((now-since>=580&&nose>.23)||(now-since>=950&&effort)))crossed=true
 lastSample=now
 return {closure,squeezed,crossed,'-1':states[0],1:states[1],opening:Math.max(...ratios.map((r,i)=>r/lids[i].base))}
}
// A sample is measured in face widths. Keep the last reference frame when
// a moving hand briefly covers the face.
export function locateHands(palms,p,ratio,prev,time,labels=[]){
 const old=prev.filter(h=>time-h.time<.29)
 const ref=old[0]?.ref
 const raw=p?{x:(p[234].x+p[454].x)*.5,y:p[1].y,
   span:Math.max(.11,Math.hypot(p[33].x-p[263].x,ratio*(p[33].y-p[263].y),p[33].z-p[263].z))}:null
 const anchor={...(raw||ref||{x:.5,y:.5,span:.22})}
 if(raw&&ref){
   for(const k of ['x','y','span']){
     const mix=1-Math.exp(-clamp(time-ref.time,.01,.15)*(k==='span'?8:16))
     anchor[k]=ref[k]+mix*(raw[k]-ref[k])
   }
 }
 anchor.time=time
 const points=palms.map((q,j)=>{
   // The palm centre is less sensitive to finger motion than the fingertips.
   const palm=k=>(q[0][k]*2+q[5][k]+q[9][k]+q[13][k]+q[17][k])/6
   const u=palm('x'),w=palm('y')
   const dx=(anchor.x-u)/anchor.span,dy=(w-anchor.y)*ratio/anchor.span
   const sx=q[0].x-u,sy=(q[0].y-w)*ratio
   const tilt=sx/Math.max(.015,Math.hypot(sx,sy))
   const category=labels[j]?.[0]
   const label=category?.score>.78?category.categoryName:null
   return {dx,dy,tilt,time,ref:anchor,label}
 })
 if(!points.length)return old
 function cost(q,side){
   const h=old.find(a=>a.side===side)
   if(!h)return 1.12+Math.max(0,-q.dx*side)*.64
   const age=Math.min(.08,time-h.time)
   const distance=Math.hypot(h.dx+h.vx*age-q.dx,h.dy+h.vy*age-q.dy)
   const match=h.label&&q.label?(h.label===q.label?-.64:.67):0
   return Math.min(1.45,distance)+match+Math.max(0,-q.dx*side)*.14
 }
 const total=i=>cost(points[0],i)+(points[1]?cost(points[1],-i):0)
 const first=total(-1)<total(1)?-1:1
 const next=points.map((q,j)=>{
   const side=j?-first:first,h=old.find(a=>a.side===side)
   if(!h)return {...q,side,vx:0,vy:0}
   const dt=clamp(time-h.time,.012,.16)
   const d=Math.hypot(q.dx-h.dx,q.dy-h.dy)
   // Strong filtering near rest, low delay on deliberate motion.
   const rate=7+42*clamp((d-.035)/.24,0,1)
   const alpha=(1-Math.exp(-dt*rate))*Math.min(1,(.15+dt*17)/Math.max(d,.001))
   const dx=h.dx+(q.dx-h.dx)*alpha,dy=h.dy+(q.dy-h.dy)*alpha
   const velocity=(value,last,v)=>{
     const speed=clamp((value-last)/dt,-12,12)
     if(time-h.time>.15)return 0
     return speed*v<0?speed*.68:v+(speed-v)*(1-Math.exp(-dt*23))
   }
   const tilt=h.tilt+(q.tilt-h.tilt)*(1-Math.exp(-dt*11))
   // Keep a short timestamped history per hand, never the entire track.
   const samples=(h.samples||[h]).filter(s=>time-s.time<.18)
   samples.push({time,dx,dy,tilt})
   return {...q,side,dx,dy,tilt,samples,vx:velocity(dx,h.dx,h.vx),vy:velocity(dy,h.dy,h.vy)}
 })
 return next.concat(old.filter(h=>!next.some(a=>a.side===h.side)))
}

// Render just behind the camera. Interpolate real samples instead of
// extrapolating past a reversal and snapping back on the next frame.
function sampleAt(hand,t){
 const samples=hand?.samples
 if(!samples?.length)return hand
 if(t<=samples[0].time)return samples[0]
 for(let i=1;i<samples.length;i++){
   const a=samples[i-1],b=samples[i]
   if(t>b.time)continue
   const u=(t-a.time)/(b.time-a.time)
   return {dx:a.dx+(b.dx-a.dx)*u,dy:a.dy+(b.dy-a.dy)*u,tilt:a.tilt+(b.tilt-a.tilt)*u}
 }
 return hand
}
export function armMotion(a,hand,side,now,dt){
 hand=sampleAt(hand,now-.044)
 const u=hand?hand.dx*side:1
 const y=hand?hand.dy:1
 const tilt=(hand?.tilt??0)*side
 const reach=Math.hypot(.54,Math.max(0,u-.72))
 // Preserve high waves. Spread the lower half of the frame over a
 // downward arc so hands at chest height can still change direction.
 const height=y<=0?y:y/(1+.85*y)
 const angle=hand?clamp(Math.atan2(-height,reach)-tilt*.29,-1.08,1.32):a.angle
 const lift=hand?clamp(1-.14*Math.max(0,y-.64),.78,1):0
 // Analytic critical damping gives continuous velocity at reversals.
 for(const [key,target,rate] of [['angle',angle,33],['lift',lift,hand?31:19],['tilt',tilt,29]]){
   const delta=(a[key]??0)-target,v=a[key+'Speed']??0
   const k=v+rate*delta,decay=Math.exp(-rate*dt)
   a[key]=target+(delta+k*dt)*decay
   a[key+'Speed']=(v-rate*k*dt)*decay
 }
 a.lift=clamp(a.lift,0,1)
 return a
}
