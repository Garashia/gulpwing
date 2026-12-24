// The s axis points north, in the opposite direction to Three's Z.
// Every marked straight connects two flat corners via an optional incline.
import {courses} from './courses.js'
export {courses}
export const clamp=(n,l=0,h=1)=>Math.max(l,Math.min(h,n))
export const key=(x,s)=>Math.round(x)+100*Math.round(s)
export function island(world){
  const level=courses[world], cells=new Map(), gems=[], pads=[], turns=[], rails=[], checks=[], segments=[]
  const cell=(x,s)=>cells.get(key(x,s))
  const floor=(x,s)=>{
    const c=cell(x,s)
    return c ? c.h+(s-c.s)*c.slope : -99
  }
  // Stamp level junctions after the slopes so repeated lanes share the same seam.
  let total=0
  level.path.slice(1).forEach(([xx,ss,hh],i)=>{
    const [x,s,h]=level.path[i], len=Math.abs(xx-x)+Math.abs(ss-s)
    const dx=(xx-x)/len,ds=(ss-s)/len,r=level.widths[i]>>1
    const gap=level.gaps.find(g=>g[0]===i)
    const rise=(hh-h)/(len-5)
    segments.push({x,s,dx,ds,len,width:level.widths[i],offset:total})
    total+=len
    turns.push({x,s,h,dx,ds})
    if(level.checks.includes(i))checks.push({x,s,h})
    for(let j=0;j<=len;j++){
      const cx=x+dx*j,cs=s+ds*j
      if(gap && j>=gap[1]&&j<gap[1]+gap[2])continue
      const y=h+clamp((j-2.5)/(len-5))*(hh-h)
      const slope=j>2&&j<len-2?rise*ds:0
      for(let k=-r;k<=r;k++){
        const tx=cx+ds*k,ts=cs+dx*k
        cells.set(key(tx,ts),{x:tx,s:ts,h:y,slope})
      }
      if(gap && j===gap[1]-2)pads.push({x:cx,s:cs,dx,ds,y,r,spring:true})
      else if(level.boost.some(([a,b])=>a===cx&&b===cs))pads.push({x:cx,s:cs,dx,ds,y,r})
      if(j>=2&&j<len-1 && (j%2===0||i===0&&j===3) && !level.enemies.some(([a,b])=>Math.hypot(cx-a,cs-b)<1.05))gems.push({x:cx,s:cs,y:y+.68})
    }
    // A striped crash barrier catches momentum at the outside of turns.
    rails.push({x:xx+dx*2.38,s:ss+ds*2.38,h:hh,dx,ds,r:2.5})
  })
  level.path.forEach(([x,s,h],i)=>{
    for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++)
      cells.set(key(x+a,s+b),{x:x+a,s:s+b,h,slope:0})
    if(!i)rails.push({x,s:s-2.38,h,dx:0,ds:-1,r:2.5})
  })
  // Bridge progress interpolates between the two junctions on the main path.
  // Both ends meet flat lanes. Keep their edge cells intact for shared physics.
  for(const [entry,exit,x,width] of level.bridges||[]){
    const a=segments[entry],b=segments[exit]
    const at=leg=>leg.offset+Math.abs(x-leg.x)
    const len=b.s-a.s,low=floor(x,a.s),high=floor(x,b.s),rise=(high-low)/(len-5)
    segments.push({x,s:a.s,dx:0,ds:1,width,len,offset:at(a),scale:(at(b)-at(a))/len})
    turns.push({x,s:a.s,h:low,dx:0,ds:1,shortcut:true},{x,s:b.s,h:high,dx:b.dx,ds:0,shortcut:true})
    for(let j=1;j<len;j++){
      const s=a.s+j,h=low+clamp(j-2.5,0,len-5)*rise
      const slope=j>2&&j<len-2?rise:0
      for(let k=-(width>>1);k<=width>>1;k++){
        if(!cell(x+k,s))cells.set(key(x+k,s),{x:x+k,s,h,slope,shortcut:true})
      }
      if(j>2&&j<len-2&&j%3===0)gems.push({x,s,y:h+.68})
    }
  }
  const [x,s,h]=level.path.at(-1)
  const enemies=level.enemies.map(([x,s,amp,kind,along=0],i)=>({x,s,y:floor(x,s)+.57,amp,kind,along,phase:i*1.9}))
  return {cells,cell,floor,gems,pads,rails,checks,turns,enemies,segments,total,goal:{x,s,h}}
}
export function airway(world){
  const level=courses[world], rings=[],enemies=[],walls=[],length=level.length
  let px=0,py=3,ps=0
  for(const [s,x,y,kind,k] of level.gates){
    rings.push({x:(px+x)/2,y:(py+y)/2,s:(ps+s)/2},{x,y,s:s-2.2})
    walls.push({s,kind,k})
    enemies.push({x,y,s:s+7,amp:1.36,along:0,phase:s,kind:1+((s+world)%2)})
    if(world>0||s>75)enemies.push({x:x>0?-3:3,y:6-y,s:s+12,amp:1,along:0,phase:s,kind:2})
    px=x;py=y;ps=s
  }
  rings.push({x:0,y:3,s:length-6})
  return {rings,enemies,walls,length,goal:{x:0,s:length,h:0}}
}
