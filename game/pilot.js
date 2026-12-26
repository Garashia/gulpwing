// A pilot with nothing but the player's own inputs, for the tests and the movie.
// It plans across the real tiles, follows the plan with a stick, and reads the
// same clocks a player can see: stamps, lifts and vanishing floors.
import {press} from './gimmicks.js'
import {opening} from './altitude.js'
import {solid} from './terrain.js'
const {hypot,abs,max,min,sign}=Math

// Dijkstra from the marble to the goal over tiles, springs and optional rides.
export function plan(level,from,to,{avoid}={}){
  const all=[...level.tiles()].filter(c=>!avoid?.(c))
  const known=new Set(all),links=new Map()
  const link=(a,b,cost,via)=>{
    if(!a||!b||!known.has(a)||!known.has(b))return
    if(!links.has(a))links.set(a,[])
    links.get(a).push({to:b,cost,via})
  }
  const edge=c=>[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]].filter(([x,s])=>{
    const n=level.at(c.x+x,c.s+s,c.h)
    return !n||n.h-c.h>.7||n.h-c.h<-1.4
  }).length
  for(const c of all)c.edge??=edge(c)
  for(const c of all){
    for(const [dx,ds] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const {next,drop}=level.side(c,dx,ds)
      if(next&&next.ledge&&drop<-.8&&drop>-1.05)link(c,next,6,'jump')
      if(next&&drop>-.42&&drop<2.4)link(c,next,1+.35*next.edge+(next.blink!==undefined?1:0)+(drop>.5?2:0),drop>.5?'drop':'roll')
    }
  }
  for(const q of level.pads)if(q.spring)for(let k=-q.r;k<=q.r;k++){
    const x=q.x+q.ds*k,s=q.s-q.dx*k
    link(level.at(x,s,q.y),level.at(x+7*q.dx,s+7*q.ds,q.y-.5)??level.at(x+7*q.dx,s+7*q.ds,q.y+1),5,'spring')
  }
  for(const l of level.lifts){
    const [a,b]=[l.from,l.to],d=max(abs(b[0]-a[0]),abs(b[1]-a[1])),dx=(b[0]-a[0])/d,ds=(b[1]-a[1])/d
    const p=level.at(a[0]-dx*(l.half+.6),a[1]-ds*(l.half+.6),a[2]),q=level.at(b[0]+dx*(l.half+.6),b[1]+ds*(l.half+.6),b[2])
    link(p,q,12,l);link(q,p,12,l)
  }
  const start=level.cell(from.x,from.s,from.y),goal=level.at(to.x,to.s,to.h)
  // Costs are rounded into buckets, which keeps replanning cheap.
  const best=new Map([[start,0]]),back=new Map(),buckets=[[start]]
  for(let i=0;i<buckets.length;i++)for(const c of buckets[i]||[]){
    const base=best.get(c)
    if(Math.floor(base)!==i)continue
    for(const {to:n,cost,via} of links.get(c)||[]){
      const sum=base+cost
      if(best.has(n)&&best.get(n)<=sum)continue
      best.set(n,sum);back.set(n,{c,via})
      ;(buckets[Math.floor(sum)]??=[]).push(n)
    }
  }
  if(!back.has(goal))return null
  const path=[]
  for(let c=goal;c;c=back.get(c)?.c){
    path.unshift({cell:c,x:c.x,s:c.s,h:c.h,via:back.get(c)?.via})
    if(c===start)break
  }
  return path
}

// The stopovers which take the pilot through one branch of an island: its key if
// a door bars the way, then the spring before its gap or else the middle of its
// longest leg.
export function detour(level,{path,gaps}){
  const legs=path.slice(1).map(([x,s],i)=>({x:(x+path[i][0])/2,s:(s+path[i][1])/2,
    length:abs(x-path[i][0])+abs(s-path[i][1])}))
  const middle=legs.reduce((m,l)=>l.length>m.length?l:m)
  const off=q=>hypot(q.x-middle.x,q.s-middle.s)
  let spring
  if(gaps){
    const [i,d]=gaps[0],[x,s]=path[i],[X,S]=path[i+1]
    const at={x:x+(d-2)*sign(X-x),s:s+(d-2)*sign(S-s)}
    spring=level.pads.find(q=>q.spring&&hypot(q.x-at.x,q.s-at.s)<.1)
  }
  const stop=spring??[...level.tiles()].reduce((m,q)=>off(q)<off(m)?q:m)
  const door=level.machines.find(m=>m.kind==='door'&&legs.some(l=>hypot(m.x-l.x,m.s-l.s)<l.length/2))
  return [door?.key,stop].filter(Boolean).map(({x,s,h,y})=>({x,s,h:h??y}))
}

