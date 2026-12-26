// A beam search over the real game. It saves a run, tries every byte which could
// come next, rewinds, and keeps the most promising few hundred. A branch which
// takes a hit or falls is dropped, so whatever finishes is unhurt.
import {Run} from '../game/run.js'
import {courses} from '../game/levels.js'
import {opening} from '../game/altitude.js'
import {detour} from '../game/pilot.js'
import {STEP,MACRO,REST,BRAKE,HOP,settle,press} from '../game/tape.js'
const {hypot,abs,max,min,round,atan2,PI,ceil}=Math

const legOf=run=>2*run.world+Number(run.flying)
const coast=flying=>flying?12:REST
const idle={x:0,y:0}

// Titles, take-offs and landings ask for no input.
function approach(run){
  while(run.phase!=='play'&&run.phase!=='win')run.step(STEP,idle)
  settle(run)
}
export function playLeg(run,codes,watch){
  approach(run)
  const leg=legOf(run)
  for(let n=0;run.phase==='play'&&legOf(run)===leg;){
    press(run,codes[n/MACRO|0]??coast(run.flying),n)
    watch?.(run)
    if(++n%MACRO===0)settle(run)
  }
}
// The campaign as it stands at the start of a leg.
export function startOf(leg,tapes,emit=()=>{}){
  const run=new Run(emit)
  for(let i=0;i<leg;i++)playLeg(run,tapes[i])
  approach(run)
  if(legOf(run)!==leg)throw new Error('the tapes stop short of leg '+leg)
  return run
}

// ---- Saving and rewinding ----------------------------------------------------
function capture(run){
  const L=run.level
  const objects=[run,run.p,run.stats,L,...L.lifts??[],...L.enemies,...L.checks??[],...L.machines??[],...L.walls??[],...L.targets??[],...run.bullets,...L.shots??[]]
  if(L.boss)objects.push(L.boss)
  if(run.ride)objects.push(run.ride)
  const squads=new Set()
  for(const e of L.enemies)if(e.squad)squads.add(e.squad)
  objects.push(...squads)
  return {objects,copies:objects.map(o=>({...o})),enemies:L.enemies.slice(),bullets:run.bullets.slice(),
    shots:L.shots?.slice(),gone:(L.gems??L.rings).map(g=>g.gone)}
}
function restore(run,save){
  const {objects,copies,gone}=save
  for(let i=0;i<objects.length;i++){
    const o=objects[i],c=copies[i]
    for(const k in o)if(!(k in c))o[k]=undefined
    Object.assign(o,c)
  }
  const L=run.level
  L.enemies=save.enemies.slice()
  run.bullets=save.bullets.slice()
  if(save.shots)L.shots=save.shots.slice()
  const items=L.gems??L.rings
  for(let i=0;i<gone.length;i++)items[i].gone=gone[i]
}

