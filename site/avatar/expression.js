const {max,min,abs}=Math
export function ramp(x,a,b){
 const u=max(0,min(1,(x-a)/(b-a)))
 return u*u*(3-2*u)
}
// Offset of the iris along the local eye axis, independent of head roll.
// Mirror the horizontal axis, just as we do for head motion.
export function irisGaze(p,aspect){
 if(!p?.[473])return 0
 function offset(a,b,k){
   const dx=p[b].x-p[a].x,dy=(p[b].y-p[a].y)*aspect
   return .5-((p[k].x-p[a].x)*dx+(p[k].y-p[a].y)*aspect*dy)/max(.00001,dx*dx+dy*dy)
 }
 const x=(offset(33,133,468)+offset(362,263,473))*.5
 return Math.sign(x)*ramp(abs(x),.026,.095)
}
// Project onto the normal of the mouth line, so tilting the head
// does not make one lowered corner count as two.
export function cornerDrop(p,aspect){
 const l=p[61],r=p[291],top=p[13],bottom=p[14]
 const x=r.x-l.x,y=(r.y-l.y)*aspect
 const dx=(l.x+r.x-top.x-bottom.x)*.5
 const dy=(l.y+r.y-top.y-bottom.y)*.5*aspect
 return (x*dy-y*dx)/max(.0001,x*x+y*y)
}
// Map movements directly to independent lid, iris and mouth controls.
export function readFace(b,closed,pose,iris=0,drop=0){
 const avg=k=>((b[k+'Left']||0)+(b[k+'Right']||0))*.5
 const smile=ramp(avg('mouthSmile'),.08,.83)
 const inner=ramp(b.browInnerUp||0,.2,.59)
 const downL=b.browDownLeft||0,downR=b.browDownRight||0
 const lowered=.65*avg('browDown')+.35*min(downL,downR)
 const brow=ramp(lowered,.105,.33)
 const frown=avg('mouthFrown')
 const mild=ramp(frown,.03,.15)
 const corners=ramp(drop,.035,.105)*(1-ramp(b.jawOpen||0,.10,.29))
   *(1-ramp(max(abs(pose.pitch||0),abs(pose.yaw)),.28,.67))
 const browLift=ramp(b.browInnerUp||0,.12,.42)
 // A slight downturn with lifted inner brows is enough. Isolated eyebrow
 // movements and speech should keep their existing expressions.
 const sad=max(ramp(frown,.048,.215),mild*browLift,
   corners*max(ramp(frown,.018,.085),browLift))*(1-ramp(smile,.03,.44))
 const pout=max(ramp(frown,.055,.32)*(1-smile),sad)
 // Let a second cue reinforce a light brow movement. A pressed mouth
 // alone still means focus, and lifted inner brows still mean sadness.
 const press=ramp(avg('mouthPress'),.07,.24)
 const nose=ramp(avg('noseSneer'),.055,.22)
 const lip=max(press,ramp(frown,.045,.16),corners*.86)
 const reinforce=ramp(lowered,.06,.15)*max(lip,nose)
 const scrunch=nose*press
 const anger=max(ramp(lowered,.19,.255),reinforce,scrunch)
   *(1-ramp(b.browInnerUp||0,.19,.43))*(1-ramp(smile,.035,.34))
   *(1-ramp(abs(downL-downR),.22,.46))
   *(1-ramp(max(closed.closure[-1],closed.closure[1]),.3,.62))
 // Fade out competing lid angles together so a frown cannot flatten both.
 const worry=max(inner*pout,pout*.78,inner*brow,sad*.96)*(1-smile)*(1-brow*(1-inner))*(1-anger)
 const wide=ramp(avg('eyeWide')+.078*inner,.08,.29)
 const soft=inner*(1-brow)*(1-pout)*(1-smile)*(1-wide)
 const furrow=max(brow*(1-worry)*(1-smile),anger)
 const front=1-ramp(abs(pose.yaw),.32,.86)
 const gaze=((b.eyeLookInLeft||0)+(b.eyeLookOutRight||0)-(b.eyeLookOutLeft||0)-(b.eyeLookInRight||0))*.5
 const look=Math.sign(gaze)*ramp(abs(gaze),.045,.235)
 // Prefer actual iris movement when the two estimates disagree.
 const horizontal=iris*look<0?(abs(iris)>.25?iris:look):look+iris*(1-abs(look))
 const glance=horizontal*(1-ramp(abs(pose.yaw),.48,1.02))
 const vertical=avg('eyeLookDown')-avg('eyeLookUp')
 const gazeY=Math.sign(vertical)*ramp(abs(vertical),.105,.355)
 const both=!!(closed[-1]&&closed[1])
 const strain=+(both&&!!closed.squeezed&&!closed.crossed&&smile<.52)
 const cross=+(both&&!!closed.crossed&&smile<.52)
 const faceOn=front*(1-ramp(abs(pose.pitch||0),.35,.7))
 const half=ramp(min(b.eyeBlinkLeft||0,b.eyeBlinkRight||0),.22,.49)*(1-ramp(closed.opening??1,.62,.90))*faceOn
 const squint=ramp(min(b.eyeSquintLeft||0,b.eyeSquintRight||0),.19,.51)
 const focus=max(squint,ramp(avg('mouthPress'),.17,.46)*.82)*(1-smile)*(1-wide)*(1-furrow)*(1-worry)*faceOn
 const diff=(b.browOuterUpLeft||0)-(b.browOuterUpRight||0)+.48*(downR-downL)
 // A smaller brow lift with a tilted head can also produce a questioning look.
 const tilt=ramp(abs(pose.roll),.19,.43)
 const liftDiff=Math.sign(diff)*ramp(abs(diff),.155,.365)
 const tilted=Math.sign(pose.roll)*tilt*ramp(avg('browOuterUp'),.29,.52)*.73
 const ask=(liftDiff+tilted*(1-abs(liftDiff)))*faceOn*(1-furrow)*(1-smile)*(1-wide)*(1-worry)
 const laugh=ramp(smile+.14*avg('cheekSquint'),.49,.86)
 const result={soft,pout,worry,furrow,wide,glance,gazeY,smile,strain,cross,focus}
 for(const i of [-1,1]){
   const lift=-i*ask
   const shut=closed.closure[i]
   const visible=1-ramp(shut,.31,.59)
   result['lift'+i]=lift*visible
   result['upper'+i]=max(.91*furrow,.68*worry,.63*focus,.86*half,-lift*.98)*visible
   result['lower'+i]=max(.63*focus,lift*.94,ramp(smile,.35,.86)*.48,ramp(-gazeY,.31,.83)*.92*faceOn)*visible
   result['close'+i]=max(shut,laugh)
 }
 return result
}
