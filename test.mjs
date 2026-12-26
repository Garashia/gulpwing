// Run with node --test test.mjs (Node.js 22.7+). No renderer or test-only physics.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Quaternion, Vector3} from 'three'
import {hero} from './game/actors.js'
import {Run,CLOCK,EXTRA} from './game/run.js'
import {RADIUS} from './game/body.js'
import {courses} from './game/levels.js'
import {pilot} from './game/pilot.js'

const mainRoad={route:()=>({avoid:c=>c.shortcut})}

for (const hz of [30,60,120]) for (const coast of [false,true]) {
  test('Full run at '+hz+' Hz, '+(coast?'coast':'steer')+' after springs', () => {
    const drive = pilot({...mainRoad,coast})
    const stages = [], caught = new Set(), sounds = {}, robots = []
    let points = 0, springs = 0, crossings = 0, outs = 0, medals = 0
    const run = new Run((event, value, point, game) => {
      if (event === 'load') stages.push(2*game.world + Number(game.flying))
      if (event === 'toast') {
        // Defeats that pay more than the standard reward announce themselves.
        if (value.startsWith('突き落とし')) points += 500-300
        if (value.startsWith('編隊')) points += 1000
        if (value.startsWith('再出発')) outs++
      }
      if (event === 'clear') {
        const {stats, level} = game
        assert.equal(value.world, game.world)
        assert.equal(value.medals.length, 3)
        assert.equal(value.medals[1], stats.hurt===0)
        medals += value.medals.filter(Boolean).length
        points += value.time+300*stats.foes
        if (value.flying) {
          assert.ok(level.walls.every(w => w.passed && !w.hit), 'gate collision')
          assert.ok(level.rings.every(g => g.gone || g.bonus), 'missed a ring')
          points += level.targets.filter(t => t.gone).reduce((n,t) => n+t.points, 0)
          if (level.boss) {
            assert.ok(level.boss.gone && value.boss, 'the robot escaped')
            points += 5000
            robots.push(game.world+1)
          }
        } else assert.equal(value.time, Math.ceil(game.clock)*20)
      }
      if (event !== 'audio') return
      sounds[value] = (sounds[value] || 0) + 1
      if (value === 'chomp') {
        assert.equal(game.charge, 0)
        assert.ok(game.bite?.caught && !caught.has(game.bite))
        caught.add(game.bite)
      }
      if (value === 'launch' && game.phase === 'launch') sounds.takeoff = (sounds.takeoff || 0) + 1
      points += ({gem:100,ring:200,gulp:750,check:250})[value] || 0
    })

    for (let frame=0; frame<100*courses.length*hz && run.phase!=='win'; frame++) {
      const wasLaunched = run.toss > 0
      const crossing = run.phase==='launch' || run.phase==='arrive'
      const ahead = crossing && run.prepareNext()
      const {level, p, hp, score, charge, clock, phase} = run
      const before = crossing && {...p}
      run.step(1/hz, drive(run))
      if (phase === 'play' && run.phase === 'launch') points += 1000
      if (phase === 'play' && run.phase === 'arrive') points += 1500
      if (level !== run.level) {
        crossings++
        assert.equal(run.level, ahead.level, 'reuse the preview map')
        assert.equal(run.shift, ahead.origin)
        const {x,y,s} = run.shift
        const jump = Math.hypot(before.x-x-run.p.x, before.s-s-run.p.s, before.y-y-run.p.y)
        assert.ok(jump < 12/hz, 'discontinuous crossing at '+crossings)
        assert.equal(run.air, 1)
        assert.equal(run.phase, run.flying ? 'play' : 'land')
        assert.equal(run.hp, Math.min(4,hp+1))
        assert.equal(run.score, score)
        assert.equal(run.charge, charge)
        // Leftover seconds follow the marble, and wait while it flies.
        assert.equal(run.clock, run.flying ? clock : Math.min(CLOCK, clock+courses[run.world].time))
      }
      if (!wasLaunched && run.toss) springs++
      assert.ok(Number.isFinite(run.p.x + run.p.s + run.p.y))
      assert.ok(run.charge >= 0 && run.charge <= 100)
      assert.ok(run.clock > 0 && run.clock <= CLOCK && run.fuel > 0 && run.fuel <= 100)
    }
    assert.equal(run.phase, 'win')
    // The game itself always steps at 120 Hz. At a quarter of that rate the
    // test pilot reacts late and may clip a corner, but it must recover.
    assert.ok(run.resets <= (hz===30 ? 2 : 0), run.resets+' resets')
    assert.equal(crossings, 2*courses.length-1)
    assert.equal(run.bonus, Math.ceil(run.clock)*100+run.hp*250)
    assert.deepEqual(stages, Array.from({length:2*courses.length},(_,i)=>i))
    assert.deepEqual(robots, [4,8,12])
    assert.ok(springs >= courses.reduce((n,c) => n+c.gaps.length, 0)-3)
    assert.ok(sounds.jump && sounds.boom && sounds.gulp)
    assert.equal(sounds.takeoff, courses.length)
    assert.equal(sounds.gulp, caught.size)
    assert.equal(run.eaten, caught.size)
    assert.ok([...caught].every(e => e.gone))
    assert.equal(run.collected, sounds.gem+sounds.ring)
    assert.equal(run.medals, medals)
    assert.equal(run.score, points+run.bonus-800*outs)
  })
}

