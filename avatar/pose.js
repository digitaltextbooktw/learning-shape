const {abs,atan2,hypot,min,max}=Math
const limit=(n,r)=>max(-r,min(r,n))
export function headPose(data,p,aspect){
 // Camera space has Y up, positive Z toward the viewer. Mirror X for the screen.
 const dx=p[263].x-p[33].x,dy=(p[263].y-p[33].y)*aspect
 const span=max(.025,hypot(dx,dy))
 let yaw=atan2(p[33].z-p[263].z,span),roll=-atan2(dy,dx)
 const nx=p[1].x-(p[33].x+p[263].x)/2
 const ny=(p[1].y-(p[33].y+p[263].y)/2)*aspect
 let pitch=atan2((ny*dx-nx*dy)/span-.31*span,.49*span)
 if(data?.length===16){
   const rowMajor=abs(data[11])>abs(data[14])
   const m=(row,col)=>data[rowMajor?row*4+col:col*4+row]
   yaw=atan2(m(2,0),hypot(m(0,0),m(1,0)))
   pitch=atan2(m(2,1),m(2,2))
   roll=atan2(m(1,0),m(0,0))
 }
 return {yaw:limit(yaw*1.06,1.47),pitch:limit(pitch*1.08,1.52),roll:limit(roll,1.43)}
}
