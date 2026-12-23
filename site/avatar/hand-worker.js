// Classic worker so the local vision runtime can load its WASM loader.
let detector
self.onmessage=async({data})=>{
 const {bitmap,time}=data
 try{
   if(!bitmap){
     if(!new OffscreenCanvas(1,1).getContext('webgl2'))throw Error('WebGL2 unavailable')
     const {FilesetResolver,HandLandmarker}=await import('./vision_bundle.mjs')
     const files=await FilesetResolver.forVisionTasks('./wasm')
     detector=await HandLandmarker.createFromOptions(files,{
       baseOptions:{modelAssetPath:'./hand.task'},runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.40,minHandPresenceConfidence:.42
     })
     postMessage({ready:true})
   }else{
     const {landmarks,handedness}=detector.detectForVideo(bitmap,time)
     postMessage({landmarks,handedness})
   }
 }catch{postMessage({failed:true})}
 finally{bitmap?.close()}
}