// ---- The road to the goal ----------------------------------------------------
function graph(level,avoid){
  const tiles=[...level.tiles()].filter(c=>!avoid?.(c)),known=new Set(tiles),into=new Map()
  const link=(a,b,cost)=>{
    if(!a||!b||!known.has(a)||!known.has(b))return
    if(!into.has(b))into.set(b,[])
    into.get(b).push([a,cost])
  }
  const step=(c,dx,ds)=>{
    const {next,drop}=level.side(c,dx,ds)
    if(!next)return null
    if(next.ledge&&drop<-.8&&drop>-1.05)return [next,2.5]
    return drop>-.42&&drop<2.4?[next,drop>.5?1.6:1]:null
  }
  for(const c of tiles){
    for(const [dx,ds] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const to=step(c,dx,ds)
      if(to)link(c,to[0],to[1])
    }
    // Corners may be cut where both sides of the corner are floor.
    for(const [dx,ds] of [[1,1],[1,-1],[-1,1],[-1,-1]]){
      const a=step(c,dx,0),b=step(c,0,ds),n=level.at(c.x+dx,c.s+ds,c.h)
      if(a&&b&&n&&abs(a[0].h-c.h)<.6&&abs(b[0].h-c.h)<.6&&abs(n.h-c.h)<.6)link(c,n,1.42)
    }
  }
  for(const q of level.pads)if(q.spring)for(let k=-q.r;k<=q.r;k++){
    const x=q.x+q.ds*k,s=q.s-q.dx*k
    link(level.at(x,s,q.y),level.at(x+7*q.dx,s+7*q.ds,q.y-.5)??level.at(x+7*q.dx,s+7*q.ds,q.y+1),6)
  }
  for(const l of level.lifts){
    const [a,b]=[l.from,l.to],d=max(abs(b[0]-a[0]),abs(b[1]-a[1])),dx=(b[0]-a[0])/d,ds=(b[1]-a[1])/d
    const p=level.at(a[0]-dx*(l.half+.6),a[1]-ds*(l.half+.6),a[2]),q=level.at(b[0]+dx*(l.half+.6),b[1]+ds*(l.half+.6),b[2])
    link(p,q,d+9);link(q,p,d+9)
  }
  // Rides are priced by the ground the marble could have rolled meanwhile.
  for(const pipe of level.pipes){
    const a=pipe.points[0],z=pipe.points.at(-1)
    const length=pipe.points.slice(1).reduce((n,b,i)=>n+hypot(b.x-pipe.points[i].x,b.s-pipe.points[i].s,b.y-pipe.points[i].y),0)
    link(level.at(a.x,a.s,a.y),level.at(z.x,z.s,z.y),(length/11.5+.25)*6.9)
  }
  for(const pad of level.cannons){
    link(level.at(pad.x,pad.s,pad.y),level.at(pad.to.x,pad.to.s,pad.to.y),(1.27+.036*hypot(pad.to.x-pad.x,pad.to.s-pad.s))*6.9)
  }
  const fields=new Map()
  // Distances to one tile from everywhere, and the next tile on the way.
  return function field(target){
    if(fields.has(target))return fields.get(target)
    const dist=new Map([[target,0]]),next=new Map(),heap=[[0,target]]
    const swap=(i,j)=>{const t=heap[i];heap[i]=heap[j];heap[j]=t}
    while(heap.length){
      const [d,c]=heap[0],last=heap.pop()
      if(heap.length){
        heap[0]=last
        for(let i=0;;){
          const l=2*i+1,r=l+1
          let m=i
          if(l<heap.length&&heap[l][0]<heap[m][0])m=l
          if(r<heap.length&&heap[r][0]<heap[m][0])m=r
          if(m===i)break
          swap(i,m);i=m
        }
      }
      if(d>dist.get(c))continue
      for(const [a,cost] of into.get(c)??[]){
        const sum=d+cost
        if(dist.has(a)&&dist.get(a)<=sum)continue
        dist.set(a,sum);next.set(a,c);heap.push([sum,a])
        for(let i=heap.length-1;i;){
          const up=(i-1)>>1
          if(heap[up][0]<=heap[i][0])break
          swap(i,up);i=up
        }
      }
    }
    const result={dist,next}
    fields.set(target,result)
    return result
  }
}

// Ways across an island worth trying: any road, the main road, and each side
// route, pipe and catapult in turn.
export function variants(level,world){
  const c=courses[world],list=[{name:'free'},{name:'main',avoid:q=>q.shortcut}]
  for(const [i,b] of (c.branches??[]).entries())list.push({name:'branch'+i,keyed:true,stops:detour(level,b)})
  for(const [i,pipe] of level.pipes.entries()){
    const [a,z]=[pipe.points[0],pipe.points.at(-1)]
    list.push({name:'pipe'+i,avoid:q=>q.shortcut,stops:[{x:a.x,s:a.s,h:a.y},{x:z.x,s:z.s,h:z.y}]})
  }
  for(const [i,pad] of level.cannons.entries())
    list.push({name:'cannon'+i,avoid:q=>q.shortcut,stops:[{x:pad.x,s:pad.s,h:pad.y},{x:pad.to.x,s:pad.to.s,h:pad.to.y}]})
  return list
}

