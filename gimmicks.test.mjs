import test from 'node:test'
import assert from 'node:assert/strict'
import {Run, RADIUS} from './game/run.js'
import {courses} from './game/levels.js'
import {press,suction,slimeAt} from './game/gimmicks.js'
import {BLINK,STAIR,LEDGE,Terrain,room,swell} from './game/terrain.js'
import {plan,pilot} from './game/pilot.js'

const dt=1/120, idle={x:0,y:0}

// Exercise production placements and the regular physics step. Remove enemies
// so their movement cannot interfere while waiting for a device's next beat.
function at(kind){
  const world=courses.findIndex(c=>c.machines.some(([k])=>k===kind))
  assert.ok(world>=0,kind+' is missing from the campaign')
  const run=new Run(()=>{},{world})
  const level=run.level
  level.enemies=[]
  const m=level.machines.find(q=>q.kind===kind)
  const p=run.p
  function place(u=0,v=0,part=m){
    p.x=part.x+part.ds*u+part.dx*v
    p.s=part.s-part.dx*u+part.ds*v
    p.y=level.floor(p.x,p.s)+RADIUS
    p.vx=p.vs=p.vy=0
    p.on=true
  }
  place()
  const forward={x:m.dx,y:m.ds}
  const along=()=>p.vx*m.dx+p.vs*m.ds
  const across=()=>p.vx*m.ds-p.vs*m.dx
  return {run,p,m,place,forward,along,across}
}

test('Belt drives in route direction and stops pushing after takeoff',()=>{
  const {run,p,along}=at('belt')
  run.step(dt,idle)
  assert.ok(along()>0 && run.angularVelocity.length()>0)
  p.vx=p.vs=0
  run.step(dt,{...idle,hop:true})
  assert.equal(along(),0)
})

test('Ice preserves more speed than dry ground after releasing input',()=>{
  const {run,m,p,along,place}=at('ice')
  const coast=()=>{
    p.vx=5*m.dx;p.vs=5*m.ds
    for(let i=0;i<12;i++)run.step(dt,idle)
    return along()
  }
  const slippery=coast()
  place(0,2)
  assert.ok(slippery>coast()+1)
})

test('The fan blows across the course, below a jump',()=>{
  const {run,place,across}=at('wind')
  run.step(dt,idle)
  assert.ok(across()<0)
  place()
  run.step(dt,{...idle,hop:true})
  assert.equal(across(),0)
})

test('Magnetic lanes pull from both sides towards the centre line',()=>{
  const {run,place,across}=at('magnet')
  for(const u of [-.4,.4]){
    place(u)
    run.step(dt,idle)
    assert.ok(u*across()<0)
  }
})

test('A bumper rebounds without damage and can be jumped over',()=>{
  const {run,m,p,place,along,forward}=at('bumper')
  place(m.offset,-.7)
  run.step(dt,forward)
  assert.ok(along()<0)
  assert.equal(run.hp,4)
  place(m.offset,-.7)
  p.y+=1;p.on=false
  run.step(dt,forward)
  assert.ok(along()>0)
})

test('The piston contacts the same passing line only on its inward stroke',()=>{
  const {run,m,place,forward,along}=at('piston')
  for(const inward of [false,true]){
    run.time=(inward?.5:1.5)*Math.PI/3.2-dt
    place(m.offset-Math.sign(m.offset),-.5)
    run.step(dt,forward)
    assert.equal(along()<0,inward)
  }
})

test('Pulse tiles launch only while raised, without changing health',()=>{
  const {run,p,place}=at('pulse')
  run.time=1
  run.step(dt,idle)
  assert.ok(p.on)
  place()
  run.time=1.6
  run.step(dt,idle)
  assert.ok(!p.on && p.vy>0)
  assert.equal(run.hp,4)
})

test('A closed shutter stops the marble, its plate opens it, a fall resets it',()=>{
  const {run,m,place,forward,along}=at('lock')
  place(0,1)
  run.step(dt,forward)
  assert.equal(along(),0)
  place(0,-1.6)
  for(let i=0;i<30;i++)run.step(dt,idle)
  assert.equal(m.open,1)
  place(0,1)
  run.step(dt,forward)
  assert.ok(along()>0)
  run.hit(true)
  assert.equal(m.open,0)
  assert.equal(m.hold,0)
})

