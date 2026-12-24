import test from 'node:test'
import assert from 'node:assert/strict'
import {Run, RADIUS} from './game/run.js'
import {courses} from './game/levels.js'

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
  assert.equal(m.hold,4)
  for(let i=0;i<540;i++){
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