// Order the stopovers, then add detours until enough crystals lie on the way.
// The margin covers crystals the plan passes and the marble then misses. A
// strict plan stops for every crystal it counts on; a loose one trusts the road.
export function survey(level,variant,margin=1,strict=true){
  const keyed=variant.stops?.length>1&&variant.keyed
  const doors=level.machines.filter(m=>m.kind==='door')
  // Without its key, a door is a wall.
  const shut=c=>doors.some(m=>{
    const v=(c.x-m.x)*m.dx+(c.s-m.s)*m.ds,u=(c.x-m.x)*m.ds-(c.s-m.s)*m.dx
    return abs(v)<.6&&abs(u)<=m.width/2&&abs(c.h-m.y)<1
  })
  const field=graph(level,c=>variant.avoid?.(c)||!keyed&&shut(c))
  const tile=q=>level.at(q.x,q.s,q.h)??level.cell(q.x,q.s,q.h+.6)
  const start=level.cell(0,0,level.route[0].h+.6)
  const goal=tile(level.goal)
  const chain=[...(variant.stops??[]).map(q=>({cell:tile(q),stop:q})),{cell:goal,goal:true}]
  if(chain.some(w=>!w.cell))return null
  const gems=level.gems.filter(g=>!g.time&&!g.bonus)
  const need=ceil(.8*gems.length-1e-9)
  const at=new Map(gems.map(g=>[g,level.at(g.x,g.s,g.y-.68)??level.cell(g.x,g.s,g.y)]))
  const length=(a,b)=>field(b).dist.get(a)??Infinity
  const walk=(a,b)=>{
    const {next}=field(b),path=[a]
    for(let c=a;c!==b&&next.has(c);)path.push(c=next.get(c))
    return path
  }
  function harvest(){
    const got=new Set(),passed=[]
    let from=start,total=0
    for(const w of chain){
      total+=length(from,w.cell)
      const list=[]
      for(const c of walk(from,w.cell))for(const g of gems)if(!got.has(g)&&hypot(g.x-c.x,g.s-c.s)<1&&abs(g.y-.68-c.h)<1.2){
        got.add(g);list.push({cell:c,gem:g})
      }
      passed.push(list)
      from=w.cell
    }
    return {got,passed,total}
  }
  let state=harvest()
  if(!Number.isFinite(state.total))return null
  const target=min(gems.length,need+margin)
  const hopeless=new Set()
  while(state.got.size<target){
    let best=null
    const missing=gems.filter(g=>!state.got.has(g)&&at.get(g)&&!hopeless.has(g))
    for(const g of missing){
      let from=start
      for(const [i,w] of chain.entries()){
        const cost=length(from,at.get(g))+length(at.get(g),w.cell)-length(from,w.cell)
        if(Number.isFinite(cost)){
          // Crystals close to this one would come along.
          const company=missing.filter(o=>hypot(o.x-g.x,o.s-g.s)<4.5).length
          const value=cost/company
          if(!best||value<best.value)best={value,i,g}
        }
        from=w.cell
      }
    }
    if(!best)break
    chain.splice(best.i,0,{cell:at.get(best.g),gem:best.g})
    const next=harvest()
    // A crystal the road's own tiles do not pass close to: leave it out.
    if(!next.got.has(best.g)){chain.splice(best.i,1);hopeless.add(best.g)}
    else state=next
  }
  // Every crystal counted on becomes a stop of its own, so none is skimmed past.
  state=harvest()
  const stops=strict?chain.flatMap((w,i)=>[...state.passed[i].filter(q=>q.gem!==w.gem),w]):chain
  return {field,chain:stops,start,need,total:gems.length,estimate:state.total,reach:state.got.size}
}