export function pilot(options={}){
  let level,path,at=0,stuck=0,last=0,visited=0,stops=[],tips=[]
  const choose=run=>{
    level=run.level;at=0;stuck=0
    const {through,use,...route}=options.route?.(run)??{}
    // Rides start at a pipe mouth or on a catapult and take over from there.
    const door=use&&(use.points?.[0]??use)
    stops=door?[{x:door.x,s:door.s,h:door.y}]:[through??[]].flat()
    // Stopovers prove that one particular branch can be crossed. They are
    // visited in order, so a key can be fetched before its door.
    path=null
    let from=run.p
    tips=[]
    for(const [i,q] of stops.slice(visited).entries()){
      const leg=plan(level,from,q,route)
      if(!leg)throw new Error('no route to stop '+(visited+i+1)+' on island '+(run.world+1))
      path=path?[...path,...leg.slice(1)]:leg
      tips[visited+i]=path.length-1
      from={x:q.x,s:q.s,y:q.h+.6}
    }
    if(path){
      const far=use&&(use.points?.at(-1)??use.to)
      const on=plan(level,far?{...far,y:far.y+.6}:from,level.goal,route)
      path=on&&[...path,...on.slice(1)]
    }
    path??=plan(level,run.p,level.goal,route)
    if(!path)throw new Error('no route on island '+(run.world+1)+' from '+run.p.x.toFixed(1)+','+run.p.s.toFixed(1))
  }
  const drive=run=>{
    const {p,target,charge}=run,idle={x:0,y:0}
    if(run.phase!=='play'){if(run.phase==='reset')level=null;return idle}
    const bite=charge===100&&!!target&&!options.peaceful
    if(run.flying)return fly(run,bite)
    const stop=stops[visited]
    if(options.route?.(run)?.use?run.ride&&!visited:stop&&hypot(p.x-stop.x,p.s-stop.s)<1&&abs(p.y-stop.h)<1.5)visited++
    if(level!==run.level){
      if(!p.on)return idle
      choose(run)
    }
    if(run.ride||options.coast&&run.toss)return {...idle,bite}
    // Advance along the plan to the nearest tile within the next few steps.
    let near=Infinity
    for(let i=at,end=min(path.length,at+12,(tips[visited]??Infinity)+1);i<end;i++){
      const q=path[i]
      if(q.via&&q.via!=='roll'&&q.via!=='drop'&&q.via!=='spring'&&i>at&&hypot(q.x-p.x,q.s-p.s)>2.2)break
      const d=hypot(q.x-p.x,q.s-p.s)+abs(q.h+.55-p.y)*.5
      if(d<near-.01){near=d;last=i}
    }
    at=max(at,last)
    if(!p.lift&&(near>3.4&&p.on&&!run.toss||(stuck=hypot(p.vx,p.vs)<.3?stuck+1:0)>150)){choose(run);return idle}
    const next=path[min(path.length-1,at+1)],rides=typeof next.via==='object'
    const ice=p.on&&level.cell(p.x,p.s,p.y)?.ice
    const steer=(q,ease=1)=>{
      const vx=(q.x-p.x)*(ice?3.2:5.5)*ease-p.vx*(ice?.95:.25),vs=(q.s-p.s)*(ice?3.2:5.5)*ease-p.vs*(ice?.95:.25)
      const k=max(1,hypot(vx,vs)/6.9)*6.9
      return {x:vx/k,y:vs/k,bite}
    }
    const hold={x:max(-1,min(1,(path[at].x-p.x)*.9-p.vx*.1)),y:max(-1,min(1,(path[at].s-p.s)*.9-p.vs*.1)),brake:true,bite}
    if(rides&&next.via.from){
      // Board only a lift that rests here, leave only once it rests over there.
      const l=next.via,here=abs(l.x-p.x)+abs(l.s-p.s)
      if(p.lift){
        const d=hypot(next.x-l.x,next.s-l.s)
        return d<l.half+.75&&level.time?steer({x:next.x+sign(next.x-l.x)*(abs(next.x-l.x)>1),s:next.s+sign(next.s-l.s)*(abs(next.s-l.s)>1)}):steer(l,.8)
      }
      const rest=hypot(l.x-path[at].x,l.s-path[at].s)<l.half+.75
      return rest&&here<4?steer(l):hold
    }
    // Ledges need a short run-up and a jump.
    if(path[min(path.length-1,at+1)].via==='jump'){
      const q=path[at+1],a=path[at],back={x:a.x-(q.x-a.x)*.2,s:a.s-(q.s-a.s)*.2}
      const ready=p.on&&hypot(back.x-p.x,back.s-p.s)<.45
      return {...steer(p.on&&!ready?back:q,p.on&&!ready?.7:1),hop:ready}
    }
    // Line up with a narrow bridge before rolling onto it.
    if(p.on&&!ice&&path.slice(at+1,at+4).some(q=>q.cell.edge>4)&&path[at].cell.edge<5){
      const i=path.findIndex((q,i)=>i>at&&q.cell.edge>4),a=path[i-1],b=path[i],dx=b.x-a.x,ds=b.s-a.s
      const off=(p.x-a.x)*ds-(p.s-a.s)*dx,slip=p.vx*ds-p.vs*dx
      if(abs(off)>.2||abs(slip)>1.1)return {...steer({x:a.x-dx*.3,s:a.s-ds*.3},.6),brake:hypot(a.x-p.x,a.s-p.s)<1.2}
    }
    // Look a few tiles ahead, but only along tiles that stay together.
    let aim=min(path.length-1,at+1),span=0
    const reach=ice||path[at].cell.edge>4?2:3
    for(let i=aim+1;i<path.length&&i<=at+reach;i++){
      if(path[i].via!=='roll')break
      const a=path[at],b=path[i],n=max(abs(b.x-a.x),abs(b.s-a.s))
      // Never cut off a turn back, or the stopover at its tip would be missed.
      let clear=n>=max(1,span)
      span=n
      for(let j=1;j<n*2;j++){
        const c=level.at(a.x+(b.x-a.x)*j/n/2,a.s+(b.s-a.s)*j/n/2,a.h)
        if(!c||abs(c.h-a.h)>.8||c.wall||c.edge>4&&c.blink===undefined&&!c.shortcut)clear=false
      }
      if(!clear)break
      aim=i
    }
    const goal=path[aim]
    // Vanishing tiles: step on while the next set has time left.
    for(let i=at+1;i<=min(path.length-1,at+2);i++){
      const c=path[i].cell,from=path[at].cell
      if(c.blink===undefined||c.blink===from.blink)continue
      if(![.05,.25,.5,.7].every(d=>solid(c.blink,run.time+d)))return hold
      break
    }
    for(const m of level.machines){
      if(m.kind!=='press'||abs(p.y-m.y)>2.5)continue
      const v=(p.x-m.x)*m.dx+(p.s-m.s)*m.ds,u=(p.x-m.x)*m.ds-(p.s-m.s)*m.dx
      const q=path[min(path.length-1,at+4)],w=(q.x-m.x)*m.dx+(q.s-m.s)*m.ds
      if(abs(u)>m.width/2+.5||abs(v)<1||abs(v)>3||sign(v)===sign(w)&&abs(w)>.9)continue
      let clear=true
      for(let d=0;d<=.95;d+=.05)if(press(m,run.time+d)<1.25)clear=false
      if(!clear){
        const stop=sign(v)*2.1
        return {x:max(-1,min(1,(m.dx*(stop-v))*.8+m.ds*-u*.5)),y:max(-1,min(1,(m.ds*(stop-v))*.8+m.dx*u*.5)),brake:true,bite}
      }
    }
    const hop=p.on&&!run.bite&&!bite&&target&&target.kind<3&&hypot(target.x-p.x,target.s-p.s)<2.3&&
      !level.pads.some(q=>q.spring&&hypot(q.x-p.x,q.s-p.s)<3.9)&&path.slice(at,at+7).every(q=>q.via==='roll'&&!q.cell.stair&&q.cell.blink===undefined)&&
      !level.machines.some(m=>m.kind==='press'&&hypot(m.x-p.x,m.s-p.s)<6)&&path[at].cell.edge<3
    return {...steer(goal),hop}
  }
  Object.defineProperty(drive,'visited',{get:()=>visited})
  return drive
  function fly(run,bite){
    const {p,level:L}=run
    const wall=L.walls.find(w=>w.s>p.s-.6),ring=L.rings.find(g=>!g.gone&&p.s<=g.s+.4&&!g.bonus)
    let x=0,y=3
    const near=wall&&(wall.s-p.s)/p.vs<1.05
    if(near){
      const eta=max(0,(wall.s-p.s)/p.vs),o=opening(wall,run.time+eta)
      const l=max(-5.2,o.left+.15),r=min(5.2,o.right-.15),b=max(.9,o.bottom+.15),t=min(5.8,o.top-.15)
      const aim=ring&&ring.s<wall.s?ring:{x:p.x,y:p.y}
      x=max(l,min(r,aim.x));y=max(b,min(t,aim.y))
    }else if(ring){x=ring.x;y=ring.y}
    else if(L.boss?.on){x=L.boss.x+1.5*Math.cos(L.boss.t*.72);y=2.8}
    const near2=!near&&!ring?L.shots.find(q=>q.s-p.s<5&&q.s>p.s&&hypot(q.x-p.x,q.y-p.y)<1.5):null
    if(near2)x+=p.x>near2.x?2.4:-2.4
    const axis=d=>max(-1,min(1,d*2.4))
    return {x:axis(x-p.x-.1*p.vx),y:axis(y-p.y-.09*p.vy),fire:run.charge<100||!!L.boss?.on,bite}
  }
}