test('The remote plate opens a shortcut temporarily, never closing on the player',()=>{
  const {run,m,place}=at('door')
  assert.ok(m.key && m.key.kind==='key')
  place(0,0,m.key)
  for(let i=0;i<30;i++)run.step(dt,idle)
  assert.equal(m.open,1)
  assert.ok(m.seconds>=8)
  assert.equal(m.hold,m.seconds)
  for(let i=0;i<(m.seconds+.5)*120;i++){
    place()
    run.step(dt,idle)
  }
  assert.equal(m.hold,0)
  assert.equal(m.open,1)
  for(let i=0;i<60;i++){
    place(0,2)
    run.step(dt,idle)
  }
  assert.equal(m.open,0)
})

// A time at which the clock of a device has the wanted property.
const when=(test,from=0)=>{
  for(let t=from;t<from+20;t+=1/60)if(test(t))return t
  assert.fail('the moment never comes')
}

test('The stamp hurts only a marble below it as it slams, and opens again',()=>{
  const {run,p,m,place,forward,along}=at('press')
  // Resting underneath while it is up is safe.
  run.time=when(t=>press(m,t)===2.3&&press(m,t+.3)===2.3)
  place();run.step(dt,idle)
  assert.equal(run.hp,4)
  for(let i=0;i<240&&run.hp===4;i++){place();run.step(dt,idle)}
  assert.equal(run.hp,3)
  // A lowered stamp is a wall: leaning against it does not hurt.
  run.hp=4
  run.time=when(t=>!press(m,t)&&!press(m,t-.02)&&!press(m,t+.3))
  m.open=0;m.gap=0;run.inv=0
  place(0,-1.2)
  for(let i=0;i<35;i++)run.step(dt,forward)
  assert.equal(run.hp,4)
  const reach=(p.x-m.x)*m.dx+(p.s-m.s)*m.ds
  assert.ok(reach>-1.1&&reach<-.9&&along()<1)
})

test('The hood pulls towards its mouth and rests between two breaths',()=>{
  const {run,m,place,across}=at('vacuum')
  for(const [breathing,test] of [[true,t=>suction(m,t)===1],[false,t=>!suction(m,t)&&!suction(m,t+.1)]]){
    run.time=when(test)
    place()
    for(let i=0;i<6;i++)run.step(dt,idle)
    assert.equal(across()*Math.sign(m.offset)>.2,breathing)
  }
})

test('Slime hurts where it is and leaves the rest of the lane free',()=>{
  const {run,m,place}=at('slime')
  const [u,v]=slimeAt(m,run.time+dt)
  place(-Math.sign(u||1)*(m.width/2-.4),v)
  if(Math.abs(u)>.5){run.step(dt,idle);assert.equal(run.hp,4)}
  const [a,b]=slimeAt(m,run.time+dt)
  place(a,b);run.step(dt,idle)
  assert.equal(run.hp,3)
})

// A small flat test floor under the regular physics.
function on(rows,x=0,s=0){
  const run=new Run(()=>{},{world:0}),land=new Terrain()
  room(land,-4,4,0,rows)
  const L=run.level
  for(const k of ['cells','over','lifts','waves'])L[k]=land[k]
  Object.assign(L,{low:0,enemies:[],machines:[],gems:[],pads:[],rails:[],checks:[]})
  L.tick(0)
  Object.assign(run.p,{x,s,y:L.floor(x,s)+RADIUS,vx:0,vs:0,vy:0,on:true})
  return {run,L,p:run.p}
}
const plain='.........'