// Play one island with a stopover, and report how it went.
function tour(world, options, watch=() => {}) {
  const run = new Run(() => {}, {world}), drive = pilot(options)
  for (let i=0; i<110*60 && run.phase!=='launch'; i++) {
    run.step(1/60,drive(run))
    watch(run,drive)
  }
  assert.equal(run.phase, 'launch', 'island '+(world+1)+' did not reach its goal')
  assert.ok(run.resets<2, 'island '+(world+1)+' needed '+run.resets+' resets')
  return {run, drive}
}

test('Every side route, pipe and catapult leads on to the goal with normal inputs', () => {
  let branches = 0, doors = 0, pipes = 0, cannons = 0
  for (const [world, c] of courses.entries()) {
    const {level} = new Run(() => {}, {world})
    for (const {path,gaps} of c.branches ?? []) {
      // Stop over near the middle of the longest leg of the branch.
      const legs = path.slice(1).map(([x,s],i) => ({x:(x+path[i][0])/2, s:(s+path[i][1])/2,
        length:Math.abs(x-path[i][0])+Math.abs(s-path[i][1])}))
      const middle = legs.reduce((m,l) => l.length>m.length ? l : m)
      const off = q => Math.hypot(q.x-middle.x,q.s-middle.s)
      // Where the middle is a gap, the spring in front of it is the proof.
      const along = (i,d) => {
        const [x,s] = path[i], [X,S] = path[i+1]
        return {x:x+d*Math.sign(X-x), s:s+d*Math.sign(S-s)}
      }
      const at = gaps && along(gaps[0][0],gaps[0][1]-2)
      const spring = at && level.pads.find(q => q.spring && Math.hypot(q.x-at.x,q.s-at.s)<.1)
      assert.ok(!gaps || spring, 'no spring before the gap on '+c.name)
      const stop = spring ?? [...level.tiles()].reduce((m,q) => off(q)<off(m) ? q : m)
      assert.ok(spring || off(stop)<3, 'branch is missing on '+c.name)
      // A door on the way needs its key first, and only stays open for a while.
      const door = level.machines.find(m => m.kind==='door' &&
        legs.some(l => Math.hypot(m.x-l.x,m.s-l.s)<l.length/2))
      const through = [door?.key,stop].filter(Boolean).map(({x,s,h,y}) => ({x,s,h:h ?? y}))
      // It has to be taken from its entrance, not backwards from the far end.
      const exit = path.at(-1)
      const {drive} = tour(world, {route:() => ({through})}, ({p},{visited}) => {
        if (visited<through.length) assert.ok(Math.hypot(p.x-exit[0],p.s-exit[1])>1.5, 'entered backwards on '+c.name)
      })
      assert.equal(drive.visited, through.length, 'missed the branch at '+middle.x+','+middle.s+' on '+c.name)
      if (door) doors++
      branches++
    }
    for (const kind of ['pipes','cannons']) for (const i of level[kind].keys()) {
      const {drive} = tour(world, {route:run => ({avoid:q => q.shortcut, use:run.level[kind][i]})})
      assert.ok(drive.visited, kind+' '+i+' was never used on '+c.name)
      kind === 'pipes' ? pipes++ : cannons++
    }
  }
  assert.deepEqual({branches,doors,pipes,cannons}, {branches:14,doors:2,pipes:3,cannons:3})
})

