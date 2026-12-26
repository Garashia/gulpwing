// Time, fuel, installations, robots, saved games and the instruments.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Run,CLOCK,EXTRA} from './game/run.js'
import {courses} from './game/levels.js'
import {hole,opening,hitsWall,guidance} from './game/altitude.js'
import {BOSS_GAP,exposed} from './game/fortress.js'
import {toGround} from './game/input.js'
import {lessons,upcoming,tutor} from './game/hints.js'
import {store,settings} from './game/settings.js'
import {pilot} from './game/pilot.js'

const dt=1/120,idle={x:0,y:0}
const airways=courses.map((_,world)=>new Run(()=>{},{world,flying:true}).level)
// A quiet stretch of the first airway.
function aloft(world=0){
  const heard=[],run=new Run((e,v)=>heard.push([e,v].join(':')),{world,flying:true}),L=run.level
  L.enemies=[];L.walls=[];L.targets=[];L.rings=[];L.boss=null
  return {run,L,p:run.p,heard}
}

test('Seconds carry over, and running out costs one heart but never the run',()=>{
  const run=new Run(()=>{}),{time}=courses[0]
  assert.equal(run.clock,time)
  run.step(dt,idle)
  assert.ok(Math.abs(run.clock-time+dt)<1e-9)
  run.clock=dt/2
  run.step(dt,idle)
  assert.equal(run.phase,'reset')
  assert.equal(run.clock,EXTRA)
  assert.equal(run.hp,3)
  for(let i=0;i<120&&run.phase==='reset';i++)run.step(dt,idle)
  assert.equal(run.clock,EXTRA,'the clock waits during a respawn')
  // The allowance of the next island is added, up to two digits.
  run.clock=20;run.load(1,false)
  assert.equal(run.clock,Math.min(CLOCK,20+courses[1].time))
  run.clock=90;run.load(2,false)
  assert.equal(run.clock,CLOCK)
  const flying=new Run(()=>{},{world:3,flying:true})
  for(let i=0;i<60;i++)flying.step(dt,idle)
  assert.equal(flying.clock,0,'no clock in the air')
  assert.equal(flying.phase,'play')
})

test('Fuel runs dry on a run without pickups, and tanks and rings refill it',()=>{
  const {run,L,p}=aloft()
  const tank={kind:'tank',x:0,y:.8,s:20,phase:0,height:1.55,r:.98,points:300}
  L.targets=[tank]
  p.y=1.3
  run.fuel=50
  let gained=0
  for(let i=0;i<240&&!tank.gone;i++){const f=run.fuel;run.step(dt,{x:0,y:0,fire:true});gained=run.fuel-f}
  assert.ok(tank.gone&&gained>19&&run.score===300&&run.stats.targets===1)
  for(let i=0;i<120*60&&run.hp===4&&run.phase==='play';i++)run.step(dt,idle)
  assert.equal(run.hp,3,'an empty tank costs a heart')
  assert.ok(run.phase==='play'&&run.fuel===40)
})

test('Turrets aim at the pilot, so a steady course is hit and a turn is not',()=>{
  for(const turn of [false,true]){
    const {run,L,p}=aloft()
    L.targets=[{kind:'turret',x:3,y:.8,s:26,phase:0,height:1.45,r:.95,points:500}]
    p.y=3
    for(let i=0;i<120*4&&run.hp===4;i++)run.step(dt,{x:turn&&L.shots.length?-1:0,y:0})
    assert.equal(run.hp,turn?4:3)
  }
})