// ---- Ground ------------------------------------------------------------------
export function roll(run,variant,{width=120,gemWorth=1.4,limit=1200,margin=1,strict=true}={}){
  const level=run.level,plan=survey(level,variant,margin,strict)
  if(!plan)return {failed:'no route'}
  const {field,chain,need}=plan
  // Distance still to go after reaching each stopover.
  const after=chain.map(()=>0)
  for(let i=chain.length-2;i>=0;i--)after[i]=after[i+1]+(field(chain[i+1].cell).dist.get(chain[i].cell)??0)

  function judge(node){
    const {p}=run
    let {w,c0}=node
    const under=p.on&&!run.ride?level.cell(p.x,p.s,p.y):null
    if(under&&field(chain[w].cell).dist.has(under))c0=under
    for(;w<chain.length-1;w++){
      const q=chain[w]
      const done=q.gem?q.gem.gone:hypot(p.x-q.cell.x,p.s-q.cell.s)<1&&abs(p.y-q.cell.h-.55)<1.6
      if(!done)break
    }
    const f=field(chain[w].cell)
    let h,ux=0,us=0
    if(run.ride){
      const {ride}=run,z=ride.kind==='pipe'?ride.pipe.points.at(-1):ride.pad.to
      const exit=level.at(z.x,z.s,z.y)
      h=(f.dist.get(exit)??60)+(ride.time-ride.t)*6.9
      if(exit)c0=exit
    }else{
      h=f.dist.get(c0)??200
      const next=f.next.get(c0),gem=chain[w].gem
      if(gem&&(c0===chain[w].cell||hypot(gem.x-p.x,gem.s-p.s)<1.8)){
        const d=hypot(gem.x-p.x,gem.s-p.s)
        ux=(gem.x-p.x)/(d||1);us=(gem.s-p.s)/(d||1)
        h=(c0===chain[w].cell?0:h-1)+d*.8
      }else if(next){
        const dx=next.x-c0.x,ds=next.s-c0.s,len=hypot(dx,ds)
        ux=dx/len;us=ds/len
        h-=max(-1,min(len,(p.x-c0.x)*ux+(p.s-c0.s)*us))
      }else if(chain[w].goal){us=1;h=max(0,level.goal.s-p.s)}
    }
    const gems=min(run.stats.items,need+1)
    let score=-(h+after[w])+gemWorth*gems+.16*(p.vx*ux+p.vs*us)
    // Heading for a fall, though not yet fallen.
    if(!p.on&&!run.toss&&!run.ride&&!p.lift&&level.floor(p.x,p.s,p.y)<-50)score-=1.2
    if(p.y<p.ground-1.4&&!run.ride&&!run.toss)score-=3
    return {w,c0,score,ux,us}
  }

  const offsets=[0,1,-1,2,-2,4,-4,6,-6,8,-8,12,-12,16]
  function choices(node){
    const k=(round(atan2(node.us,node.ux)*16/PI)+32)%32
    const at=o=>(k+o+32)%32
    const list=offsets.map(at)
    list.push(REST,REST|BRAKE,at(16)|BRAKE,at(0)|BRAKE,at(5)|BRAKE,at(-5)|BRAKE,at(8)|BRAKE,at(-8)|BRAKE)
    if(node.grounded)list.push(at(0)|HOP,at(2)|HOP,at(-2)|HOP,at(6)|HOP,at(-6)|HOP,REST|HOP)
    return list
  }

  const root={save:capture(run),codes:null,w:0,c0:level.cell(run.p.x,run.p.s,run.p.y),ux:0,us:1,grounded:true,n:0}
  Object.assign(root,judge(root))
  const leg=legOf(run)
  let beam=[root],best=null,short=null
  for(let depth=0;depth<limit&&beam.length&&!best;depth++){
    // Marbles have been at the goal for a while, all too poor to count.
    if(short&&depth>short.depth+25)break
    const seen=new Map()
    for(const node of beam){
      for(const code of choices(node)){
        restore(run,node.save)
        let n=node.n
        for(let k=0;k<MACRO&&run.phase==='play';k++,n++)press(run,code,n)
        if(run.stats.hurt||run.resets||legOf(run)!==leg)continue
        const codes={code,up:node.codes}
        if(run.phase!=='play'){
          if(run.stats.items>=need){
            if(!best||n<best.n||n===best.n&&run.stats.items>best.items)best={n,items:run.stats.items,codes}
          }else if(!short||run.stats.items>short.items)short={depth:short?.depth??depth,items:run.stats.items}
          continue
        }
        settle(run)
        const verdict=judge(node)
        const {p}=run
        const key=round(p.x*2.5)+','+round(p.s*2.5)+','+round(p.y*1.5)+','+round(p.vx*.8)+','+round(p.vs*.8)+','+run.stats.items+','+verdict.w+(run.ride?'r':'')
        const old=seen.get(key)
        if(!old||old.score<verdict.score)seen.set(key,{...verdict,codes,n,grounded:p.on,parent:node,code})
      }
    }
    // Keep the best, but not all in one spot: somebody has to wait for the press.
    const ranked=[...seen.values()].sort((a,b)=>b.score-a.score),crowd=new Map(),next=[]
    for(const child of ranked){
      if(next.length>=width)break
      restore(run,child.parent.save)
      let n=child.parent.n
      for(let k=0;k<MACRO&&run.phase==='play';k++,n++)press(run,child.code,n)
      settle(run)
      const spot=round(run.p.x/1.5)+','+round(run.p.s/1.5)+','+run.stats.items
      const count=crowd.get(spot)??0
      if(count>=max(4,width/12))continue
      crowd.set(spot,count+1)
      child.save=capture(run)
      delete child.parent
      next.push(child)
    }
    beam=next
  }
  restore(run,root.save)
  if(!best&&short)return {failed:'arrived with '+short.items+' crystals of '+need,short:need-short.items}
  if(!best)return {failed:beam.length?'out of time':'every branch was lost'}
  return {codes:unwind(best.codes),steps:best.n,items:best.items,need,total:plan.total,estimate:plan.estimate}
}
function unwind(link){
  const out=[]
  for(;link;link=link.up)out.push(link.code)
  return out.reverse()
}