test('Stairs roll, a ledge needs a jump and a wall stops even a jump',()=>{
  for(const [tile,hop,passes] of [['1',false,true],['=',false,false],['=',true,true],['#',false,false],['#',true,false]]){
    const {run,p}=on([...Array(3).fill(plain),tile.repeat(9),tile.repeat(9),...Array(4).fill(plain)],0,-3)
    let top=0
    for(let i=0;i<150;i++){
      run.step(dt,{x:0,y:p.s<1?1:0,hop:hop&&p.on&&p.s>-1.4&&p.s<-.4})
      if(p.on)top=Math.max(top,p.y-RADIUS)
    }
    const height={1:STAIR,'=':LEDGE}[tile]
    assert.equal(top>.1,passes,tile+(hop?' with':' without')+' a jump')
    if(top>.1)assert.ok(Math.abs(top-height)<1e-6)
  }
})

test('Mud halves the top speed',()=>{
  const speed=row=>{
    const {run,p}=on(Array(9).fill(row),0,-4)
    for(let i=0;i<90&&p.s<4;i++)run.step(dt,{x:0,y:1})
    return p.vs
  }
  assert.ok(speed('mmmmmmmmm')<.55*speed(plain))
})

test('Vanishing tiles drop the marble, and the two sets overlap in between',()=>{
  const {run,p}=on(Array(9).fill('aaaaaaaaa'))
  let fell=0
  for(let i=0;i<BLINK*120&&!fell;i++){run.step(dt,idle);if(p.y<0)fell=run.time}
  assert.ok(fell>2.4&&fell<3)
  const {L}=on([...Array(4).fill('aaaaaaaaa'),...Array(5).fill('bbbbbbbbb')])
  for(let t=0;t<2*BLINK;t+=.05){
    L.tick(t)
    assert.ok(L.floor(0,2)===0||L.floor(0,-2)===0,'nowhere to stand at '+t)
  }
})

test('Every lift carries a resting marble to its other end',()=>{
  let rides=0
  for(const [world,c] of courses.entries())for(const i of (c.lifts??[]).keys()){
    const run=new Run(()=>{},{world}),L=run.level,p=run.p,l=L.lifts[i]
    L.enemies=[];L.machines=[];L.gems=[]
    // Board just before it departs.
    run.time=when(t=>{L.tick(t);const x=l.x,s=l.s;L.tick(t+.05);return Math.hypot(x-l.from[0],s-l.from[1])<.01&&Math.hypot(l.x-x,l.s-s)>0})
    L.tick(run.time)
    Object.assign(p,{x:l.x,s:l.s,y:l.h+RADIUS,vx:0,vs:0,vy:0,on:true,lift:null})
    for(let k=0;k<l.period*.45*120;k++)run.step(dt,idle)
    assert.ok(p.lift===l&&Math.hypot(p.x-l.to[0],p.s-l.to[1])<.2,'lost the marble on '+c.name)
    assert.ok(Math.abs(p.y-RADIUS-l.to[2])<.05)
    rides++
  }
  assert.equal(rides,2)
})

test('A wave lifts the marble, and the drawn swell is the one it touches',()=>{
  const world=courses.findIndex(c=>c.areas?.some(a=>a[0]==='wave'))
  const run=new Run(()=>{},{world}),L=run.level,p=run.p,w=L.waves[0]
  L.enemies=[];L.machines=[];L.gems=[]
  const x=(w.x0+w.x1)/2,s=Math.round((w.s0+w.s1)/2)
  Object.assign(p,{x,s,y:L.floor(x,s)+RADIUS,on:true})
  let low=9,high=-9
  for(let i=0;i<120*8&&p.on&&p.s>w.s0+1&&p.s<w.s1-1;i++){
    run.step(dt,idle)
    if(!p.on)continue
    assert.ok(Math.abs(p.y-RADIUS-w.h-swell(w,p.s,run.time))<.12)
    low=Math.min(low,p.y);high=Math.max(high,p.y)
  }
  assert.ok(high-low>.3*w.amp)
})

