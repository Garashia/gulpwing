// The s axis points north, in the opposite direction to Three's Z.
// Every marked straight connects two flat corners via an optional incline.
export const courses=[
  {
    name:'コーラル湾',flight:'青空水道',
    path:[[0,0,0],[0,14,1.9],[11,14,1.9],[11,28,-.3],[1,28,-.3],[1,45,1.5]],
    widths:[5,5,5,5,5],checks:[2,4],gaps:[[4,9,2]],
    enemies:[[0,11,1.3,0],[7,14,1,0,1],[11,21,1.6,1],[5,28,1.2,0,1],[1,42,1.6,1]],
    boost:[[0,4],[11,18]],
    gates:[[23,0,4.3,'low',2.6],[53,-3,3.6,'low',2.8],[86,2,2,'high',3.4],[121,3,4.1,'low',2.6],[157,2,3,'side',-1]],
    length:182
  },
  {
    name:'桜の風車港',flight:'あかね回廊',
    path:[[0,0,0],[0,13,-2],[-11,13,-2],[-11,27,.8],[3,27,.8],[3,39,.8],[-6,39,.8],[-6,55,-1.8]],
    widths:[5,3,5,5,3,3,5],checks:[2,4,6],gaps:[[3,7,2],[6,8,2]],
    enemies:[[0,9,1.5,1],[-6,13,.9,0,1],[-11,19,1.7,2],[-8,27,.85,0,1],[0,27,1.5,1,1],[3,34,1.15,0],[-2,39,1,2,1],[-6,51,1.55,1]],
    boost:[[-11,17],[0,4]],
    gates:[[22,2,1.8,'high',3.1],[46,-2,4.75,'low',3.4],[73,-3,3,'side',1],[98,1,1.6,'high',3],[126,3,4.7,'low',3.4],[155,3,3,'side',-1],[181,-1,2,'high',3.4]],
    length:206
  },
  {
    name:'星降る岬',flight:'月光帰還路',
    path:[[0,0,0],[0,15,2.3],[10,15,2.3],[10,27,.2],[-3,27,.2],[-3,42,2.8],[8,42,2.8],[8,54,-.3],[0,54,-.3],[0,70,1]],
    widths:[3,3,3,5,3,3,5,3,3],checks:[2,4,6,8],gaps:[[0,8,2],[3,7,2],[5,6,2],[8,8,3]],
    enemies:[[0,13,.9,2],[6,15,1,0,1],[10,22,.95,2],[7,27,1.5,1,1],[0,27,1.3,0,1],[-3,34,1,1],[-3,39,1,2],[6,42,1.1,2,1],[8,47,1.65,0],[8,51,1.5,1],[3,54,1.1,2,1],[0,60,1,0],[0,67,.9,2]],
    boost:[[10,19],[8,46]],
    gates:[[21,1,4.8,'low',3.5],[46,-3,2,'side',1],[69,-2,1.3,'high',2.7],[91,2,4.8,'low',3.7],[114,3,2.5,'side',-1],[138,0,1.5,'high',2.8],[161,-3,4.5,'low',3.2],[185,-3,2.4,'side',1],[204,1,1.3,'high',2.7],[228,2,5,'low',3.5]],
    length:255
  }
]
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
    segments.push({x,s,dx,ds,len,offset:total})
    total+=len
    turns.push({x,s,h,dx,ds})
    if(level.checks.includes(i))checks.push({x,s,h})
    for(let j=0;j<=len;j++){
      const cx=x+dx*j,cs=s+ds*j
      if(gap && j>=gap[1]&&j<gap[1]+gap[2])continue
      const y=h+clamp((j-2.5)/(len-5))*(hh-h)
      const slope=j>2&&j<len-2?rise:0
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