// ---- Air ---------------------------------------------------------------------
export function fly(run,{width=70,calm=1}={}){
  const level=run.level,leg=legOf(run)
  const rings=level.rings.filter(g=>!g.bonus),walls=level.walls
  function judge(){
    const {p,time,stats}=run,b=level.boss
    let score=100*stats.items+100*stats.targets+25*stats.foes+min(100,run.fuel)*.6
    if(b)score+=60*(b.max-b.hp)+(b.gone&&!b.left?400:0)
    let near=2
    for(const g of level.rings){
      if(g.gone||g.s<p.s-.6)continue
      const d=g.s-p.s
      if(d>40)break
      score-=(g.bonus?2:7)*hypot(g.x-p.x,g.y-p.y)/(1+d/5)
      if(!--near)break
    }
    let ahead=null
    for(const t of level.targets)if(!t.gone&&t.s>p.s+1&&t.s<p.s+30&&(!ahead||t.s<ahead.s))ahead=t
    if(ahead)score-=(abs(ahead.x-p.x)*5+max(0,p.y-ahead.height+.25)*5)/(1+(ahead.s-p.s)/10)
    const wall=walls.find(q=>q.s>p.s-.6)
    if(wall){
      const d=max(0,wall.s-p.s),o=opening(wall,time+d/run.flightSpeed)
      const l=max(-5.3,o.left+.2),r=min(5.3,o.right-.2),low=max(.9,o.bottom+.2),high=min(5.8,o.top-.2)
      score-=22*hypot(max(0,l-p.x,p.x-r),max(0,low-p.y,p.y-high))/(1+d/7)
    }
    if(b?.on)score-=4*(abs(b.x-p.x)+abs(2.8-p.y))
    return score
  }
  const codes=[...Array(25).keys()]
  let beam=[{save:capture(run),codes:null,n:0,last:12}],best=null
  while(beam.length){
    const seen=new Map()
    for(const node of beam){
      for(const code of codes){
        restore(run,node.save)
        let n=node.n
        for(let k=0;k<MACRO&&run.phase==='play';k++,n++)press(run,code,n)
        if(run.stats.hurt||run.resets||legOf(run)!==leg)continue
        const move=abs(code%5-node.last%5)+abs((code/5|0)-(node.last/5|0))
        const link={code,up:node.codes}
        const tidy=calm*(move*.8+abs(code%5-2)*.3+abs((code/5|0)-2)*.3)
        const tally=(node.tally??0)+tidy
        if(run.phase!=='play'){
          const value=100*run.stats.items+100*run.stats.targets+(run.stats.boss?2000:0)+25*run.stats.foes-tally*.05
          if(!best||value>best.value)best={value,codes:link,n,items:run.stats.items,targets:run.stats.targets,boss:run.stats.boss}
          continue
        }
        settle(run)
        const score=judge()-tally*.05
        const {p}=run
        const key=round(p.x*2)+','+round(p.y*2)+','+round(p.vx/2)+','+round(p.vy/2)+','+run.stats.items+','+run.stats.targets+','+(level.boss?.hp??0)
        const old=seen.get(key)
        if(!old||old.score<score)seen.set(key,{score,codes:link,n,last:code,tally,parent:node,code})
      }
    }
    if(best)break
    const ranked=[...seen.values()].sort((a,b)=>b.score-a.score),crowd=new Map(),next=[]
    for(const child of ranked){
      if(next.length>=width)break
      restore(run,child.parent.save)
      let n=child.parent.n
      for(let k=0;k<MACRO&&run.phase==='play';k++,n++)press(run,child.code,n)
      settle(run)
      const spot=round(run.p.x)+','+round(run.p.y)
      const count=crowd.get(spot)??0
      if(count>=max(4,width/10))continue
      crowd.set(spot,count+1)
      child.save=capture(run)
      delete child.parent
      next.push(child)
    }
    beam=next
  }
  if(!best)return {failed:'every branch was lost'}
  return {codes:unwind(best.codes),steps:best.n,items:best.items,total:rings.length,
    targets:best.targets,installations:level.targets.length,boss:level.boss?best.boss:null}
}
