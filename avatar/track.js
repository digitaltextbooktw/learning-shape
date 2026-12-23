// 鏡頭追蹤：取自「我的分身」第 17 版的 avatar.js，只留下讀臉、讀手的部分。
// 身體由各分頁自己畫，這裡只輸出眼睛、嘴巴、手和頭部方向的數值。
// 鏡頭影像只在瀏覽器內處理。
import {readFace,irisGaze,cornerDrop} from './expression.js'
import {headPose} from './pose.js'
import {eyes,resetEyes,locateHands} from './gestures.js'
const {abs,min,max}=Math,clamp=(n,a=-1,b=1)=>max(a,min(b,n)),now=()=>performance.now()/1000
const here=name=>new URL(name,import.meta.url).href
export const live={target:{},hands:[],seen:-10,running:false,simple:false}
let ui={label(){},info(){}}
const video=document.createElement('video')
video.muted=true;video.playsInline=true;video.setAttribute('playsinline','')
video.style.cssText='position:fixed;left:0;top:0;opacity:0;pointer-events:none;width:1px;height:1px'
document.body.append(video)

let mouthFrames=0,opened=false
function expression(jaw,gap){
 if(!(gap>.092 && jaw>.14)){
   opened=false
   mouthFrames=0
 }else if(!opened){
   mouthFrames=gap>.145 && jaw>.24 ? mouthFrames+1 : 0
   opened=mouthFrames>=2
 }
 return {open:opened?clamp((gap-.055)*2.65,.2,1):0}
}
function lipGap(p,ratio){
 // Measure separation perpendicular to the mouth, ignoring lateral shifts.
 const dx=p[291].x-p[61].x,dy=(p[291].y-p[61].y)*ratio
 const width=Math.hypot(dx,dy)
 if(width<.015)return 0
 const face=Math.hypot(p[33].x-p[263].x,(p[33].y-p[263].y)*ratio,p[33].z-p[263].z)
 function gap(a,b){
   return max(0,dx*(p[b].y-p[a].y)*ratio-dy*(p[b].x-p[a].x))/width
 }
 const gaps=[gap(82,87),gap(13,14),gap(312,317)].sort((a,b)=>a-b)
 return gaps[1]/max(width,face*.46)
}
let lastVideoTime=-1
let stream,face,hand,models,session=0
let worker,job,workerReady=false
async function startHands(){
 if(!globalThis.Worker||!globalThis.OffscreenCanvas||!globalThis.createImageBitmap)return false
 return new Promise(resolve=>{
   let timer
   function fallback(){
     clearTimeout(timer);worker?.terminate();worker=null;job=null;workerReady=false
     resolve(false)
   }
   try{
     worker=new Worker(here('./hand-worker.js'))
     worker.onerror=fallback
     worker.onmessage=({data})=>{
       if(data.failed)return fallback()
       if(data.ready){clearTimeout(timer);workerReady=true;resolve(true);return}
       const sample=job;job=null
       if(sample&&sample.id===session)applyHands(data,sample)
     }
     timer=setTimeout(fallback,45000)
     worker.postMessage({})
   }catch{fallback()}
 })
}
function applyHands(data,{p,ratio,time}){
 live.hands=locateHands(data.landmarks,p,ratio,live.hands,time/1000,data.handedness)
}
function sampleHands(id,p){
 if(job)return
 const sample={id,p,ratio:video.videoHeight/video.videoWidth,time:performance.now()}
 if(worker&&!workerReady)return
 if(worker){
   job=sample
   createImageBitmap(video).then(bitmap=>{
     if(id!==session||!worker){bitmap.close();job=null;return}
     worker.postMessage({bitmap,time:sample.time},[bitmap])
   }).catch(()=>{worker?.terminate();worker=null;job=null;workerReady=false;handLoading=false})
 }else if(hand){
   applyHands(hand.detectForVideo(video,sample.time),sample)
 }else if(!handLoading){
   handLoading=true
   makeHand().then(value=>{hand=value}).catch(()=>{handLoading=false})
 }
}
let makeHand,handLoading=false
async function loadModels(){
 const {FilesetResolver,FaceLandmarker,HandLandmarker}=await import('./vision_bundle.mjs')
 const files=await FilesetResolver.forVisionTasks(here('./wasm'))
 const options=name=>({baseOptions:{modelAssetPath:here('./'+name+'.task')},runningMode:'VIDEO'})
 face=await FaceLandmarker.createFromOptions(files,{...options('face'),outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true})
 makeHand=()=>HandLandmarker.createFromOptions(files,{...options('hand'),numHands:2,minHandDetectionConfidence:.40,minHandPresenceConfidence:.42})
 // 臉先開始跑，手部模型在背景載入，載好再接上
 handLoading=true
 startHands().then(ok=>ok?null:makeHand().then(value=>{hand=value})).catch(()=>{handLoading=false})
}
// 鏡頭按鈕一出現就先下載模型，按下去時不用再等
export function preload(){models??=loadModels().catch(e=>{models=null;throw e});models.catch(()=>{})}
export function stop(msg=''){
 session++;live.target.open=0;expression(0,0);resetEyes();live.target.face=null;live.running=false;live.simple=false
 stream?.getTracks().forEach(a=>a.stop());video.srcObject=null;live.hands=[];live.seen=-10
 ui.info(msg);ui.label('開啟鏡頭')
}
function track(id){
 if(session!==id)return
 try{
  if(video.readyState>=2 && video.currentTime!==lastVideoTime){
   lastVideoTime=video.currentTime
   const result=face.detectForVideo(video,performance.now()),p=result.faceLandmarks[0]
   if(p){
    const b=Object.fromEntries(result.faceBlendshapes[0].categories.map(a=>[a.categoryName,a.score]))
    const ratio=video.videoHeight/video.videoWidth
    const pose=headPose(result.facialTransformationMatrixes?.[0]?.data,p,ratio)
    const center=(a,b,k)=>(p[a][k]+p[b][k])/2
    live.target={x:clamp((.5-center(234,454,'x'))*3.4),y:clamp((center(234,454,'y')-.5)*3.2),...pose,
     face:readFace(b,eyes(p,b,ratio),pose,irisGaze(p,ratio),cornerDrop(p,ratio)),
     pucker:clamp(b.mouthPucker+.55*b.mouthFunnel,0,1),
     ...expression(b.jawOpen,lipGap(p,ratio))}
    live.seen=now()
    ui.info('')
   }else{live.target.open=0;expression(0,0);resetEyes();live.target.face=null;if(now()-live.seen>1.3)ui.info('找不到臉')}
   sampleHands(id,p)
  }
  setTimeout(()=>track(id),worker?15:30)
 }catch(e){console.warn(e);simple(id)}
}
function simple(id){live.simple=true;ui.info('簡易模式');motion(id)}
export async function toggle(to){
 if(to)ui=to
 if(live.running)return stop()
 let id=++session;live.running=true;ui.label('取消');ui.info('等待鏡頭權限')
 try{
  const feed=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false})
  if(id!==session){feed.getTracks().forEach(a=>a.stop());return}
  stream=feed;lastVideoTime=-1;previous=null;feed.getVideoTracks()[0].onended=()=>{if(id===session)stop()}
  video.srcObject=feed;await video.play();if(id!==session)return
  ui.info('準備中');ui.label('關閉鏡頭')
  models??=loadModels().catch(e=>{models=null;throw e});await models;if(id!==session)return
  ui.info('');track(id)
 }catch(e){
  if(id===session&&video.readyState>=2)return simple(id)
  if(id===session)stop(e.name==='NotAllowedError'?'鏡頭權限未開啟':video.srcObject?'追蹤載入失敗':'鏡頭無法使用')
 }
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&live.running)stop()})
addEventListener('pagehide',()=>stop())
// Frame differences for devices without WebGL. No frames leave this page.
const tiny=document.createElement('canvas');tiny.width=80;tiny.height=60
const sample=tiny.getContext('2d',{willReadFrequently:true})
let previous
function motion(id){
 if(id!==session)return
 try{
  sample.drawImage(video,0,0,80,60)
  let a=sample.getImageData(0,0,80,60).data,n=0,x=0,y=0
  const groups=[{side:-1,count:0,y:0},{side:1,count:0,y:0}],t=now()
  if(previous)for(let j=0;j<4800;j++){
   let b=j*4+1
   if(abs(previous[b]-a[b])<30)continue
   let dx=40-j%80,dy=Math.floor(j/80)-30
   n++;x+=dx;y+=dy
   if(abs(dx)>18&&dy<29){const g=groups[dx>0?1:0];g.count++;g.y+=dy}
  }
  previous=a
  if(n>28&&n<2600){
   live.seen=t;let gx=clamp(x/n/23),gy=clamp(y/n/20)
   live.target={x:gx,y:gy,gx,gy,roll:gx*.26,open:0}
   for(const g of groups){
    if(g.count<6)continue
    const prior=live.hands.find(h=>h.side===g.side&&t-h.time<.27)
    const y=g.y/g.count/20
    live.hands=live.hands.filter(h=>h.side!==g.side)
    live.hands.push({side:g.side,time:t,dx:1.35*g.side,dy:prior?prior.dy*.42+y*.58:y,vx:0,vy:0,tilt:0})
   }
  }
  setTimeout(()=>motion(id),55)
 }catch{stop('追蹤中斷')}
}