test('Shots only hurt the robot while its core is open, a returned missile always does',()=>{
  const world=3,run=new Run(()=>{},{world,flying:true}),L=run.level,p=run.p,b=L.boss
  L.walls=[];L.enemies=[];L.targets=[]
  p.s=b.from+1
  for(let i=0;i<120*3;i++){run.inv=9;run.step(dt,idle)}
  assert.ok(b.on&&Math.abs(b.s-p.s-BOSS_GAP)<.6,'it walks ahead at a fixed distance')
  const {fuel}=run
  for(const open of [true,false]){
    while(exposed(b)!==open||exposed({t:b.t+.2})!==open){run.inv=9;run.step(dt,idle)}
    const hp=b.hp
    run.bullets=[{x:b.x,y:2.8,s:b.s-1}]
    run.step(dt,idle)
    assert.equal(b.hp,hp-open)
  }
  assert.equal(run.fuel,fuel,'the gauge rests during the duel')
  for(let i=0;i<120*8&&!L.enemies.some(e=>e.kind===5&&!e.gone);i++){run.inv=9;run.step(dt,idle)}
  const missile=L.enemies.find(e=>e.kind===5&&!e.gone),hp=b.hp
  Object.assign(missile,{x:p.x,y:p.y,s:p.s+2})
  run.fill(100);run.step(dt,{...idle,bite:true})
  assert.equal(run.bite,missile)
  for(let i=0;i<240&&b.hp>hp-6;i++){run.inv=9;run.bullets=[];run.step(dt,idle)}
  assert.equal(b.hp,Math.max(0,hp-6))
})

test('Shooting down a whole squad pays once for the last fighter',()=>{
  const world=courses.findIndex(c=>c.squads?.length),run=new Run(()=>{},{world,flying:true}),L=run.level
  const squad=L.enemies.find(e=>e.squad).squad,members=L.enemies.filter(e=>e.squad===squad)
  L.enemies=members;L.walls=[];L.targets=[];L.rings=[]
  for(const [i,e] of members.entries()){
    const {score}=run
    run.bullets=[{x:e.x,y:e.y,s:e.s}]
    run.critters(0,idle)
    assert.ok(e.gone)
    assert.equal(run.score-score,300+(i===members.length-1?1000:0))
  }
})

test('A saved crossing resumes with the same score, hearts, charge and seconds',()=>{
  const drive=pilot({route:()=>({avoid:c=>c.shortcut})}),run=new Run(()=>{})
  for(let crossing=0;crossing<3;crossing++){
    const {level}=run
    while(run.level===level)run.step(1/60,drive(run))
    // It passes through localStorage as text.
    const again=new Run(()=>{},JSON.parse(JSON.stringify(run.snapshot())))
    for(const k of ['world','flying','score','hp','charge','eaten','collected','resets','runTime','medals','practice'])
      assert.equal(again[k],run[k],k)
    assert.ok(Math.abs(again.clock-run.clock)<1e-9)
    assert.equal(again.phase,'play')
  }
})

test('Each wall has room for the aircraft, now and while its opening moves',()=>{
  let walls=0,moving=0
  for(const [world,L] of airways.entries())for(const w of L.walls){
    for(let t=0;t<(w.move?w.move[2]:1);t+=.1){
      const o=opening(w,t),[l,r,b,h]=hole(w,t),at=courses[world].flight+' '+w.s
      const left=Math.max(o.left,-5.45),right=Math.min(o.right,5.45),low=Math.max(o.bottom,.8),high=Math.min(o.top,5.9)
      assert.ok(right-left>.8&&high-low>.8,'too tight: '+at)
      assert.ok(r-l>1.5&&h-b>1.2,at)
      // The scope, the altitude band and the collision agree along the edges.
      const middle={x:(left+right)/2,y:(low+high)/2}
      assert.ok(!hitsWall(middle,w,t)&&guidance(middle,w,t).safe)
      for(const p of [{...middle,x:left-.02},{...middle,x:right+.02},{...middle,y:low-.02},{...middle,y:high+.02}]){
        const inside=p.x>=o.left&&p.x<=o.right&&p.y>=o.bottom&&p.y<=o.top
        assert.equal(hitsWall(p,w,t),!inside)
        assert.equal(guidance(p,w,t).safe,inside)
      }
    }
    walls++;if(w.move)moving++
  }
  assert.ok(walls>100&&moving>10)
})