function meet(kind){
  const world=courses.findIndex(c=>c.enemies.some(e=>e[3]===kind))
  const run=new Run(()=>{},{world}),L=run.level,e=L.enemies.find(e=>e.kind===kind)
  L.enemies=[e];L.machines=[]
  return {run,L,e,p:run.p}
}
test('The black marble shoves without hurting and can be knocked into the sea',()=>{
  const {run,L,e,p}=meet(3)
  Object.assign(p,{x:e.x-2,s:e.s,on:true});p.y=L.floor(p.x,p.s,e.y+1)+RADIUS
  let shoved=false
  for(let i=0;i<240&&!shoved;i++){run.step(dt,idle);shoved=e.stun>0}
  assert.ok(shoved&&run.hp===4)
  const {score}=run
  p.x-=12
  Object.assign(e,{y:-30,ground:0})
  run.step(dt,idle)
  assert.ok(e.gone)
  assert.equal(run.score,score+500)
})
test('The hopper keeps to solid ground, hurts on contact and lets a marble pass below',()=>{
  const {run,L,e,p}=meet(4)
  let peak=0
  p.x=e.ox+30;p.on=true
  const step=()=>run.critters(dt,idle)
  for(let i=0;i<120*20;i++){
    run.time+=dt;step()
    peak=Math.max(peak,e.y-e.ground)
    if(!e.b)assert.ok(L.floor(e.x,e.s,e.y)>-50)
  }
  assert.ok(peak>1.4)
  Object.assign(p,{x:e.x,s:e.s,y:e.y})
  step()
  assert.equal(run.hp,3)
})

test('No machine, enemy, pickup or checkpoint hangs over the sea',()=>{
  for(const world of courses.keys()){
    const {level:L}=new Run(()=>{},{world}),name=courses[world].name+' '
    for(const m of L.machines)assert.ok(L.floor(m.x,m.s,m.y+1)>-50,name+m.kind+' '+m.x+','+m.s)
    for(const g of L.gems)assert.ok(L.at(g.x,g.s,g.y-.68),name+'gem '+g.x+','+g.s)
    for(const c of [...L.checks,L.goal])assert.ok(L.floor(c.x,c.s,c.h+1)>-50,name+'check')
    for(const e of L.enemies)assert.ok(L.floor(e.x,e.s,e.y)>-50,name+'enemy '+e.x+','+e.s)
    // Every pickup can be reached from the start, one islet only by a jump.
    const far=L.gems.filter(g=>!plan(L,{x:0,s:0,y:RADIUS},{x:g.x,s:g.s,h:g.y-.68}))
    assert.deepEqual(far.map(g=>[g.x,g.s]),world?[]:[[-6,13],[-6,14],[-6,15]],name+'unreachable')
  }
})

test('The bonus islet beside the first bend is one running jump away',()=>{
  const run=new Run(()=>{},{world:0}),{p,level:L}=run
  L.enemies=[]
  Object.assign(p,{x:1,s:14,y:L.floor(1,14)+RADIUS})
  // Let go of the stick above the islet, as it is only three tiles wide.
  for(let i=0;i<260&&!(p.on&&p.x<-4.6);i++)run.step(dt,{x:p.x<-4?.6:-1,y:0,hop:p.on&&p.x<-2.7})
  assert.ok(p.on&&p.x<-4.6&&run.hp===4)
  for(let i=0;i<40;i++)run.step(dt,{x:-1,y:0,brake:true})
  assert.ok(p.on&&L.gems.some(g=>g.x===-6&&g.gone))
})

test('A clock on the way adds ten seconds, up to the limit',()=>{
  let clocks=0
  for(const [world,c] of courses.entries())for(const i of (c.clocks??[]).keys()){
    const run=new Run(()=>{},{world}),g=run.level.gems.filter(g=>g.time)[i],{total}=run.stats
    assert.equal(total,run.level.gems.filter(g=>!g.time).length)
    const drive=pilot({route:()=>({through:{x:g.x,s:g.s,h:g.y-.68}})})
    let gained=0
    for(let k=0;k<70*60&&!gained;k++){
      const before=run.clock
      run.step(1/60,drive(run))
      if(run.clock>before)gained=run.clock-before
    }
    assert.ok(g.gone&&gained>9.9,'missed the clock on '+c.name)
    clocks++
  }
  assert.ok(clocks>=4)
})