test('Every spring clears its gap from a slow or a fast approach without steering', () => {
  let flights = 0
  for (const world of courses.keys()) for (const hz of [30,60,120]) for (const speed of [1.5,7]) {
    const springs = new Run(() => {}, {world}).level.pads.filter(q => q.spring).length
    for (let i=0; i<springs; i++) {
      const run = new Run(() => {}, {world}), {level, p} = run
      const q = level.pads.filter(q => q.spring)[i]
      level.enemies = []; level.machines = []
      const x = q.x-.9*q.dx, s = q.s-.9*q.ds
      Object.assign(p, {x,s,y:level.floor(x,s,q.y)+RADIUS,vx:speed*q.dx,vs:speed*q.ds})
      let thrown = false
      const beyond = () => (p.x-q.x)*q.dx+(p.s-q.s)*q.ds
      for (let k=0; k<2*hz && !(thrown && p.on); k++) {
        run.step(1/hz, thrown ? {x:0,y:0} : {x:q.dx,y:q.ds})
        thrown ||= run.toss>0
      }
      assert.ok(thrown && p.on && run.phase==='play' && beyond()>3,
        'island '+(world+1)+' spring '+i+' at '+hz+' Hz')
      flights++
    }
  }
  assert.equal(flights, 6*courses.reduce((n,c) => n+c.gaps.length+(c.branches??[]).reduce((m,b) => m+(b.gaps?.length??0),0), 0))
})

test('All ports can start independently and a practice clear earns no campaign bonus', () => {
  assert.equal(courses.length,12)
  for (const world of courses.keys()) for (const flying of [false,true]) {
    const run = new Run(() => {}, {world,flying})
    assert.equal(run.practice, true)
    assert.equal(run.world, world)
    assert.equal(run.flying, flying)
    assert.equal(run.phase, 'play')
    assert.equal(run.p.on, !flying)
    if (!flying || world !== courses.length-1) continue
    assert.equal(run.prepareNext(),null)
    const drive = pilot(mainRoad)
    for (let i=0; i<60*60 && run.phase!=='win'; i++) run.step(1/60,drive(run))
    assert.equal(run.phase,'win')
    assert.equal(run.bonus,0)
  }
})

test('Falling after a checkpoint restores position and keeps collected gems gone', () => {
  const run = new Run(() => {})
  const drive = pilot(mainRoad)
  for (let i=0; i<600 && run.p.s<17; i++) run.step(1/60, drive(run))
  assert.equal(run.check, run.level.checks[0])
  for (let i=0; i<180 && run.phase==='play'; i++) run.step(1/60, {x:1,y:0})
  assert.equal(run.phase, 'reset')
  const {score, collected} = run
  for (let i=0; i<60 && run.phase==='reset'; i++) run.step(1/60, {})
  assert.equal(run.phase, 'play')
  assert.equal(run.p.x, run.check.x)
  assert.equal(run.p.s, run.check.s)
  assert.equal(run.level.gems.filter(g => g.gone).length, collected)
  assert.equal(run.score, score)
})

function reachCheckpointWithCharge(run) {
  const drive = pilot(mainRoad)
  for (let i=0; i<960 && !run.check.active; i++) run.step(1/120, {...drive(run), bite:false})
  assert.equal(run.check, run.level.checks[0])
  run.fill(100)
  assert.equal(run.charge, 100)
}
// Drop the marble beside the course, within reach of one enemy but so low
// that the fall is over before the bite.
function besideTheCourse(run, foes=run.level.enemies) {
  const {level, p} = run
  for (const e of foes) for (let a=0; a<24; a++) {
    const x = e.x+3*Math.cos(a*Math.PI/12), s = e.s+3*Math.sin(a*Math.PI/12)
    const near = [[0,0],[.8,0],[-.8,0],[0,.8],[0,-.8]]
    if (near.some(([dx,ds]) => level.floor(x+dx,s+ds,9)>-50)) continue
    Object.assign(p, {x,s,y:e.y-3.5,vx:0,vs:0,vy:0,on:false})
    run.step(1/120, {x:0,y:0})
    if (run.target === e) return e
  }
  assert.fail('no enemy within reach of the edge')
}