test('Successive rings and gates leave enough time to steer',()=>{
  for(const [world,L] of airways.entries()){
    const run=new Run(()=>{},{world,flying:true})
    let last={x:0,y:3,s:0}
    for(const g of L.rings.filter(g=>!g.bonus)){
      const t=(g.s-last.s)/run.flightSpeed,at=courses[world].flight+' '+g.s
      // Rings have a radius of 1.5, and the aircraft needs a moment to bank.
      assert.ok(Math.abs(g.x-last.x)-1.5<8.5*Math.max(0,t-.12),at)
      assert.ok(Math.abs(g.y-last.y)-1.5<6.9*Math.max(0,t-.12),at)
      last=g
    }
    for(const t of L.targets)assert.ok(!L.open.some(([a,b])=>t.s>a&&t.s<b),'an installation floats at '+t.s)
  }
})

test('Difficulty grows: more walls, more moving ones and a robot every fourth airway',()=>{
  const count=(a,b,f)=>airways.slice(a,b).reduce((n,L)=>n+f(L),0)
  assert.ok(count(0,4,L=>L.walls.length)<count(8,12,L=>L.walls.length))
  assert.ok(count(0,4,L=>L.walls.filter(w=>w.move).length)<count(8,12,L=>L.walls.filter(w=>w.move).length))
  assert.deepEqual(airways.flatMap((L,i)=>L.boss?[i+1]:[]),[4,8,12])
})

test('A stick pushed along the screen rolls the marble in that direction',()=>{
  const project=([x,s])=>[.868*x+.497*s,-(.329*x-.572*s)]
  for(let a=0;a<2*Math.PI;a+=.1){
    const [x,s]=toGround(Math.cos(a),Math.sin(a)),[u,v]=project([x,s])
    assert.ok(Math.abs(Math.hypot(x,s)-1)<1e-9)
    const off=Math.atan2(u*Math.sin(a)-v*Math.cos(a),u*Math.cos(a)+v*Math.sin(a))
    assert.ok(Math.abs(off)<.5,'off by '+off+' at '+a)
  }
  // Directions close to a lane snap to it, so straight bridges stay straight.
  const [x,s]=toGround(.497,.572)
  assert.ok(Math.abs(x)<1e-9&&Math.abs(s-Math.hypot(.497,.572))<1e-9)
  assert.deepEqual(toGround(0,0),[0,0])
})

test('Everything on the courses has an explanation, shown once',()=>{
  const kinds=new Set()
  for(const [world,L] of airways.entries()){
    for(const t of L.targets)kinds.add(t.kind)
    for(const m of new Run(()=>{},{world}).level.machines)if(m.kind!=='door')kinds.add(m.kind)
  }
  for(const kind of kinds)assert.ok(lessons[kind],'no hint for '+kind)
  store.forget();settings.hints=true
  const run=new Run(()=>{},{flying:true,world:0}),teach=tutor()
  let shown=[],last=''
  const known=new Set()
  assert.equal(upcoming({...run,p:{...run.p,s:10},level:run.level,flying:true},known),'gate')
  for(let i=0;i<120*12;i++){
    run.inv=9;run.step(dt,idle)
    const text=teach.frame(run)
    if(text&&text!==last)shown.push(text)
    last=text
  }
  assert.ok(shown.includes(lessons.gate)&&shown.length>1)
  assert.equal(new Set(shown).size,shown.length)
  settings.hints=false
  assert.equal(tutor().frame(new Run(()=>{},{flying:true,world:2})),'')
  settings.hints=true
})

test('Records keep the best of every attempt',()=>{
  store.record('t',[true,false,false],50.04)
  store.record('t',[false,false,true],61)
  assert.deepEqual(store.records.t,[[1,0,1],50])
})
