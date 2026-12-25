// The s axis points north, in the opposite direction to Three's Z.
// Every leg connects two flat pads via an optional incline along either axis.
import {courses} from './courses.js'
import {Terrain,clamp,room,mound,ramp,waveDeck} from './terrain.js'
import {fortify} from './fortress.js'
import {rival} from './rivals.js'
export {courses,clamp}
export {key} from './terrain.js'
const {abs,min,max,hypot}=Math

const stamps={room,mound,ramp,wave:waveDeck,
  cut(t,x0,s0,x1,s1,h){for(let x=x0;x<=x1;x++)for(let s=s0;s<=s1;s++)t.remove(x,s,h??t.floor(x,s))},
  flat(t,x0,s0,x1,s1,h,tag){for(let x=x0;x<=x1;x++)for(let s=s0;s<=s1;s++)t.put(x,s,()=>h,{room:true,...tag})}
}

export function island(world){
  const level=courses[world],land=new Terrain()
  const gems=[],pads=[],turns=[],rails=[],checks=[],segments=[],wishes=[]
  let total=0
  // Lay one route. Branches keep the ground they start and end on.
  function lay({path,widths,gaps=[],canal=[],icy=[],gold},main){
    const nodes=path.map(([x,s,h,r=2])=>({x,s,h:h??land.floor(x,s),r}))
    const branch=main?0:nodes.slice(1).reduce((n,b,i)=>n+abs(b.x-nodes[i].x)+abs(b.s-nodes[i].s),0)
    const from=main?0:along(nodes[0]),scale=main?1:(along(nodes.at(-1))-from)/branch
    const stamp=(x,s,height,tag)=>{
      if(main||!land.at(x,s,height(x,s)))land.put(x,s,height,tag)
    }
    let offset=0
    nodes.slice(1).forEach((b,i)=>{
      const a=nodes[i],len=abs(b.x-a.x)+abs(b.s-a.s),dx=(b.x-a.x)/len,ds=(b.s-a.s)/len
      const half=widths[i]>>1,cuts=gaps.filter(g=>g[0]===i),depth=canal.find(c=>c[0]===i)?.[1]||0
      const slack=len-a.r-b.r-1,tag={shortcut:gold,ice:icy.includes(i)}
      const height=(x,s)=>{
        const j=(x-a.x)*dx+(s-a.s)*ds,k=((x-a.x)*ds-(s-a.s)*dx)/(half||1)
        const bank=clamp(min(j-a.r-.5,len-b.r-.5-j)/3)
        return a.h+(b.h-a.h)*clamp((j-a.r-.5)/slack)+depth*bank*k*k
      }
      segments.push({x:a.x,s:a.s,h:a.h,rise:(b.h-a.h)/len,dx,ds,len,width:widths[i],offset:from+offset*scale,scale})
      turns.push({x:a.x,s:a.s,h:a.h,dx,ds,shortcut:gold})
      for(let j=0;j<=len;j++){
        const cx=a.x+dx*j,cs=a.s+ds*j
        if(cuts.some(g=>j>=g[1]&&j<g[1]+g[2]))continue
        const h=height(cx,cs)
        for(let k=-half;k<=half;k++)stamp(cx+ds*k,cs-dx*k,height,tag)
        const cut=cuts.find(g=>j===g[1]-2)
        if(cut){
          // A gap on a climb ends higher than it starts. Throw hard enough to
          // clear the far edge even when the player lets go of the stick.
          const far=2+cut[2],rise=height(a.x+dx*(j+far),a.s+ds*(j+far))-h,t=(far+.04)/7.55
          pads.push({x:cx,s:cs,dx,ds,h,r:half,spring:true,vy:max(9.5,(rise+.3)/t+12.25*t)})
        }
        else if(main&&level.boost.some(([x,s])=>x===cx&&s===cs)&&!pads.some(q=>q.x===cx&&q.s===cs))pads.push({x:cx,s:cs,dx,ds,h,r:half})
        const every=gold?j%3===0&&j>2&&j<len-2:j>=2&&j<len-1&&(j%2===0||main&&i===0&&j===3)
        if(every)wishes.push({x:cx,s:cs,h})
      }
      if(main)rails.push({x:b.x+dx*(b.r+.38),s:b.s+ds*(b.r+.38),h:b.h,dx,ds,r:b.r+.5})
      offset+=len
    })
    nodes.forEach(({x,s,h,r},i)=>{
      if(!main&&(!i||i===nodes.length-1))return
      for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++)stamp(x+a,s+b,()=>h,gold&&{shortcut:true})
      if(main&&level.checks.includes(i))checks.push({x,s,h,r:max(2,r)})
    })
    if(main)total=offset
    return nodes
  }
  // Nearest point of the main road, as a distance from its start.
  function along({x,s}){
    let best=Infinity,at=0
    for(const a of segments.filter(a=>a.main)){
      const d=clamp((x-a.x)*a.dx+(s-a.s)*a.ds,0,a.len),gap=hypot(x-a.x-a.dx*d,s-a.s-a.ds*d)
      if(gap<best){best=gap;at=a.offset+d}
    }
    return at
  }
  const route=lay(level,true)
  for(const a of segments)a.main=true
  const start=route[0]
  rails.push({x:0,s:-start.r-.38,h:start.h,dx:0,ds:-1,r:start.r+.5})
  for(const [kind,...args] of level.areas||[])stamps[kind](land,...args)
  for(const branch of level.branches||[])lay(branch,false)
  for(const lift of level.lifts||[])land.addLift(lift)
  land.tick(0)
  // Barriers only close off the open sea, never a room or a branch beyond them.
  const walls=rails.filter(r=>{
    for(let k=-r.r+.5;k<=r.r-.5;k++)if(land.at(r.x+.62*r.dx+k*r.ds,r.s+.62*r.ds-k*r.dx,r.h))return false
    return true
  })
  for(const q of pads){
    const c=land.at(q.x,q.s,q.h)
    q.y=c?c.h:q.h
  }
  // Respawn on top of whatever was stamped over a checkpoint.
  for(const c of checks)c.h=land.at(c.x,c.s,c.h)?.h??c.h
  for(const [x,s,h] of level.clocks||[]){
    const y=land.floor(x,s,h)
    gems.push({x,s,y:y+.68,time:10})
  }
  for(const [x,s,h] of level.gems||[])wishes.push({x,s,h:h??land.floor(x,s),chosen:true})
  for(const c of land.tiles())if(c.gem)wishes.push({...c,chosen:true})
  for(const {x,s,h,chosen} of wishes){
    const c=land.at(x,s,h)
    if(!c||c.blink!==undefined||c.wave||!chosen&&(c.wall||c.ledge||abs(c.h-h)>.6))continue
    if(gems.some(g=>g.x===x&&g.s===s&&abs(g.y-c.h)<2))continue
    if(!chosen&&level.enemies.some(([a,b])=>hypot(x-a,s-b)<1.05))continue
    gems.push({x,s,y:c.h+.68})
  }
  const enemies=level.enemies.map(([x,s,amp,kind,along=0,h],i)=>({x,s,y:land.floor(x,s,h)+.57,amp,kind,along,phase:i*1.9,move:rival[kind]}))
  const pipes=(level.pipes||[]).map(points=>({points:points.map(([x,s,h])=>({x,s,y:h}))}))
  const cannons=(level.cannons||[]).map(([x,s,tx,ts])=>({x,s,y:land.floor(x,s),to:{x:tx,s:ts,y:land.floor(tx,ts)}}))
  const {x,s,h}=route.at(-1)
  return Object.assign(land,{gems,pads,rails:walls,checks,turns,enemies,segments,total,route,pipes,cannons,goal:{x,s,h}})
}

export function airway(world){
  const level=courses[world],rings=[],enemies=[],walls=[],length=level.length
  let px=0,py=3,ps=0
  // Rings between two gates give way to those placed by hand in the open sky.
  const placed=level.rings||[]
  for(const [s,x,y,kind,k,move] of level.gates){
    const half=(ps+s)/2
    if(!placed.some(([at])=>abs(at-half)<8))rings.push({x:(px+x)/2,y:(py+y)/2,s:half})
    rings.push({x,y,s:s-2.2})
    walls.push({s,kind,k,move})
    enemies.push({x,y,s:s+7,amp:1.36,along:0,phase:s,kind:1+((s+world)%2)})
    px=x;py=y;ps=s
  }
  const air={rings,enemies,walls,length,goal:{x:0,s:length,h:0},open:level.open||[]}
  rings.push({x:0,y:3,s:length-6})
  for(const [s,x,y] of placed)rings.push({x,y,s})
  rings.sort((a,b)=>a.s-b.s)
  fortify(air,level,world)
  return air
}