test('Falling mid-bite releases the enemy and cannot finish the bite at the checkpoint', () => {
  const sounds = []
  const run = new Run((event, value) => { if (event==='audio') sounds.push(value) })
  const idle = {x:0,y:0}
  reachCheckpointWithCharge(run)
  const target = besideTheCourse(run)
  const {hp, score, check} = run
  run.step(1/120, {...idle,bite:true})
  assert.ok(target && run.bite===target && target.caught)
  assert.equal(run.charge, 0)
  for (let i=1; i<24; i++) run.step(1/120, idle)
  assert.ok(run.gulp>0 && target.swirl>0 && run.angularVelocity.length()>0)
  for (let i=0; i<120 && run.phase==='play'; i++) run.step(1/120, idle)
  assert.equal(run.phase, 'reset')
  assert.equal(run.bite, null)
  assert.equal(run.target, null)
  assert.equal(run.biteTime, 0)
  assert.equal(run.gulp, 0)
  assert.ok(!target.caught && !target.gone && !target.startRotation && !target.aim)
  assert.equal(target.swirl, 0)

  for (let i=0; i<120 && run.phase==='reset'; i++) run.step(1/120, idle)
  assert.equal(run.phase, 'play')
  assert.equal(run.p.x, check.x)
  assert.equal(run.p.s, check.s)
  const upright = new Quaternion()
  for (let i=0; i<120; i++) {
    assert.ok(run.orientation.angleTo(upright) < 1e-6)
    assert.equal(run.angularVelocity.length(), 0)
    run.step(1/120, idle)
  }
  assert.equal(run.hp, hp-1)
  assert.equal(run.score, score)
  assert.equal(run.charge, 0)
  assert.equal(run.eaten, 0)
  assert.ok(!sounds.includes('gulp'))

  // The same enemy can be caught again, and then counts exactly once.
  run.fill(100)
  assert.equal(besideTheCourse(run,[target]), target)
  Object.assign(run.p, {x:target.x, s:target.s, y:target.y+2.4})
  run.step(1/120, {...idle, bite:true})
  assert.equal(run.bite, target)
  for (let i=0; i<120; i++) run.step(1/120, idle)
  assert.ok(target.gone)
  assert.equal(run.eaten, 1)
  assert.equal(run.hp, hp)
  assert.equal(run.score, score+750)
})

test('Losing the last heart mid-bite keeps new charge and applies the restart penalty once', () => {
  const run = new Run(() => {})
  reachCheckpointWithCharge(run)
  besideTheCourse(run)
  run.hp = 1
  run.step(1/120, {x:0,y:0,bite:true})
  // Collect another crystal before forcing the fall.
  const gem = run.level.gems.find(g => !g.gone && !g.time)
  Object.assign(run.p, {x:gem.x, s:gem.s, y:gem.y, vy:0})
  run.step(1/120, {x:0,y:0})
  run.score += 1000
  const {score, bite} = run
  assert.ok(bite?.caught)
  assert.equal(run.charge, 20)
  run.hit(true)
  for (let i=0; i<240; i++) run.step(1/120, {x:0,y:0})
  assert.equal(run.phase, 'play')
  assert.equal(run.hp, 4)
  assert.equal(run.score, score-800)
  assert.equal(run.charge, 20)
  assert.equal(run.eaten, 0)
  assert.ok(!bite.gone && !bite.caught)
})

test('An early bite cannot consume an enemy or spend partial charge', () => {
  const run = new Run(() => {})
  const forward = {x:0, y:1}
  for (let i=0; i<120 && !run.target; i++) run.step(1/60, forward)
  const {charge, target} = run
  assert.ok(target && charge > 0 && charge < 100)
  run.step(1/60, {...forward, bite:true})
  assert.equal(run.charge, charge)
  assert.equal(run.bite, null)
  assert.ok(!target.caught && !target.gone)
  for (let i=0; i<60 && run.charge<100; i++) run.step(1/60, forward)
  assert.equal(run.charge, 100)
  run.step(1/60, {...forward, bite:true})
  assert.equal(run.bite, target)
  assert.equal(run.charge, 0)
  for (let i=0; i<40; i++) run.step(1/60, forward)
  assert.ok(target.gone)
  assert.equal(run.eaten, 1)
})

// Check the physical rotation itself, independently of the camera and renderer.
// Three.js uses -Z for north. A northward roll turns about -X, east about -Z.
const radius = RADIUS
function checkTurn(actual, axis, angle) {
  const expected = new Quaternion().setFromAxisAngle(axis, angle)
  assert.ok(Math.abs(actual.length()-1) < 1e-6, 'rotation must stay normalized')
  assert.ok(actual.angleTo(expected) < 1e-5, 'unexpected roll about '+axis.toArray()+' by '+angle+' radians')
}

test('Ground rotation follows signed travel and reverses at any step rate', () => {
  for (const hz of [30,60,120]) {
    const run = new Run(() => {})
    for (let i=0; i<hz; i++) run.step(1/hz, {x:0,y:0})
    checkTurn(run.orientation, new Vector3(1,0,0), 0)
    for (const x of [1,-1]) {
      for (let i=0; i<hz*.3; i++) run.step(1/hz, {x,y:0})
      checkTurn(run.orientation, new Vector3(0,0,-1), run.p.x/radius)
    }
    assert.ok(run.p.vx < 0)
  }
})

test('Steering changes the roll axis in world space even after a turn', () => {
  const run = new Run(() => {})
  for (let i=0; i<36; i++) run.step(1/120, {x:0,y:1})
  checkTurn(run.orientation, new Vector3(-1,0,0), run.p.s/radius)
  for (let i=0; i<30; i++) {
    const {x,s} = run.p
    const inverse = run.orientation.clone().invert()
    run.step(1/120, {x:1,y:0})
    const dx=run.p.x-x, ds=run.p.s-s
    const delta = run.orientation.clone().multiply(inverse)
    checkTurn(delta, new Vector3(-ds,0,-dx).normalize(), Math.hypot(dx,ds)/radius)
  }
})

test('Rolling uphill counts the distance along the ramp', () => {
  const run = new Run(() => {})
  const forward = {x:0,y:1}
  for (let i=0; i<180 && run.p.s<5; i++) run.step(1/120,forward)
  const {y,s} = run.p
  const inverse = run.orientation.clone().invert()
  for (let i=0; i<120 && run.p.s<7; i++) run.step(1/120,forward)
  assert.ok(run.p.on && run.p.y>y)
  const arc = Math.hypot(run.p.s-s,run.p.y-y)
  checkTurn(run.orientation.clone().multiply(inverse),new Vector3(-1,0,0),arc/radius)
})

test('Spin carries into a jump and settles after a fall and respawn', () => {
  const run = new Run(() => {})
  for (let i=0; i<30; i++) run.step(1/120, {x:1,y:0})
  run.step(1/120, {x:1,y:0,hop:true})
  const takeoff = run.orientation.clone()
  for (let i=0; i<12; i++) run.step(1/120, {x:0,y:0})
  assert.ok(!run.p.on && run.orientation.angleTo(takeoff)>.05)
  for (let i=0; i<360 && run.phase==='play'; i++) run.step(1/120, {x:1,y:0})
  assert.equal(run.phase,'reset')
  for (let i=0; i<120 && run.phase==='reset'; i++) run.step(1/120, {})
  const spawn = run.orientation.clone()
  for (let i=0; i<180; i++) run.step(1/120, {x:0,y:0})
  assert.ok(run.p.on && run.orientation.angleTo(spawn)<1e-5)
})

test('Pushing against a rail does not rotate the ball in place', () => {
  let collisions = 0
  const run = new Run((event,fx) => {
    if (event==='audio' && fx==='bump') collisions++
  })
  for (let i=0; i<120; i++) run.step(1/120,{x:0,y:-1})
  assert.ok(collisions>0 && run.p.on)
  checkTurn(run.orientation, new Vector3(-1,0,0), run.p.s/radius)
})

test('The whole visible marble rotates, stays put at rest and straightens for flight', () => {
  const {root,animate}=hero()
  const ball=root.getObjectByName('marble')
  const pose=()=>{ root.updateMatrixWorld();return ball.getWorldQuaternion(new Quaternion()) }
  const initial=pose()
  const rotation=new Quaternion().setFromAxisAngle(new Vector3(-1,0,0),Math.PI/2)
  animate({time:.7,dt:.017,orientation:rotation})
  const rolled=pose()
  assert.ok(rolled.angleTo(rotation.clone().multiply(initial))<1e-6)
  for(const part of ['eyes','flight glasses','rolling trim','ear -1','ear 1']){
    assert.equal(ball.getObjectByName(part).parent,ball)
  }
  animate({time:5,dt:.017,orientation:rotation})
  assert.ok(pose().angleTo(rolled)<1e-6)
  animate({time:7,dt:.017,orientation:rotation,air:1})
  const pilot=pose()
  animate({time:7,dt:.017,orientation:new Quaternion(),air:1})
  assert.ok(pose().angleTo(pilot)<1e-6)
})
